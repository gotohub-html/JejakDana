// Foto seed disimpan di /images (bukan unggahan warga), jadi wajib dilabeli ilustrasi.
export function isIllustrationPhoto(url: string | null | undefined): boolean {
  return typeof url === "string" && url.startsWith("/images/");
}
