"use client";

import { useEffect } from "react";
import { captureAnalyticsEvent } from "@/lib/analytics";

export const LEARN_CTA_SELECTOR = [
  "a[href^='/map']",
  "a[href^='/assessment']",
  "a[href^='/remapped']",
  "a[href^='/u/']",
  "[data-testid='career-workbook-cta']",
  "[data-learn-cta]",
].join(", ");

function ctaLabel(node: HTMLElement) {
  return (
    node.getAttribute("data-learn-cta") ||
    node.getAttribute("data-testid") ||
    (node.textContent || "cta").trim().toLowerCase().replace(/\s+/g, "_").slice(0, 60)
  );
}

function ctaDestination(node: HTMLElement) {
  if (node instanceof HTMLAnchorElement) return node.href;
  return null;
}

export function LearnPageTracking({
  slug,
  category,
}: {
  slug?: string;
  category?: string;
}) {
  useEffect(() => {
    captureAnalyticsEvent("learn_page_viewed", {
      funnel: "acquisition_activation",
      page_type: slug ? "article" : "hub",
      article_slug: slug ?? undefined,
      category: category ?? undefined,
    });

    const onClick = (event: MouseEvent) => {
      const target = event.target;
      if (!(target instanceof Element)) return;
      const node = target.closest<HTMLElement>(LEARN_CTA_SELECTOR);
      if (!node) return;
      captureAnalyticsEvent(
        "learn_cta_clicked",
        {
          funnel: "acquisition_activation",
          page_type: slug ? "article" : "hub",
          article_slug: slug ?? undefined,
          category: category ?? undefined,
          cta: ctaLabel(node),
          destination: ctaDestination(node),
        },
        { transport: "sendBeacon" },
      );
    };

    document.addEventListener("click", onClick, { capture: true });
    return () => document.removeEventListener("click", onClick, { capture: true });
  }, [slug, category]);

  return null;
}
