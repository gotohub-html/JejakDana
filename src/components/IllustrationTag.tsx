import { isIllustrationPhoto } from "@/lib/illustration";

export function IllustrationTag({ src }: { readonly src: string | null | undefined }) {
  if (!isIllustrationPhoto(src)) {
    return null;
  }
  return (
    <span className="pointer-events-none absolute left-1.5 top-1.5 z-10 rounded-[4px] bg-black/70 px-1.5 py-0.5 text-[11px] font-semibold text-white">
      Foto ilustrasi
    </span>
  );
}
