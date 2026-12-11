import { isUnchangedStarterText } from "@aitutor/shared";
import { trackAdCareerMapLead } from "@/lib/ad-conversions";
import { captureAnalyticsEvent } from "@/lib/analytics";

/**
 * What the /map input flow records when a map has been made (POST
 * /api/career-map succeeded, just before the redirect to /map/[token]).
 *
 * Our own `career_map_completed` event is always captured, with
 * `starter_unchanged` saying whether the text was an untouched starter-chip
 * sample. The ad-platform Lead (pixel `Lead` and the career_map_lead relay to
 * Meta, Google Ads and GA4) is sent only when the visitor wrote or changed the
 * text: a map of our own sample text is not a lead.
 */
export function recordCareerMapCompleted(input: {
  text: string;
  source: string;
  chars: number;
  seconds: number;
  titleId: string | null;
  fit: string | null;
}): { starterUnchanged: boolean; leadEventId: string | null } {
  const starterUnchanged = isUnchangedStarterText(input.text);
  captureAnalyticsEvent("career_map_completed", {
    source: input.source,
    chars: input.chars,
    seconds: input.seconds,
    title_id: input.titleId,
    fit: input.fit,
    starter_unchanged: starterUnchanged,
  });
  const leadEventId = starterUnchanged ? null : trackAdCareerMapLead({ source: input.source });
  return { starterUnchanged, leadEventId };
}
