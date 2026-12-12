import React from "react";

// Satori does not load app styles or external SVG sprites. Use the same paths as
// public/assets/branding/logo-mark.svg, without an HTTP request on the render path.
export function StudioMark({ size = 48 }: { size?: number }) {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48" width={size} height={size}>
      <path fill="#162BA5" d="M14 11h11l10 28H24z"/>
      <path fill="#2448F4" d="M1 39l13-28h11L12 39zM22 39 34 14h12L34 39z"/>
      <circle fill="#FFBA12" cx="40" cy="6.5" r="5.5"/>
    </svg>
  );
}
