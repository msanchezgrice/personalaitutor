import type { ReactNode } from "react";
import { SITE_FONT_STYLESHEET_HREF } from "./site-fonts";

/** Loads the fonts the learner site styles use. React moves the link into the document head. */
export default function PublicProfileLayout({ children }: { children: ReactNode }) {
  return (
    <>
      <link rel="stylesheet" href={SITE_FONT_STYLESHEET_HREF} precedence="default" />
      {children}
    </>
  );
}
