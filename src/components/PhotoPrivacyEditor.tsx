"use client";

import {
  AlertTriangle,
  Brush,
  Check,
  RotateCcw,
  Undo2,
} from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import type { FaceBlurResult, ManualBlackoutPoint, ManualBlackoutStroke } from "@/lib/camera";

export interface EditablePrivacyPhoto {
  readonly dataUrl: string;
  readonly baseDataUrl: string;
  readonly width: number;
  readonly height: number;
  readonly faceBlur: FaceBlurResult;
  readonly manualStrokes?: readonly ManualBlackoutStroke[];
}

interface PhotoPrivacyEditorProps<T extends EditablePrivacyPhoto> {
  readonly photo: T;
  readonly label: string;
  readonly alt: string;
  readonly applyStrokes: (
    photo: T,
    strokes: readonly ManualBlackoutStroke[],
  ) => Promise<T>;
  readonly onChange: (updated: T) => void;
  readonly compact?: boolean;
}

const BRUSH_SIZES = [
  { id: "sedang", label: "Sedang", radiusRatio: 0.045 },
  { id: "besar", label: "Besar", radiusRatio: 0.085 },
] as const;

function formatPrivacyStatus(faceBlur: FaceBlurResult): string {
  const autoCount = Math.max(faceBlur.peopleRegions, faceBlur.facesDetected);
  const manualCount = faceBlur.manualStrokes;

  if (faceBlur.method === "unavailable") {
    return manualCount > 0
      ? `Sensor otomatis belum siap, ${manualCount} sapuan manual aktif`
      : "Sensor otomatis belum siap di peramban ini. Gunakan sensor manual untuk menutup orang atau pantulan.";
  }

  if (faceBlur.method === "off") {
    return manualCount > 0
      ? `${manualCount} sapuan blok hitam manual`
      : "Sensor otomatis nonaktif";
  }

  if (faceBlur.method === "manual_only") {
    return manualCount > 0
      ? `${manualCount} sapuan blok hitam manual aktif`
      : "Sensor otomatis nonaktif";
  }

  if (autoCount > 0 && manualCount > 0) {
    return `Blok hitam penuh aktif (${autoCount} objek + ${manualCount} sapuan manual)`;
  }
  if (autoCount > 0) {
    return `Blok hitam penuh aktif (${autoCount} objek orang ditutup)`;
  }
  if (manualCount > 0) {
    return `Tidak ada orang otomatis, ${manualCount} sapuan manual aktif`;
  }
  return "Tidak ada orang terdeteksi";
}

