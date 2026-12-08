import { isIllustrationPhoto } from "@/lib/illustration";

export function IllustrationTag({
  src,
  position = "top-left",
}: {
  readonly src: string | null | undefined;
  readonly position?: "top-left" | "top-right";
}) {
  if (!isIllustrationPhoto(src)) {
    return null;
  }
  const positionClass =
    position === "top-right"
      ? "right-4 top-4 sm:right-5 sm:top-5"
      : "left-2 top-2";

  return (
    <span
      className={`pointer-events-none absolute ${positionClass} z-20 whitespace-nowrap rounded-full px-2.5 py-1 text-[11px] font-semibold text-white jejak-glass-dark`}
    >
      Foto ilustrasi
    </span>
  );
}
