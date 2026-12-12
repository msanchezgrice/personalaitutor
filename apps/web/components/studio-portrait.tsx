import React from "react";

/** Decorative editorial art. No learner or employer image is used here. */
export function StudioPortrait({ name, className }: { name: "maya" | "lab" | "ops"; className: string }) {
  const source = "/assets/studio/" + name;
  return (
    <img className={className} alt="" aria-hidden="true" width="480" height="480" decoding="async"
      src={source + "-480.webp"}
      srcSet={`${source}-480.webp 480w, ${source}-800.webp 800w, ${source}-1240.webp 1240w`}
      sizes="(max-width: 760px) 220px, (max-width: 1200px) 38vw, 462px" />
  );
}
