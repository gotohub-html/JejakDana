"use client";

import dynamic from "next/dynamic";
import type {
  ProjectLocationMapProps,
  ProjectLocationUserPoint,
} from "./ProjectLocationMapInner";

const ProjectLocationMapInner = dynamic(
  () => import("./ProjectLocationMapInner"),
  {
    ssr: false,
    loading: () => (
      <div className="flex h-full w-full items-center justify-center bg-[#EEF2EF] text-xs font-medium text-[#556270]">
        Memuat peta lokasi...
      </div>
    ),
  },
);

export type { ProjectLocationMapProps, ProjectLocationUserPoint };

export function ProjectLocationMap(props: ProjectLocationMapProps) {
  const heightClass = props.heightClass ?? "h-60";

  return (
    <div className={`relative w-full overflow-hidden ${heightClass}`}>
      <ProjectLocationMapInner {...props} />
    </div>
  );
}
