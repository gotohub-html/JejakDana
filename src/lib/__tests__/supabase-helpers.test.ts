import { describe, expect, test } from "bun:test";
import sharp from "sharp";
import { computeProjectSummary, dhashSimilarityPct } from "../anomaly";
import { SEED_PROJECTS } from "../seed-data";
import {
  computeServerContentHash,
  computeServerPerceptualDHash,
  computeServerPhotoHash,
  decodeAndComputeServerDHash,
  detectImageFormat,
  extractStoragePathFromEvidenceUrl,
  isValidPerceptualDHash,
  stripImageMetadata,
  validateEvidencePath,
} from "../server-image";
import {
  checkDistinctVerificationPhotos,
  computeAccountAgeDays,
  runWithStorageRollback,
  sanitizeComputedProject,
} from "../store";
import {
  EvidenceImageInvalidError,
  EvidenceProcessingUnavailableError,
  deleteUploadedStoragePaths,
  parseImageDataUrl,
  uploadEvidencePhoto,
  type StorageBucketClient,
} from "../supabase/storage";

async function expectRejects(promise: Promise<unknown>): Promise<void> {
  let threw = false;
  try {
    await promise;
  } catch {
    threw = true;
  }
  expect(threw).toBe(true);
}

function buildJpegSegment(marker: number, payload: Buffer): Buffer {
  const header = Buffer.alloc(4);
  header[0] = 0xff;
  header[1] = marker;
  header.writeUInt16BE(payload.length + 2, 2);
  return Buffer.concat([header, payload]);
}

function buildSyntheticJpeg(options?: {
  readonly exifText?: string;
  readonly commentText?: string;
  readonly scanByte?: number;
}): Buffer {
  const soi = Buffer.from([0xff, 0xd8]);
  const app0 = buildJpegSegment(
    0xe0,
    Buffer.from("JFIF\0\x01\x01\0\0\x01\0\x01\0\0", "binary"),
  );
  const parts: Buffer[] = [soi, app0];

  if (options?.exifText) {
    parts.push(
      buildJpegSegment(0xe1, Buffer.from(`Exif\0\0${options.exifText}`, "utf8")),
    );
  }
  if (options?.commentText) {
    parts.push(buildJpegSegment(0xfe, Buffer.from(options.commentText, "utf8")));
  }

  const dqt = buildJpegSegment(0xdb, Buffer.from([0x00, 0x10, 0x20, 0x30]));
  const sos = Buffer.from([
    0xff,
    0xda,
    0x00,
    0x04,
    0x01,
    options?.scanByte ?? 0x42,
    0xff,
    0xd9,
  ]);
  parts.push(dqt, sos);
  return Buffer.concat(parts);
}

async function buildRealJpegWithMetadata(options?: {
  readonly exifText?: string;
  readonly commentText?: string;
  readonly variant?: "a" | "b";
}): Promise<Buffer> {
  const width = 32;
  const height = 24;
  const raw = Buffer.alloc(width * height * 3);
  const isVariantB = options?.variant === "b";

  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const idx = (y * width + x) * 3;
      const val = isVariantB
        ? Math.round(128 + 90 * Math.cos(x / 4) * Math.sin(y / 4))
        : Math.round(128 + 95 * Math.sin(x / 3) * Math.cos(y / 3));
      const clamped = Math.max(0, Math.min(255, val));
      raw[idx] = clamped;
      raw[idx + 1] = clamped;
      raw[idx + 2] = clamped;
    }
  }

  const baseJpeg = await sharp(raw, {
    raw: { width, height, channels: 3 },
  })
    .jpeg({ quality: 88 })
    .toBuffer();

  const segments: Buffer[] = [baseJpeg.subarray(0, 2)];
  if (options?.exifText) {
    segments.push(
      buildJpegSegment(0xe1, Buffer.from(`Exif\0\0${options.exifText}`, "utf8")),
    );
  }
  if (options?.commentText) {
    segments.push(buildJpegSegment(0xfe, Buffer.from(options.commentText, "utf8")));
  }
  segments.push(baseJpeg.subarray(2));
  return Buffer.concat(segments);
}

function buildPngChunk(type: string, data: Buffer): Buffer {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const typeBuf = Buffer.from(type, "ascii");
  const crc = Buffer.alloc(4);
  return Buffer.concat([len, typeBuf, data, crc]);
}

