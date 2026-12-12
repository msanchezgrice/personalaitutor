import React from "react";
import { ExamplePortrait } from "@/components/proof/example-portrait";
import styles from "./campaign.module.css";

export function CampaignExample({ slug, children }: { slug: string; children: React.ReactNode }) {
  const portrait =
    slug === "map-store-ops" || slug === "count-operations-manager"
      ? "ops"
      : slug === "career-switch-99" || slug === "title-stays-yours" || slug === "marketers-train-a-model" || slug === "ask-your-ai"
        ? "maya"
        : "lab";
  return (
    <div className={styles.example} data-testid="campaign-example">
      <div className={styles.art} data-testid="campaign-art" aria-hidden="true">
        {slug === "map-customer-success" ? (
          <ExamplePortrait handle="marcus-bell" />
        ) : (
          <img
            src={`/assets/studio/${portrait}-480.webp`}
            srcSet={`/assets/studio/${portrait}-480.webp 480w, /assets/studio/${portrait}-800.webp 800w`}
            sizes="(max-width: 680px) 210px, 290px"
            width="300"
            height="256"
            alt=""
            decoding="async"
          />
        )}
      </div>
      {children}
    </div>
  );
}
