"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { Camera, FileText, ImagePlus, Trash2, Upload } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  applyManualBlackoutToResponsePhoto,
  compressOfficialResponsePhoto,
  type AttachedResponsePhoto,
} from "@/lib/camera";
import { DEMO_TOOLS_ENABLED } from "@/lib/demo-tools";
import { isIllustrationPhoto } from "@/lib/illustration";
import { warmupPersonPrivacyEngine } from "@/lib/person-privacy";
import type { ComputedProject } from "@/lib/types";
import { IllustrationTag } from "../IllustrationTag";
import { PhotoPrivacyEditor } from "../PhotoPrivacyEditor";
import { StatusBadge } from "../StatusBadge";

interface TabProps {
  readonly project: ComputedProject;
  readonly isOfficialRole: boolean;
  readonly onProjectUpdated: (project: ComputedProject) => void;
}

const ACCEPTED_MIME_TYPES = new Set(["image/jpeg", "image/png", "image/webp"]);

function loadImageElement(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => resolve(img);
    img.onerror = () =>
      reject(new Error("Gagal memuat foto ilustrasi untuk lampiran hak jawab."));
    img.src = src;
  });
}

export function HakJawabTab({ project, isOfficialRole, onProjectUpdated }: TabProps) {
  const router = useRouter();
  const [findingId, setFindingId] = useState("");
  const [responseMessage, setResponseMessage] = useState<string>("");
  const [responseLoading, setResponseLoading] = useState<boolean>(false);
  const [responseError, setResponseError] = useState<string | null>(null);
  const [responseNotice, setResponseNotice] = useState<string | null>(null);

  const [attachedPhoto, setAttachedPhoto] =
    useState<AttachedResponsePhoto | null>(null);
  const [privacyMaskEnabled, setPrivacyMaskEnabled] = useState<boolean>(true);
  const [photoProcessing, setPhotoProcessing] = useState<boolean>(false);
  const [photoError, setPhotoError] = useState<string | null>(null);
  const [cameraOpen, setCameraOpen] = useState<boolean>(false);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  function stopCameraStream() {
    if (streamRef.current) {
      for (const track of streamRef.current.getTracks()) {
        track.stop();
      }
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setCameraOpen(false);
  }

  useEffect(() => {
    return () => {
      if (streamRef.current) {
        for (const track of streamRef.current.getTracks()) {
          track.stop();
        }
        streamRef.current = null;
      }
    };
  }, []);

  const sortedResponsesChronological = useMemo(
    () => [...project.responses].sort((a, b) => a.createdAtIso.localeCompare(b.createdAtIso)),
    [project],
  );

  async function handleOpenCamera() {
    if (!isOfficialRole) {
      return;
    }
    warmupPersonPrivacyEngine();
    setPhotoError(null);
    if (
      typeof navigator === "undefined" ||
      !navigator.mediaDevices ||
      typeof navigator.mediaDevices.getUserMedia !== "function"
    ) {
      setPhotoError(
        "Perangkat atau peramban ini tidak mendukung kamera langsung. Gunakan tombol Pilih foto lampiran.",
      );
      return;
    }
    try {
      stopCameraStream();
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: "environment" },
        audio: false,
      });
      streamRef.current = stream;
      setCameraOpen(true);
      requestAnimationFrame(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          void videoRef.current.play().catch(() => {});
        }
      });
    } catch {
      stopCameraStream();
      setPhotoError(
        "Izin kamera ditolak atau kamera tidak tersedia. Gunakan tombol Pilih foto lampiran.",
      );
    }
  }

  async function handleCaptureCameraPhoto() {
    if (!videoRef.current || !isOfficialRole) {
      return;
    }
    setPhotoProcessing(true);
    setPhotoError(null);
    try {
      const compressed = await compressOfficialResponsePhoto(videoRef.current, {
        privacyMaskEnabled,
      });
      setAttachedPhoto(compressed);
      stopCameraStream();
    } catch (err) {
      setPhotoError(
        err instanceof Error
          ? err.message
          : "Gagal memproses foto dari kamera.",
      );
    } finally {
      setPhotoProcessing(false);
    }
  }

  async function handleFileSelected(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file || !isOfficialRole) {
      return;
    }
    if (!ACCEPTED_MIME_TYPES.has(file.type)) {
      setPhotoError("Format foto harus JPEG, PNG, atau WebP.");
      return;
    }
    stopCameraStream();
    setPhotoProcessing(true);
    setPhotoError(null);
    try {
      const compressed = await compressOfficialResponsePhoto(file, {
        privacyMaskEnabled,
      });
      setAttachedPhoto(compressed);
    } catch (err) {
      setPhotoError(
        err instanceof Error
          ? err.message
          : "Gagal memproses berkas foto lampiran.",
      );
    } finally {
      setPhotoProcessing(false);
    }
  }

  async function handleUseDemoPhoto() {
    if (!isOfficialRole) {
      return;
    }
    stopCameraStream();
    setPhotoProcessing(true);
    setPhotoError(null);
    try {
      const sourcePath = project.heroImage || "/images/road-concrete.webp";
      const img = await loadImageElement(sourcePath);
      const compressed = await compressOfficialResponsePhoto(img, {
        privacyMaskEnabled,
      });
      setAttachedPhoto(compressed);
    } catch (err) {
      setPhotoError(
        err instanceof Error
          ? err.message
          : "Gagal memuat foto ilustrasi demo.",
      );
    } finally {
      setPhotoProcessing(false);
    }
  }

  async function handleSubmitOfficialResponse(e: React.FormEvent) {
    e.preventDefault();
    if (!isOfficialRole) {
      return;
    }
    setResponseLoading(true);
    setResponseError(null);
    setResponseNotice(null);
    try {
      const res = await fetch(
        `/api/projects/${encodeURIComponent(project.code)}/responses`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            findingId: findingId || undefined,
            message: responseMessage.trim(),
            photoDataUrl: attachedPhoto?.dataUrl,
          }),
        },
      );
      const data = (await res.json()) as {
        readonly project?: ComputedProject;
        readonly error?: string;
      };
      if (!res.ok || !data.project) {
        setResponseError(
          data.error ?? "Gagal menerbitkan hak jawab resmi.",
        );
        return;
      }
      const updated = data.project;
      onProjectUpdated(updated);
      setResponseMessage("");
      setFindingId("");
      setAttachedPhoto(null);
      setPhotoError(null);
      stopCameraStream();
      setResponseNotice(
        `Hak jawab resmi untuk ${updated.code} telah diterbitkan dan langsung tampil pada halaman publik proyek.`,
      );
      router.refresh();
    } catch {
      setResponseError("Gagal terhubung ke peladen hak jawab.");
    } finally {
      setResponseLoading(false);
    }
  }

  return (
    <section className="mt-6">
      <div className="rounded-[24px] border border-line bg-white p-5 sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-line-soft pb-4">
          <div>
            <p className="text-xs font-semibold text-muted tabular">
              {project.code}, {project.locationLabel}
            </p>
            <h2 className="mt-1 text-xl font-bold text-navy">
              Hak Jawab Resmi: {project.title}
            </h2>
          </div>
          <StatusBadge badge={project.badge} />
        </div>

        <div className="mt-4 flex flex-wrap items-center justify-between gap-2 rounded-[20px] border border-line-soft bg-surface px-4 py-3 text-xs text-muted tabular">
          <span>
            {project.openFindingCount} temuan belum selesai · {project.validMismatchCount} laporan tidak sesuai memenuhi syarat pada putaran terbaru
          </span>
          <Link
            href={`/proyek/${project.code}`}
            className="inline-flex min-h-11 items-center font-semibold text-field-green-dark underline decoration-sage-deep underline-offset-4 hover:text-navy"
          >
            Lihat di halaman publik {project.code}
          </Link>
        </div>

        <div className="mt-5">
          <h3 className="text-sm font-bold text-navy">
            Riwayat tanggapan perangkat desa (
            <span className="tabular">
              {sortedResponsesChronological.length}
            </span>
            )
          </h3>

          {sortedResponsesChronological.length === 0 ? (
            <p className="mt-3 rounded-[20px] border border-line-soft bg-surface p-4 text-xs text-muted">
              Belum ada hak jawab resmi untuk proyek ini. Tulis klarifikasi
              jadwal, kendala material, atau rencana tindak lanjut di bawah.
            </p>
          ) : (
            <ul className="mt-3 space-y-3">
              {sortedResponsesChronological.map((resp) => {
                const isIllustration = isIllustrationPhoto(resp.photoUrl);
                return (
                  <li
                    key={resp.id}
                    className="rounded-[20px] border border-line-soft bg-surface p-4"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                      <span className="font-bold text-navy">
                        {resp.authorName} ({resp.authorRole})
                      </span>
                      <span className="text-muted tabular">
                        {resp.createdAtLabel}
                      </span>
                    </div>
                    <p className="mt-2 text-sm leading-relaxed text-navy">
                      {resp.message}
                    </p>
                    {resp.photoUrl ? (
                      <div className="relative mt-3 max-w-xs overflow-hidden rounded-xl border border-line-strong bg-white">
                        <IllustrationTag src={resp.photoUrl} position="bottom-left" />
                        <img
                          src={resp.photoUrl}
                          alt={
                            isIllustration
                              ? "Foto ilustrasi, bukan foto proyek ini"
                              : `Lampiran hak jawab ${project.code}`
                          }
                          className="h-40 w-full object-cover"
                        />
                      </div>
                    ) : null}
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        <form
          onSubmit={handleSubmitOfficialResponse}
          className="mt-6 border-t border-line-soft pt-5"
        >
          {project.findings.some(f => f.id && f.status !== "selesai") && (
            <div className="mb-5">
              <label htmlFor="jawaban-temuan" className="text-sm font-bold text-navy">Tujuan tanggapan</label>
              <select id="jawaban-temuan" value={findingId} onChange={e => setFindingId(e.target.value)}
                disabled={!isOfficialRole || responseLoading}
                className="mt-2 min-h-11 w-full rounded-xl border border-line bg-surface px-3 text-sm text-navy">
                <option value="">Tanggapan umum proyek</option>
                {project.findings.filter(f => f.id && f.status !== "selesai").map(f => (
                  <option key={f.id} value={f.id}>{f.claimLabel} · {f.evidenceIds.length} laporan pendukung</option>
                ))}
              </select>
              <p className="mt-2 text-xs leading-relaxed text-muted">Pilih temuan dan sertakan foto perbaikan. Cek warga dibuka setelah ada jawaban berfoto dan laporan progres baru dengan lokasi valid.</p>
            </div>
          )}
          <label
            htmlFor="hak-jawab-textarea"
            className="flex items-center gap-2 text-xs font-bold text-navy"
          >
            <FileText size={14} aria-hidden="true" />
            <span>Tulis hak jawab resmi baru (15 sampai 600 karakter)</span>
          </label>
          <textarea
            id="hak-jawab-textarea"
            rows={4}
            maxLength={600}
            disabled={!isOfficialRole}
            value={responseMessage}
            onChange={(e) => setResponseMessage(e.target.value)}
            placeholder="Contoh: Pengiriman material tahap kedua dijadwalkan ulang pada pekan pertama Desember karena penyesuaian akses truk ke Dusun Krajan."
            className="mt-2 w-full rounded-xl border border-line-strong bg-surface px-3.5 py-2.5 text-sm text-navy disabled:cursor-not-allowed disabled:opacity-60"
          />
          <div className="mt-1.5 flex items-center justify-between text-xs text-muted tabular">
            <span>Minimal 15 karakter</span>
            <span>{responseMessage.trim().length} / 600 karakter</span>
          </div>

          <div className="mt-5 rounded-[20px] border border-line-soft bg-surface p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="text-xs font-bold text-navy">
                  Lampiran foto klarifikasi (opsional)
                </p>
                <p className="mt-0.5 text-xs text-muted">
                  Lampirkan foto bukti tindak lanjut atau pengiriman material (maksimal 1280 px, dikompres di bawah 480 KB).
                </p>
              </div>
              <label className="inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-xl border border-line-strong bg-white px-3 text-xs font-semibold text-navy">
                <input
                  type="checkbox"
                  disabled={!isOfficialRole}
                  checked={privacyMaskEnabled}
                  onChange={(e) => setPrivacyMaskEnabled(e.target.checked)}
                  className="h-4 w-4 shrink-0 accent-field-green disabled:cursor-not-allowed"
                />
                <span>Sensor tubuh &amp; wajah (blok hitam)</span>
              </label>
            </div>

            <input
              ref={fileInputRef}
              id="hak-jawab-photo-file"
              type="file"
              hidden
              aria-label="Foto lampiran hak jawab"
              accept="image/jpeg,image/png,image/webp"
              disabled={!isOfficialRole || photoProcessing}
              onChange={handleFileSelected}
            />

            <div className="mt-3 flex flex-wrap gap-2.5">
              <button
                type="button"
                disabled={!isOfficialRole || photoProcessing}
                onClick={handleOpenCamera}
                className="inline-flex min-h-11 items-center gap-2 rounded-full border border-line-strong bg-white px-4 text-xs font-semibold text-navy transition-colors hover:bg-sage disabled:cursor-not-allowed disabled:opacity-50"
              >
                <Camera size={15} aria-hidden="true" />
                <span>Buka kamera</span>
              </button>

              <button
                type="button"
                disabled={!isOfficialRole || photoProcessing}
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex min-h-11 items-center gap-2 rounded-full border border-line-strong bg-white px-4 text-xs font-semibold text-navy transition-colors hover:bg-sage disabled:cursor-not-allowed disabled:opacity-50"
              >
                <Upload size={15} aria-hidden="true" />
                <span>
                  {photoProcessing ? "Memproses foto..." : "Pilih foto lampiran"}
                </span>
              </button>

              {DEMO_TOOLS_ENABLED ? (
                <button
                  type="button"
                  disabled={!isOfficialRole || photoProcessing}
                  onClick={handleUseDemoPhoto}
                  className="inline-flex min-h-11 items-center gap-2 rounded-full border border-sage-deep bg-sage px-4 text-xs font-semibold text-field-green-dark transition-colors hover:bg-sage-deep disabled:cursor-not-allowed disabled:opacity-50"
                >
                  <ImagePlus size={15} aria-hidden="true" />
                  <span>Gunakan foto ilustrasi demo</span>
                </button>
              ) : null}
            </div>

            {cameraOpen ? (
              <div className="mt-4 overflow-hidden rounded-[20px] border border-line-soft bg-navy p-3.5">
                <video
                  ref={videoRef}
                  playsInline
                  muted
                  autoPlay
                  className="max-h-64 w-full rounded-xl object-cover"
                />
                <div className="mt-3 flex flex-wrap gap-2">
                  <button
                    type="button"
                    disabled={!isOfficialRole || photoProcessing}
                    onClick={handleCaptureCameraPhoto}
                    className="min-h-11 rounded-full bg-field-green-dark px-5 text-xs font-semibold text-white hover:bg-navy disabled:opacity-50"
                  >
                    {photoProcessing ? "Memproses..." : "Ambil foto"}
                  </button>
                  <button
                    type="button"
                    onClick={stopCameraStream}
                    className="min-h-11 rounded-full border border-navy-border bg-navy-soft px-5 text-xs font-semibold text-white"
                  >
                    Tutup kamera
                  </button>
                </div>
              </div>
            ) : null}

            {photoError ? (
              <p className="mt-3 rounded-xl border border-status-red-border bg-status-red-bg px-3.5 py-2.5 text-xs text-status-red">
                {photoError}
              </p>
            ) : null}

            {attachedPhoto ? (
              <div className="mt-4 space-y-3">
                <PhotoPrivacyEditor
                  photo={attachedPhoto}
                  label={`Foto lampiran (${attachedPhoto.sizeKb} KB, ${attachedPhoto.width}x${attachedPhoto.height})`}
                  alt={`Pratinjau foto lampiran hak jawab ${project.code}`}
                  applyStrokes={applyManualBlackoutToResponsePhoto}
                  onChange={setAttachedPhoto}
                  compact
                />
                <div className="flex justify-end">
                  <button
                    type="button"
                    onClick={() => setAttachedPhoto(null)}
                    className="inline-flex min-h-11 items-center gap-1.5 rounded-full border border-status-red-border bg-status-red-bg px-4 text-xs font-semibold text-status-red hover:opacity-90"
                  >
                    <Trash2 size={14} aria-hidden="true" />
                    <span>Hapus foto</span>
                  </button>
                </div>
              </div>
            ) : null}
          </div>

          {!isOfficialRole ? (
            <p className="mt-3 rounded-[20px] border border-status-amber-border bg-status-amber-bg px-4 py-2.5 text-xs text-status-amber">
              Aktifkan sesi Perangkat Desa pada panel di atas untuk
              menerbitkan hak jawab resmi.
            </p>
          ) : null}

          {responseError ? (
            <p className="mt-3 rounded-[20px] border border-status-red-border bg-status-red-bg px-4 py-2.5 text-xs text-status-red">
              {responseError}
            </p>
          ) : null}

          {responseNotice ? (
            <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-[20px] border border-sage-deep bg-sage px-4 py-2.5 text-xs font-semibold text-field-green-dark">
              <span>{responseNotice}</span>
              <Link
                href={`/proyek/${project.code}`}
                className="inline-flex min-h-11 items-center underline decoration-sage-deep underline-offset-4 hover:text-navy"
              >
                Lihat di halaman publik
              </Link>
            </div>
          ) : null}

          <div className="mt-4 flex justify-end">
            <button
              type="submit"
              disabled={
                !isOfficialRole ||
                responseLoading ||
                photoProcessing ||
                responseMessage.trim().length < 15
              }
              className="min-h-11 rounded-full bg-navy px-6 text-sm font-semibold text-white transition-colors hover:bg-navy-soft disabled:cursor-not-allowed disabled:opacity-50"
            >
              {responseLoading
                ? "Menerbitkan..."
                : "Terbitkan Hak Jawab Resmi"}
            </button>
          </div>
        </form>
      </div>
    </section>
  );
}