function buildSyntheticPng(): Buffer {
  const sig = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  const ihdr = buildPngChunk("IHDR", Buffer.alloc(13, 1));
  const exif = buildPngChunk("eXIf", Buffer.from("PNG_EXIF_SECRET", "utf8"));
  const text = buildPngChunk("tEXt", Buffer.from("Author\0Secret", "utf8"));
  const itxt = buildPngChunk("iTXt", Buffer.from("Comment\0Hidden", "utf8"));
  const ztxt = buildPngChunk("zTXt", Buffer.from("Raw\0Compressed", "utf8"));
  const idat = buildPngChunk(
    "IDAT",
    Buffer.from([0x78, 0x9c, 0x03, 0x00, 0x00, 0x00, 0x00, 0x01]),
  );
  const iend = buildPngChunk("IEND", Buffer.alloc(0));
  return Buffer.concat([sig, ihdr, exif, text, itxt, ztxt, idat, iend]);
}

function createMockBucketClient(options?: {
  readonly failOnUploadCall?: number;
}): {
  readonly client: StorageBucketClient;
  readonly uploaded: {
    readonly path: string;
    readonly body: Buffer;
    readonly contentType: string;
  }[];
  readonly removed: string[];
} {
  const uploaded: {
    readonly path: string;
    readonly body: Buffer;
    readonly contentType: string;
  }[] = [];
  const removed: string[] = [];
  let uploadCalls = 0;

  const client: StorageBucketClient = {
    async upload(path, fileBody, uploadOptions) {
      uploadCalls += 1;
      if (options?.failOnUploadCall === uploadCalls) {
        return { error: { message: "Mock upload failed" } };
      }
      uploaded.push({
        path,
        body: fileBody,
        contentType: uploadOptions.contentType,
      });
      return { error: null };
    },
    async remove(paths) {
      removed.push(...paths);
      return { error: null };
    },
  };

  return { client, uploaded, removed };
}