export function PhotoPrivacyEditor<T extends EditablePrivacyPhoto>({
  photo,
  label,
  alt,
  applyStrokes,
  onChange,
  compact = false,
}: PhotoPrivacyEditorProps<T>) {
  const [editing, setEditing] = useState<boolean>(false);
  const [brushSize, setBrushSize] = useState<(typeof BRUSH_SIZES)[number]>(
    BRUSH_SIZES[0],
  );
  const [busy, setBusy] = useState<boolean>(false);
  const [editorError, setEditorError] = useState<string | null>(null);

  const strokes = photo.manualStrokes ?? [];
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const baseImageRef = useRef<HTMLImageElement | null>(null);
  const activeStrokeRef = useRef<ManualBlackoutStroke | null>(null);
  const drawingPointerIdRef = useRef<number | null>(null);

  const redrawCanvas = useCallback(
    (previewStrokes: readonly ManualBlackoutStroke[], pending?: ManualBlackoutStroke | null) => {
      const canvas = canvasRef.current;
      const img = baseImageRef.current;
      if (!canvas || !img) {
        return;
      }
      const ctx = canvas.getContext("2d");
      if (!ctx) {
        return;
      }

      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);

      const allStrokes = pending ? [...previewStrokes, pending] : previewStrokes;
      const baseSide = Math.max(canvas.width, canvas.height);
      ctx.save();
      ctx.fillStyle = "#080C12";
      ctx.strokeStyle = "#080C12";
      ctx.lineCap = "round";
      ctx.lineJoin = "round";

      for (const stroke of allStrokes) {
        if (stroke.points.length === 0) {
          continue;
        }
        const radiusPx = Math.max(8, stroke.radiusRatio * baseSide);
        if (stroke.points.length === 1) {
          const pt = stroke.points[0]!;
          ctx.beginPath();
          ctx.arc(pt.x * canvas.width, pt.y * canvas.height, radiusPx, 0, Math.PI * 2);
          ctx.fill();
          continue;
        }

        ctx.lineWidth = radiusPx * 2;
        ctx.beginPath();
        const first = stroke.points[0]!;
        ctx.moveTo(first.x * canvas.width, first.y * canvas.height);
        for (let i = 1; i < stroke.points.length; i += 1) {
          const pt = stroke.points[i]!;
          ctx.lineTo(pt.x * canvas.width, pt.y * canvas.height);
        }
        ctx.stroke();
      }
      ctx.restore();
    },
    [],
  );

  useEffect(() => {
    if (!editing) {
      return;
    }
    let cancelled = false;
    const img = new window.Image();
    img.onload = () => {
      if (cancelled) {
        return;
      }
      baseImageRef.current = img;
      redrawCanvas(photo.manualStrokes ?? [], activeStrokeRef.current);
    };
    img.src = photo.baseDataUrl;
    return () => {
      cancelled = true;
    };
  }, [editing, photo.baseDataUrl, photo.manualStrokes, redrawCanvas]);

  useEffect(() => {
    if (editing && baseImageRef.current) {
      redrawCanvas(strokes, activeStrokeRef.current);
    }
  }, [editing, strokes, redrawCanvas]);

  async function commitStrokes(nextStrokes: readonly ManualBlackoutStroke[]) {
    setBusy(true);
    setEditorError(null);
    try {
      const updated = await applyStrokes(photo, nextStrokes);
      onChange(updated);
    } catch (err) {
      setEditorError(
        err instanceof Error
          ? err.message
          : "Gagal memperbarui sensor manual pada foto.",
      );
    } finally {
      setBusy(false);
    }
  }

  function readNormalizedPoint(
    e: React.PointerEvent<HTMLCanvasElement>,
  ): ManualBlackoutPoint {
    const rect = e.currentTarget.getBoundingClientRect();
    const x = Math.max(0, Math.min(1, (e.clientX - rect.left) / Math.max(1, rect.width)));
    const y = Math.max(0, Math.min(1, (e.clientY - rect.top) / Math.max(1, rect.height)));
    return { x, y };
  }

  function handlePointerDown(e: React.PointerEvent<HTMLCanvasElement>) {
    if (busy || e.button > 0) {
      return;
    }
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    drawingPointerIdRef.current = e.pointerId;
    const pt = readNormalizedPoint(e);
    activeStrokeRef.current = {
      points: [pt],
      radiusRatio: brushSize.radiusRatio,
    };
    redrawCanvas(strokes, activeStrokeRef.current);
  }

  function handlePointerMove(e: React.PointerEvent<HTMLCanvasElement>) {
    if (drawingPointerIdRef.current !== e.pointerId || !activeStrokeRef.current) {
      return;
    }
    e.preventDefault();
    const pt = readNormalizedPoint(e);
    const prevPoints = activeStrokeRef.current.points;
    const last = prevPoints[prevPoints.length - 1];
    if (last && Math.hypot(pt.x - last.x, pt.y - last.y) < 0.004) {
      return;
    }
    activeStrokeRef.current = {
      ...activeStrokeRef.current,
      points: [...prevPoints, pt],
    };
    redrawCanvas(strokes, activeStrokeRef.current);
  }

  function handlePointerFinish(e: React.PointerEvent<HTMLCanvasElement>) {
    if (drawingPointerIdRef.current !== e.pointerId || !activeStrokeRef.current) {
      return;
    }
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
    const completed = activeStrokeRef.current;
    activeStrokeRef.current = null;
    drawingPointerIdRef.current = null;
    const nextStrokes = [...strokes, completed];
    void commitStrokes(nextStrokes);
  }

  const showHighCoverageWarning = photo.faceBlur.coveragePct > 92;

  return (
    <figure className="overflow-hidden rounded-[20px] border border-[#E6ECE8] bg-white">
      <div className="bg-[#F4F7F5]">
        {editing ? (
          <div className="flex items-center justify-center p-2">
            <canvas
              ref={canvasRef}
              width={photo.width}
              height={photo.height}
              style={{ aspectRatio: `${photo.width} / ${photo.height}` }}
              onPointerDown={handlePointerDown}
              onPointerMove={handlePointerMove}
              onPointerUp={handlePointerFinish}
              onPointerCancel={handlePointerFinish}
              aria-label={`Kanvas sensor manual ${label}`}
              className="mx-auto block max-h-[340px] max-w-full cursor-crosshair rounded-xl border border-[#DCE3DF] touch-none"
            />
          </div>
        ) : (
          <img
            src={photo.dataUrl}
            alt={alt}
            className={`w-full object-cover ${compact ? "max-h-60" : "aspect-[4/3]"}`}
          />
        )}
      </div>

      <figcaption className="border-t border-[#E6ECE8] bg-white px-3.5 py-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="min-w-0 flex-1">
            <p className="text-xs font-semibold text-navy">{label}</p>
            <p className="mt-0.5 text-xs text-muted">
              {formatPrivacyStatus(photo.faceBlur)}
            </p>
          </div>
          <button
            type="button"
            disabled={busy}
            onClick={() => setEditing((prev) => !prev)}
            className={`inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-xl border px-3 text-xs font-semibold transition-colors disabled:opacity-50 ${
              editing
                ? "border-[#0B1F3B] bg-[#0B1F3B] text-white"
                : "border-[#DCE3DF] bg-[#F4F7F5] text-navy hover:bg-[#EBF3EA]"
            }`}
          >
            {editing ? (
              <>
                <Check size={14} aria-hidden="true" />
                <span>Selesai</span>
              </>
            ) : (
              <>
                <Brush size={14} aria-hidden="true" />
                <span>Sensor manual</span>
              </>
            )}
          </button>
        </div>

        {editing ? (
          <div className="mt-3 space-y-2.5 rounded-xl border border-[#DCE8DA] bg-[#EBF3EA] p-3">
            <p className="text-xs leading-relaxed text-navy">
              Usap di atas foto untuk menutup tubuh, wajah, atau pantulan kaca/cermin dengan blok hitam pekat.
            </p>
            <div className="flex flex-wrap items-center gap-2">
              <div className="flex items-center gap-1.5" role="group" aria-label="Ukuran kuas sensor">
                {BRUSH_SIZES.map((item) => {
                  const selected = brushSize.id === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      disabled={busy}
                      onClick={() => setBrushSize(item)}
                      className={`min-h-11 rounded-xl border px-3 text-xs font-semibold transition-colors ${
                        selected
                          ? "border-[#0B1F3B] bg-[#0B1F3B] text-white"
                          : "border-[#DCE3DF] bg-white text-navy hover:bg-[#F4F7F5]"
                      }`}
                    >
                      {item.label}
                    </button>
                  );
                })}
              </div>

              <button
                type="button"
                disabled={busy || strokes.length === 0}
                onClick={() => {
                  void commitStrokes(strokes.slice(0, -1));
                }}
                className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-[#DCE3DF] bg-white px-3 text-xs font-semibold text-navy hover:bg-[#F4F7F5] disabled:cursor-not-allowed disabled:opacity-50"
              >
                <Undo2 size={14} aria-hidden="true" />
                <span>Urungkan</span>
              </button>

              <button
                type="button"
                disabled={busy || strokes.length === 0}
                onClick={() => {
                  void commitStrokes([]);
                }}
                className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-[#DCE3DF] bg-white px-3 text-xs font-semibold text-navy hover:bg-[#F4F7F5] disabled:cursor-not-allowed disabled:opacity-50"
              >
                <RotateCcw size={14} aria-hidden="true" />
                <span>Reset manual</span>
              </button>
            </div>
          </div>
        ) : null}

        {showHighCoverageWarning ? (
          <div className="mt-2.5 flex items-start gap-2 rounded-xl border border-[#EAD39C] bg-status-amber-bg px-3 py-2 text-xs text-status-amber">
            <AlertTriangle size={14} className="mt-0.5 shrink-0" aria-hidden="true" />
            <span>
              Hampir seluruh foto tertutup blok hitam. Pastikan objek pekerjaan proyek masih terlihat jelas sebelum dikirim.
            </span>
          </div>
        ) : null}

        {editorError ? (
          <p className="mt-2 rounded-xl border border-[#F1C1C1] bg-status-red-bg px-3 py-2 text-xs text-status-red">
            {editorError}
          </p>
        ) : null}
      </figcaption>
    </figure>
  );
}
