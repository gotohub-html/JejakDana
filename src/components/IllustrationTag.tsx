import { isIllustrationPhoto } from "@/lib/illustration";

type IllustrationTagPosition =
  | "thumbnail"
  | "top-left"
  | "top-right"
  | "bottom-left"
  | "bottom-right";

const POSITION_CLASSES: Record<IllustrationTagPosition, string> = {
  thumbnail: "bottom-0 inset-x-0 text-center",
  "top-left": "left-2 top-2",
  "top-right": "right-3 top-3 sm:right-4 sm:top-4",
  "bottom-left": "bottom-2 left-2",
  "bottom-right": "bottom-2 right-2",
};

export function IllustrationTag({
  src,
  position = "top-left",
}: {
  readonly src: string | null | undefined;
  readonly position?: IllustrationTagPosition;
}) {
  if (!isIllustrationPhoto(src)) {
    return null;
  }
  const positionClass = POSITION_CLASSES[position];

  return (
    <span
      className={`pointer-events-none absolute ${positionClass} z-20 bg-navy/88 py-1 text-xs font-semibold text-white ${position === "thumbnail" ? "" : "whitespace-nowrap rounded-full px-2.5"}`}
    >
      Foto ilustrasi
    </span>
  );
}