describe("Supabase storage & privacy helper rules", () => {
  test("parseImageDataUrl extracts JPEG/PNG/WebP buffers and rejects invalid strings", () => {
    const jpeg = parseImageDataUrl("data:image/jpeg;base64,SGVsbG8=");
    expect(jpeg).not.toBeNull();
    expect(jpeg?.contentType).toBe("image/jpeg");
    expect(jpeg?.extension).toBe("jpg");
    expect(jpeg?.buffer.toString("utf8")).toBe("Hello");

    const png = parseImageDataUrl("data:image/png;base64,iVBORw0KGgo=");
    expect(png).not.toBeNull();
    expect(png?.contentType).toBe("image/png");
    expect(png?.extension).toBe("png");

    expect(parseImageDataUrl("not-a-data-url")).toBeNull();
    expect(parseImageDataUrl("data:text/plain;base64,SGVsbG8=")).toBeNull();
  });

  test("uploadEvidencePhoto rejects static seed and external URLs by default", async () => {
    await expectRejects(
      uploadEvidencePhoto({
        input: "/images/road-concrete.png",
        folder: "progress",
        projectCode: "CM-01",
      }),
    );

    await expectRejects(
      uploadEvidencePhoto({
        input:
          "https://example.supabase.co/storage/v1/object/public/evidence-photos/a.jpg",
        folder: "verifications",
        projectCode: "CM-01",
      }),
    );
  });

  test("uploadEvidencePhoto allows static seed and external URLs only when allowSeedReference is true", async () => {
    const staticRes = await uploadEvidencePhoto(
      {
        input: "/images/road-concrete.png",
        folder: "progress",
        projectCode: "CM-01",
      },
      { allowSeedReference: true },
    );
    expect(staticRes.publicUrl).toBe("/images/road-concrete.png");
    expect(staticRes.storagePath).toBeNull();
    expect(/^[0-9a-f]{16}$/.test(staticRes.photoHash)).toBe(true);

    const externalRes = await uploadEvidencePhoto({
      input:
        "https://example.supabase.co/storage/v1/object/public/evidence-photos/a.jpg",
      folder: "verifications",
      projectCode: "CM-01",
      allowSeedReference: true,
    });
    expect(externalRes.publicUrl).toBe(
      "https://example.supabase.co/storage/v1/object/public/evidence-photos/a.jpg",
    );
    expect(externalRes.storagePath).toBeNull();
    expect(/^[0-9a-f]{16}$/.test(externalRes.photoHash)).toBe(true);
  });

  test("detectImageFormat validates JPEG, PNG, and WebP magic bytes and rejects fake payloads", () => {
    const jpeg = buildSyntheticJpeg();
    const png = buildSyntheticPng();
    const webp = Buffer.concat([
      Buffer.from("RIFF", "ascii"),
      Buffer.from([0x10, 0x00, 0x00, 0x00]),
      Buffer.from("WEBP", "ascii"),
      Buffer.from("VP8 ", "ascii"),
      Buffer.from([0x00, 0x00, 0x00, 0x00]),
    ]);

    const jpegFmt = detectImageFormat(jpeg);
    expect(jpegFmt?.mime).toBe("image/jpeg");
    expect(jpegFmt?.extension).toBe("jpg");

    const pngFmt = detectImageFormat(png);
    expect(pngFmt?.mime).toBe("image/png");
    expect(pngFmt?.extension).toBe("png");

    const webpFmt = detectImageFormat(webp);
    expect(webpFmt?.mime).toBe("image/webp");
    expect(webpFmt?.extension).toBe("webp");

    expect(detectImageFormat(Buffer.from("Hello world", "utf8"))).toBeNull();
    expect(
      detectImageFormat(
        Buffer.from("<svg><script>alert(1)</script></svg>", "utf8"),
      ),
    ).toBeNull();
    expect(detectImageFormat(Buffer.from("RIFF1234AVI ", "ascii"))).toBeNull();
  });

  test("uploadEvidencePhoto rejects fake magic bytes and MIME mismatches", async () => {
    const mock = createMockBucketClient();
    const fakeJpeg = `data:image/jpeg;base64,${Buffer.from("not-an-image").toString("base64")}`;

    await expectRejects(
      uploadEvidencePhoto(
        { input: fakeJpeg, folder: "verifications", projectCode: "CM-01" },
        { storageBucketClient: mock.client },
      ),
    );

    const pngInJpegWrapper = `data:image/jpeg;base64,${buildSyntheticPng().toString("base64")}`;
    await expectRejects(
      uploadEvidencePhoto(
        { input: pngInJpegWrapper, folder: "verifications", projectCode: "CM-01" },
        { storageBucketClient: mock.client },
      ),
    );

    expect(mock.uploaded.length).toBe(0);
  });

  test("stripImageMetadata removes JPEG APP1/COM and PNG ancillary metadata chunks cleanly", () => {
    const jpegWithExif = buildSyntheticJpeg({
      exifText: "GPSLatitude=-7.0512",
      commentText: "DeviceModel=PhoneX",
    });
    const cleanJpeg = stripImageMetadata(jpegWithExif, "image/jpeg");
    expect(detectImageFormat(cleanJpeg)?.mime).toBe("image/jpeg");
    expect(cleanJpeg.includes(Buffer.from("GPSLatitude"))).toBe(false);
    expect(cleanJpeg.includes(Buffer.from("DeviceModel"))).toBe(false);
    expect(cleanJpeg.includes(Buffer.from("JFIF"))).toBe(true);

    const pngWithMeta = buildSyntheticPng();
    const cleanPng = stripImageMetadata(pngWithMeta, "image/png");
    expect(detectImageFormat(cleanPng)?.mime).toBe("image/png");
    expect(cleanPng.includes(Buffer.from("PNG_EXIF_SECRET"))).toBe(false);
    expect(cleanPng.includes(Buffer.from("Author\0Secret"))).toBe(false);
    expect(cleanPng.includes(Buffer.from("Comment\0Hidden"))).toBe(false);
    expect(cleanPng.includes(Buffer.from("Raw\0Compressed"))).toBe(false);
    expect(cleanPng.includes(Buffer.from("IHDR"))).toBe(true);
    expect(cleanPng.includes(Buffer.from("IDAT"))).toBe(true);
    expect(cleanPng.includes(Buffer.from("IEND"))).toBe(true);
  });

  test("uploadEvidencePhoto strips EXIF, computes deterministic server photoHash and dHash, and returns /api/evidence URL", async () => {
    const mock = createMockBucketClient();
    const jpegA = await buildRealJpegWithMetadata({
      exifText: "GPS=A",
      commentText: "Device=TestA",
      variant: "a",
    });
    const jpegB = await buildRealJpegWithMetadata({
      exifText: "GPS=B_DIFFERENT",
      commentText: "Device=TestB",
      variant: "a",
    });
    const jpegDifferent = await buildRealJpegWithMetadata({
      exifText: "GPS=A",
      variant: "b",
    });

    const resA = await uploadEvidencePhoto(
      {
        input: `data:image/jpeg;base64,${jpegA.toString("base64")}`,
        folder: "verifications",
        projectCode: "CM-01",
      },
      { storageBucketClient: mock.client },
    );
    const resB = await uploadEvidencePhoto(
      {
        input: `data:image/jpeg;base64,${jpegB.toString("base64")}`,
        folder: "verifications",
        projectCode: "CM-01",
      },
      { storageBucketClient: mock.client },
    );
    const resDiff = await uploadEvidencePhoto(
      {
        input: `data:image/jpeg;base64,${jpegDifferent.toString("base64")}`,
        folder: "progress",
        projectCode: "CM-01",
      },
      { storageBucketClient: mock.client },
    );

    expect(resA.storagePath).not.toBeNull();
    expect(resA.storagePath?.startsWith("verifications/cm-01/")).toBe(true);
    expect(resA.publicUrl).toBe(
      `/api/evidence?path=${encodeURIComponent(resA.storagePath!)}`,
    );
    expect(/^[0-9a-f]{16}$/.test(resA.photoHash)).toBe(true);
    expect(/^[0-9a-f]{64}$/.test(resA.contentHash)).toBe(true);
    expect(resA.perceptualDHash).not.toBeNull();
    expect(isValidPerceptualDHash(resA.perceptualDHash)).toBe(true);
    expect(resA.photoHash).toBe(resB.photoHash);
    expect(resA.contentHash).toBe(resB.contentHash);
    expect(resA.perceptualDHash).toBe(resB.perceptualDHash);
    expect(resA.photoHash !== resDiff.photoHash).toBe(true);
    expect(resA.contentHash !== resDiff.contentHash).toBe(true);
    expect(resA.photoHash).toBe(
      computeServerPhotoHash(stripImageMetadata(jpegA, "image/jpeg")),
    );
    expect(resA.contentHash).toBe(
      computeServerContentHash(stripImageMetadata(jpegA, "image/jpeg")),
    );

    expect(mock.uploaded.length).toBe(3);
    expect(mock.uploaded[0]?.body.includes(Buffer.from("GPS=A"))).toBe(false);
    expect(mock.uploaded[0]?.body.includes(Buffer.from("Device=TestA"))).toBe(false);
    expect(mock.uploaded[1]?.body.includes(Buffer.from("GPS=B_DIFFERENT"))).toBe(
      false,
    );
  });

  test("uploadEvidencePhoto rejects corrupt/truncated images before upload with EvidenceImageInvalidError (400)", async () => {
    const mock = createMockBucketClient();
    const corruptSynthetic = buildSyntheticJpeg({ scanByte: 0x42 });
    const realJpeg = await buildRealJpegWithMetadata({ variant: "a" });
    const truncatedJpeg = realJpeg.subarray(0, Math.floor(realJpeg.length / 2));

    let errSynthetic: unknown = null;
    try {
      await uploadEvidencePhoto(
        {
          input: `data:image/jpeg;base64,${corruptSynthetic.toString("base64")}`,
          folder: "verifications",
          projectCode: "CM-01",
        },
        { storageBucketClient: mock.client },
      );
    } catch (err) {
      errSynthetic = err;
    }

    expect(errSynthetic instanceof EvidenceImageInvalidError).toBe(true);
    expect((errSynthetic as EvidenceImageInvalidError).status).toBe(400);
    expect((errSynthetic as EvidenceImageInvalidError).code).toBe("INVALID_EVIDENCE_IMAGE");

    let errTruncated: unknown = null;
    try {
      await uploadEvidencePhoto(
        {
          input: `data:image/jpeg;base64,${truncatedJpeg.toString("base64")}`,
          folder: "progress",
          projectCode: "CM-01",
        },
        { storageBucketClient: mock.client },
      );
    } catch (err) {
      errTruncated = err;
    }

    expect(errTruncated instanceof EvidenceImageInvalidError).toBe(true);
    expect((errTruncated as EvidenceImageInvalidError).status).toBe(400);
    expect((errTruncated as EvidenceImageInvalidError).code).toBe("INVALID_EVIDENCE_IMAGE");
    expect(mock.uploaded.length).toBe(0);
  });

  test("uploadEvidencePhoto rejects with EvidenceProcessingUnavailableError (503) before upload when decoder is unavailable", async () => {
    const mock = createMockBucketClient();
    const validJpeg = await buildRealJpegWithMetadata({ variant: "a" });

    const directLoaderRes = await decodeAndComputeServerDHash(validJpeg, {
      sharpLoader: async () => {
        throw new Error("Cannot find module sharp");
      },
    });
    expect(directLoaderRes.ok).toBe(false);
    if (!directLoaderRes.ok) {
      expect(directLoaderRes.reason).toBe("decoder_unavailable");
    }

    let errUnavailable: unknown = null;
    try {
      await uploadEvidencePhoto(
        {
          input: `data:image/jpeg;base64,${validJpeg.toString("base64")}`,
          folder: "verifications",
          projectCode: "CM-01",
        },
        {
          storageBucketClient: mock.client,
          decodeImage: (buf) =>
            decodeAndComputeServerDHash(buf, {
              sharpLoader: async () => {
                throw new Error("Cannot find module sharp");
              },
            }),
        },
      );
    } catch (err) {
      errUnavailable = err;
    }

    expect(errUnavailable instanceof EvidenceProcessingUnavailableError).toBe(true);
    expect((errUnavailable as EvidenceProcessingUnavailableError).status).toBe(503);
    expect((errUnavailable as EvidenceProcessingUnavailableError).code).toBe(
      "IMAGE_PROCESSOR_UNAVAILABLE",
    );
    expect(mock.uploaded.length).toBe(0);
  });

  test("deleteUploadedStoragePaths and runWithStorageRollback clean up orphan uploads on failure", async () => {
    const mock = createMockBucketClient({ failOnUploadCall: 2 });
    const realJpeg = await buildRealJpegWithMetadata({ variant: "a" });
    const jpegDataUrl = `data:image/jpeg;base64,${realJpeg.toString("base64")}`;

    await expectRejects(
      runWithStorageRollback(
        async (trackPath) => {
          const first = await uploadEvidencePhoto(
            { input: jpegDataUrl, folder: "verifications", projectCode: "CM-01" },
            { storageBucketClient: mock.client },
          );
          trackPath(first.storagePath);

          const second = await uploadEvidencePhoto(
            { input: jpegDataUrl, folder: "verifications", projectCode: "CM-01" },
            { storageBucketClient: mock.client },
          );
          trackPath(second.storagePath);
        },
        (paths) =>
          deleteUploadedStoragePaths(paths, { storageBucketClient: mock.client }),
      ),
    );

    expect(mock.uploaded.length).toBe(1);
    expect(mock.removed.length).toBe(1);
    expect(mock.removed[0]).toBe(mock.uploaded[0]!.path);
  });

  test("validateEvidencePath enforces relative progress/, verifications/, or responses/ paths without traversal", () => {
    expect(validateEvidencePath("progress/cm-01/170000-abc.jpg")).toBe(
      "progress/cm-01/170000-abc.jpg",
    );
    expect(validateEvidencePath("verifications/cm-02/170000-def.png")).toBe(
      "verifications/cm-02/170000-def.png",
    );
    expect(validateEvidencePath("responses/cm-01/a.jpg")).toBe(
      "responses/cm-01/a.jpg",
    );

    expect(validateEvidencePath(null)).toBeNull();
    expect(validateEvidencePath("")).toBeNull();
    expect(validateEvidencePath("../progress/cm-01/a.jpg")).toBeNull();
    expect(validateEvidencePath("progress/../verifications/a.jpg")).toBeNull();
    expect(validateEvidencePath("progress/cm-01/a.jpg?download=1")).toBeNull();
    expect(validateEvidencePath("progress/cm-01/a.jpg#frag")).toBeNull();
    expect(validateEvidencePath("progress/cm-01/%2e%2e/a.jpg")).toBeNull();
    expect(validateEvidencePath("other/cm-01/a.jpg")).toBeNull();
    expect(validateEvidencePath("/progress/cm-01/a.jpg")).toBeNull();
  });

  test("isValidPerceptualDHash rejects placeholder and SHA-256 hex strings", () => {
    expect(isValidPerceptualDHash("8e9c9c8c8e86c6c4")).toBe(true);
    expect(isValidPerceptualDHash("0000000000000000")).toBe(false);
    expect(isValidPerceptualDHash("ffffffffffffffff")).toBe(false);
    expect(isValidPerceptualDHash("a".repeat(64))).toBe(false);
    expect(isValidPerceptualDHash(null)).toBe(false);
  });

  test("sanitizeComputedProject strips private verifications and filters hidden rows for public view", () => {
    const cm01Raw = SEED_PROJECTS.find((p) => p.code === "CM-01");
    expect(cm01Raw).toBeDefined();
    const computed = computeProjectSummary(cm01Raw!, SEED_PROJECTS);

    const publicSafe = sanitizeComputedProject(computed, {
      includeHidden: false,
    });
    expect(publicSafe.verifications.length).toBe(0);
    expect(publicSafe.publicVerifications.length).toBe(4);
    for (const item of publicSafe.publicVerifications) {
      expect(item.moderation).toBe("terbit");
      expect("userId" in item).toBe(false);
    }

    const adminSafe = sanitizeComputedProject(computed, {
      includeHidden: true,
    });
    expect(adminSafe.verifications.length).toBe(0);
    expect(adminSafe.publicVerifications.length).toBe(5);
  });

  test("computeAccountAgeDays calculates whole days and clamps future/invalid dates to 0", () => {
    const nowMs = Date.UTC(2026, 11, 5, 12, 0, 0);
    const tenDaysAgo = new Date(nowMs - 10 * 86_400_000).toISOString();
    const future = new Date(nowMs + 2 * 86_400_000).toISOString();

    expect(computeAccountAgeDays(tenDaysAgo, nowMs)).toBe(10);
    expect(computeAccountAgeDays(future, nowMs)).toBe(0);
    expect(computeAccountAgeDays("invalid-date", nowMs)).toBe(0);
  });

  test("extractStoragePathFromEvidenceUrl parses valid /api/evidence paths and ignores static/external URLs", () => {
    expect(
      extractStoragePathFromEvidenceUrl(
        "/api/evidence?path=verifications%2Fcm-01%2F123456-abcd.jpg",
      ),
    ).toBe("verifications/cm-01/123456-abcd.jpg");
    expect(
      extractStoragePathFromEvidenceUrl("/api/evidence?path=progress/cm-01/123.png"),
    ).toBe("progress/cm-01/123.png");
    expect(extractStoragePathFromEvidenceUrl("/images/road-concrete.webp")).toBeNull();
    expect(
      extractStoragePathFromEvidenceUrl("https://example.com/api/evidence?path=../secret.jpg"),
    ).toBeNull();
    expect(extractStoragePathFromEvidenceUrl(null)).toBeNull();
  });

  test("computeServerPerceptualDHash via sharp detects re-compressed/resized images and passes distinct scenes", async () => {
    const width = 72;
    const height = 64;
    const pixelsA = Buffer.alloc(width * height * 3);
    const pixelsB = Buffer.alloc(width * height * 3);

    for (let y = 0; y < height; y += 1) {
      for (let x = 0; x < width; x += 1) {
        const idx = (y * width + x) * 3;
        // Adegan A: komposisi makro jalan desa (langit terang, jalan menyempit, bahu gelap)
        let valA = 45;
        if (y < 20) {
          valA = 225 - Math.round((x / width) * 60);
        } else if (x >= 18 && x <= 54) {
          valA = 165 - Math.round((Math.abs(x - 36) / 18) * 55);
        } else {
          valA = 40 + Math.round((y / height) * 35);
        }
        const clampedA = Math.max(0, Math.min(255, valA));
        pixelsA[idx] = clampedA;
        pixelsA[idx + 1] = clampedA;
        pixelsA[idx + 2] = clampedA;

        // Adegan B: pola berlawanan arah (dinding terang di sisi kiri & pola kotak-kotak di bawah)
        const valB =
          x < 24
            ? 230 - Math.round(20 * Math.cos(y / 6))
            : y > 36 && ((Math.floor(x / 12) + Math.floor(y / 12)) % 2 === 0)
              ? 210
              : 40 + Math.round(35 * Math.sin(x / 6));
        const clampedB = Math.max(0, Math.min(255, valB));
        pixelsB[idx] = clampedB;
        pixelsB[idx + 1] = clampedB;
        pixelsB[idx + 2] = clampedB;
      }
    }

    const jpegOriginal = await sharp(pixelsA, {
      raw: { width, height, channels: 3 },
    })
      .jpeg({ quality: 92 })
      .toBuffer();

    const jpegRecompressed = await sharp(jpegOriginal)
      .jpeg({ quality: 55 })
      .toBuffer();

    const jpegResized = await sharp(jpegOriginal)
      .resize(54, 48)
      .jpeg({ quality: 60 })
      .toBuffer();

    const pngDistinct = await sharp(pixelsB, {
      raw: { width, height, channels: 3 },
    })
      .png()
      .toBuffer();

    const dhashOrig = await computeServerPerceptualDHash(jpegOriginal);
    const dhashRecomp = await computeServerPerceptualDHash(jpegRecompressed);
    const dhashResized = await computeServerPerceptualDHash(jpegResized);
    const dhashDiff = await computeServerPerceptualDHash(pngDistinct);

    expect(dhashOrig).not.toBeNull();
    expect(dhashRecomp).not.toBeNull();
    expect(dhashResized).not.toBeNull();
    expect(dhashDiff).not.toBeNull();
    expect(isValidPerceptualDHash(dhashOrig)).toBe(true);
    expect(isValidPerceptualDHash(dhashRecomp)).toBe(true);
    expect(isValidPerceptualDHash(dhashResized)).toBe(true);
    expect(isValidPerceptualDHash(dhashDiff)).toBe(true);

    expect(dhashSimilarityPct(dhashOrig!, dhashRecomp!)).toBeGreaterThanOrEqual(96);
    expect(dhashSimilarityPct(dhashOrig!, dhashResized!)).toBeGreaterThanOrEqual(90);
    expect(dhashSimilarityPct(dhashOrig!, dhashDiff!)).toBeLessThanOrEqual(84);

    const mock = createMockBucketClient();
    const upOrig = await uploadEvidencePhoto(
      {
        input: `data:image/jpeg;base64,${jpegOriginal.toString("base64")}`,
        folder: "verifications",
        projectCode: "CM-01",
      },
      { storageBucketClient: mock.client },
    );
    const upRecomp = await uploadEvidencePhoto(
      {
        input: `data:image/jpeg;base64,${jpegRecompressed.toString("base64")}`,
        folder: "verifications",
        projectCode: "CM-01",
      },
      { storageBucketClient: mock.client },
    );
    const upDiff = await uploadEvidencePhoto(
      {
        input: `data:image/png;base64,${pngDistinct.toString("base64")}`,
        folder: "verifications",
        projectCode: "CM-01",
      },
      { storageBucketClient: mock.client },
    );

    expect(upOrig.perceptualDHash).toBe(dhashOrig);
    expect(upRecomp.perceptualDHash).toBe(dhashRecomp);
    expect(upDiff.perceptualDHash).toBe(dhashDiff);

    const dupPairCheck = checkDistinctVerificationPhotos({
      mainContentHash: upOrig.contentHash,
      detailContentHash: upRecomp.contentHash,
      mainDHash: upOrig.perceptualDHash,
      detailDHash: upRecomp.perceptualDHash,
    });
    expect(dupPairCheck.ok).toBe(false);
    if (!dupPairCheck.ok) {
      expect(dupPairCheck.status).toBe(400);
      expect(dupPairCheck.code).toBe("DUPLICATE_PAIR_PHOTOS");
    }

    const distinctPairCheck = checkDistinctVerificationPhotos({
      mainContentHash: upOrig.contentHash,
      detailContentHash: upDiff.contentHash,
      mainDHash: upOrig.perceptualDHash,
      detailDHash: upDiff.perceptualDHash,
    });
    expect(distinctPairCheck.ok).toBe(true);

    // Stub sintetis kecil harus aman mengembalikan null tanpa melempar error
    expect(await computeServerPerceptualDHash(buildSyntheticJpeg())).toBeNull();
    expect(await computeServerPerceptualDHash(Buffer.from("not-an-image"))).toBeNull();
  });
});
