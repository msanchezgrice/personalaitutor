import { CampaignPrint, type PrintCopy } from "./og/campaign-print";
import React from "react";
import { HEADLINE_MIN_POSTINGS, POSTED_AS_MIN_POSTINGS, formatIsoDate, getTitleCount, type TitleCount } from "@aitutor/shared";

/**
 * The 2026-12b ad set (campaign `career_map_2026_12`, brief section A), drawn
 * from code with next/og so each image can be re-rendered when the counts
 * change: /api/og/ad/<id>?format=feed (1080x1350) or ?format=story
 * (1080x1920). Every count and its check date are read from the counts
 * snapshot (or the newer live overlay) when the image renders; a title under
 * its floor (10 shown, 25 as a headline) makes the ad unrenderable rather
 * than stale. Examples are fictional and labelled. The voice model (tuned in
 * context, visitors can try it) and Model Lab (a LoRA fine-tune that stays in
 * the learner's account) are kept apart.
 *
 * Exported PNGs: apps/web/public/ads/2026-12b/<id>-feed.png / <id>-story.png
 * (pnpm ads:export-2026-12b). Upload sheet: docs/ads/2026-12b-meta-ads.md.
 */

export type AdFormat = "feed" | "story";

export const AD_2026_12B_SIZE: Record<AdFormat, { width: number; height: number }> = {
  feed: { width: 1080, height: 1350 },
  story: { width: 1080, height: 1920 },
};

function countAtLeast(title: string, min: number): TitleCount | null {
  const entry = getTitleCount(title);
  return entry && entry.count >= min ? entry : null;
}

const fmt = (n: number) => n.toLocaleString("en-US");

const map = { category: "Free Career Map", cta: "Get my free map", note: "No sign-up needed" };

function route(from: string, to: string, copy: Pick<PrintCopy, "art" | "heading" | "size">) {
  return (): PrintCopy | null => {
    const source = countAtLeast(from, POSTED_AS_MIN_POSTINGS);
    const target = countAtLeast(to, POSTED_AS_MIN_POSTINGS);
    if (!source || !target) return null;
    return {
      ...map,
      ...copy,
      label: "Example route",
      points: [from, to],
      text: `About ${fmt(target.count)} US postings had this title in the last 30 days.`,
      fine: `${to} lists ${from} as a background in our job-title catalog. Source: Hirebase. Checked ${formatIsoDate(target.checkedAt)}.`,
    };
  };
}

const creatives: Record<string, () => PrintCopy | null> = {
  "map-route-store-ops": route("Store Manager", "Operations Manager", {
    art: "ops", heading: ["Ran the store?", "Try this job title."],
  }),
  "map-route-csr-csm": route("Customer Service Representative", "Customer Success Manager", {
    art: "marcus", heading: ["Worked in support?", "Try this job title."], size: 96,
  }),
  "count-ops-manager": () => {
    const entry = countAtLeast("Operations Manager", HEADLINE_MIN_POSTINGS);
    if (!entry) return null;
    return {
      ...map, art: "ops", heading: ["One job title.", `${fmt(entry.count)} postings.`], size: 101,
      label: "Title in our catalog", points: ["Operations Manager"],
      text: "See which job titles match the work you already do.",
      fine: `US postings with this title in the last 30 days on Hirebase (checked ${formatIsoDate(entry.checkedAt)}).`,
    };
  },
  "privacy-title-stays-yours": () => ({
    ...map, art:"maya", heading: ["A job search", "on your terms."],
    label: "Example", points: ["Maya shares her portfolio."],
    text: "Her previous job title and résumé stay off the public page.",
    fine: "Maya is fictional. You decide what to publish. Your Career Map is private until you choose to share it.",
  }),
  "offer-career-switch-99": () => ({
    art: "lab", heading: ["Turn a job goal", "into a project."],
    category: "90-Day Career Switch", label: "Personal tutoring", points: ["Build real work for your portfolio."],
    text: "Get a course and project ideas for your target job title.",
    cta: "See the plan", note: "$99 once for 90 days", fine: "Includes a personal AI tutor, guided projects and Model Lab. No subscription.",
  }),
  "voice-model-try-my-model": () => ({
    art:"marcus", heading: ["What does your", "writing sound like?"], size: 96,
    category: "Portfolio", label: "Try my model", points: ["Let people try your writing style."],
    text: "Pick your examples and add a demo to your portfolio.",
    cta: "See the demo", fine: "The writing demo uses examples in context. It is not fine-tuned. You choose what goes live.",
  }),
  "model-lab-side-by-side": () => ({
    art:"lab", heading: ["Same prompt.", "Two answers."],
    category: "Model Lab", label: "Side by side", points: ["What changes after training?"],
    text: "Fine-tune a model on your examples and compare it with the original.",
    cta: "See Model Lab", note: "$99 once for 90 days", fine: "Included in the 90-Day Career Switch. Your fine-tuned model stays in your account.",
  }),
  "teacher-careers-after": () => {
    const rows = ["Instructional Designer", "Customer Success Manager", "AI Trainer"].map(title => ({
      title, entry: countAtLeast(title, POSTED_AS_MIN_POSTINGS),
    }));
    if (rows.some(row => !row.entry)) return null;
    const dates = new Set(rows.map(({entry}) => entry!.checkedAt));
    const counts = rows.map(({title, entry}) => `${title} · About ${fmt(entry!.count)} US postings${dates.size > 1 ? " (" + formatIsoDate(entry!.checkedAt) + ")" : ""}`);
    return {
      ...map, art: "maya", heading: ["Jobs that list teacher", "as a background."], size: 87,
      label: "From our catalog", points: ["Instructional Designer"],
      text: counts[0].split(" · ")[1],
      fine: `${counts.slice(1).join(". ")}. Last 30 days on Hirebase.${dates.size === 1 ? " Checked " + formatIsoDate(rows[0].entry!.checkedAt) + "." : ""}`,
    };
  },
  "ask-your-ai-connector": () => {
    const entry = countAtLeast("Practice Manager", POSTED_AS_MIN_POSTINGS);
    if (!entry) return null;
    return {
      art:"ops", category:"Free connector", heading:["I ran a dental office.", "What do I search?"],size:94,
      label:"Example answer", points:["Practice Manager"],
      text:`About ${fmt(entry.count)} US postings, last 30 days (${formatIsoDate(entry.checkedAt)})`,
      cta:"Add the connector", fine:"Ask your AI assistant for job titles in our catalog. Read-only access. Posting counts from Hirebase.",
    };
  },
};

export const AD_2026_12B_IDS = Object.keys(creatives);

export function ad2026_12bElement(id: string, format: AdFormat): React.ReactElement | null {
  if (!Object.prototype.hasOwnProperty.call(creatives, id)) return null;
  const copy = creatives[id]();
  return copy ? <CampaignPrint format={format} copy={copy} /> : null;
}
