import type { Metadata } from "next";
import type { ReactNode } from "react";
import { BRAND_NAME } from "@/lib/site";

// Internal email template previews. proxy.ts requires a session for /emails/*;
// they must never be indexed.
export const metadata: Metadata = {
  title: `Email preview | ${BRAND_NAME}`,
  robots: { index: false, follow: false },
};

export default function EmailPreviewLayout({ children }: { children: ReactNode }) {
  return children;
}
