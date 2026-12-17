"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { warmupPersonPrivacyEngine } from "@/lib/person-privacy";

export function useFieldCamera(scope: string | undefined, onError: (message: string) => void) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const current = useRef<MediaStream | null>(null);
  const request = useRef(0);
  const [stream, setStream] = useState<MediaStream | null>(null);
  const [opening, setOpening] = useState(false);

  const stop = useCallback(() => {
    request.current++;
    current.current?.getTracks().forEach(track => track.stop());
    current.current = null;
    setStream(null);
    setOpening(false);
  }, []);

  useEffect(() => {
    window.addEventListener("pagehide", stop);
    return () => {
      window.removeEventListener("pagehide", stop);
      stop();
    };
  }, [scope, stop]);

  useEffect(() => {
    const video = videoRef.current;
    if (!stream || !video) return;
    video.srcObject = stream;
    video.play().catch(() => {
      if (current.current !== stream) return;
      stop();
      onError("Pratinjau kamera gagal dimuat. Buka kembali kamera.");
    });
    return () => { video.srcObject = null; };
  }, [stream, stop, onError]);

  async function start() {
    if (!scope || opening || current.current) return;
    if (!navigator.mediaDevices?.getUserMedia) {
      onError("Kamera tidak tersedia. Buka halaman lewat HTTPS di peramban yang mendukung kamera.");
      return;
    }
    warmupPersonPrivacyEngine();
    const id = ++request.current;
    setOpening(true);
    try {
      const next = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: "environment" }, audio: false,
      });
      // Izin kamera bisa diberikan setelah pengguna pindah proyek atau menutup formulir.
      if (request.current !== id) {
        next.getTracks().forEach(track => track.stop());
        return;
      }
      current.current = next;
      setStream(next);
    } catch {
      if (request.current === id) onError("Kamera gagal dibuka. Periksa izin kamera dan tutup aplikasi lain yang memakainya.");
    } finally {
      if (request.current === id) setOpening(false);
    }
  }

  return { videoRef, cameraOpen: !!stream, opening, start, stop };
}
