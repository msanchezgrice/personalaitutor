import "server-only";

import type { ModelLabFunnelEventKey } from "@/lib/funnel-events";
import { recordPersistedFunnelEvent } from "@/lib/funnel-events-server";

/**
 * Records a Model Lab funnel event (learner_funnel_events). Never throws:
 * analytics must not break a training run. Properties hold ids, counts and
 * error codes only, never sample text or the River checkpoint path.
 */
export async function recordModelLabFunnelEvent(input: {
  eventKey: ModelLabFunnelEventKey;
  learnerProfileId: string;
  eventId?: string | null;
  properties?: Record<string, string | number | boolean | null>;
}) {
  try {
    await recordPersistedFunnelEvent({
      eventKey: input.eventKey,
      eventId: input.eventId ?? null,
      occurredAt: new Date().toISOString(),
      learnerProfileId: input.learnerProfileId,
      funnel: "model_lab",
      path: "/dashboard/proof/lab",
      properties: input.properties ?? {},
    });
  } catch (error) {
    console.error("[model-lab] funnel event failed", {
      eventKey: input.eventKey,
      reason: error instanceof Error ? error.message.slice(0, 200) : "UNKNOWN",
    });
  }
}
