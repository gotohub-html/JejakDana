export interface DeviceLocation {
  readonly lat: number;
  readonly lng: number;
  readonly accuracyM: number;
}

export function readDeviceLocation(): Promise<DeviceLocation> {
  return new Promise((resolve, reject) => {
    if (typeof navigator === "undefined" || !("geolocation" in navigator)) {
      reject(new Error("Peramban ini tidak bisa membaca lokasi. Buka lewat HP dengan GPS aktif."));
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (position) =>
        resolve({
          lat: position.coords.latitude,
          lng: position.coords.longitude,
          accuracyM: Math.round(position.coords.accuracy),
        }),
      (err) =>
        reject(
          new Error(
            err.code === err.PERMISSION_DENIED
              ? "Izin lokasi ditolak. Aktifkan izin lokasi di pengaturan peramban, lalu coba lagi."
              : "Sinyal GPS belum terkunci. Pindah ke tempat terbuka lalu coba lagi.",
          ),
        ),
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 0 },
    );
  });
}
