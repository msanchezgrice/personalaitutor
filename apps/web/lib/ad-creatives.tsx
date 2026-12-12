import { CampaignPrint, type PrintCopy } from "./og/campaign-print";
import React from "react";
import type { AdLanding } from "./ad-landings";

/**
 * Ad images for the Model Lab launch campaign, rendered by /api/og/ad/[id]
 * with next/og so Meta can fetch them by URL. Feed ads are 1080x1350 (4:5),
 * story ads 1080x1920 (9:16). Copy matches lib/ad-landings.ts and makes no
 * claim the product can't back: lab models are tested against the base
 * model; Model Lab models are not published, and a results card (stored
 * side-by-sides) is shown only if the learner opts in. The separate voice
 * model, tuned in context, is shown publicly as "Try my model".
 */

export const AD_CREATIVE_SIZE = {
  feed: { width: 1080, height: 1350 },
  story: { width: 1080, height: 1920 },
} as const;

const lab = { category:"Model Lab", label:"90-Day Career Switch", note:"$99 once for 90 days", cta:"See Model Lab",
  fine:"Includes Model Lab and a personal AI tutor. Your fine-tuned model stays in your account." };
export const modelLabPrints: Record<string,PrintCopy> = {
  interview: {
    ...lab, art:"marcus", heading:["Have you ever", "trained a model?"],
    points:["Bring an example to the interview."], text:"Fine-tune a model on your work. Explain what changed and why.",
  },
  base_vs_yours: {
    ...lab, art:"lab", heading:["Same prompt.", "Two models."],
    points:["Compare the answers."],text:"See how your own examples change what a model writes.",
    cta:"Get the 90-Day Career Switch",
  },
  marketers: {
    ...lab, art:"maya",heading:["A model for your", "marketing briefs."],size:96,
    points:["Teach it your format."],text:"Use sample briefs to fine-tune a model. Test the result on a new campaign.",
  },
  not_obsolete: {
    ...lab,art:"ops",heading:["Your experience", "can teach AI."],
    points:["Start with work you know."],text:"Turn your examples into training data, then test your model against the original.",
  },
  three_steps: {
    ...lab,art:"lab",heading:["Train a model", "in three steps."],
    points:["Pick examples." , "Train.", "Compare answers."],
    cta:"Get the 90-Day Career Switch",
  },
};

export function adCreativeElement(landing: AdLanding): React.ReactElement | null {
  if (!Object.prototype.hasOwnProperty.call(modelLabPrints, landing.id)) return null;
  return <CampaignPrint copy={modelLabPrints[landing.id]} format={landing.adFormat} />;
}

export function adCreativeSize(landing: AdLanding) {
  return AD_CREATIVE_SIZE[landing.adFormat];
}

/** Public URL Meta fetches the image from. */
export function adCreativeUrl(siteUrl: string, landing: AdLanding) {
  return `${siteUrl.replace(/\/$/, "")}/api/og/ad/${landing.id}`;
}
