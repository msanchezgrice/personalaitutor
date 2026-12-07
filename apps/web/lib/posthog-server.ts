import "server-only";

type ServerPosthogInput = {
  event: string;
  distinctId: string;
  insertId?: string | null;
  timestamp?: string | null;
  properties?: Record<string, unknown>;
  fetchImpl?: typeof fetch;
};

type ServerPosthogResult =
  | { sent: true; status: number }
  | { sent: false; reason: string; status?: number };

const DEFAULT_POSTHOG_HOST = "https://us.i.posthog.com";
const CAPTURE_TIMEOUT_MS = 3000;

function cleanProperties(properties: Record<string, unknown> | undefined) {
  if (!properties) return {};
  const out: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(properties)) {
    if (value !== undefined && value !== null && value !== "") {
      out[key] = value;
    }
  }
  return out;
}

/**
 * Best-effort PostHog `/capture/` HTTP forwarder for server-only lifecycle
 * events (Stripe webhooks, checkout start, server-generated Career Maps).
 * Never throws so webhook retries and checkout redirects stay insulated.
 */
export async function captureServerPosthogEvent(input: ServerPosthogInput): Promise<ServerPosthogResult> {
  const apiKey = process.env.NEXT_PUBLIC_POSTHOG_KEY?.trim() || process.env.POSTHOG_PROJECT_API_KEY?.trim();
  const distinctId = input.distinctId?.trim();
  if (!apiKey) {
    return { sent: false, reason: "missing_api_key" };
  }
  if (!distinctId) {
    return { sent: false, reason: "missing_distinct_id" };
  }

  const host = (process.env.NEXT_PUBLIC_POSTHOG_HOST?.trim() || DEFAULT_POSTHOG_HOST).replace(/\/+$/, "");
  const insertId = input.insertId?.trim();
  const fetchFn = input.fetchImpl ?? globalThis.fetch;
  if (typeof fetchFn !== "function") {
    return { sent: false, reason: "missing_fetch" };
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), CAPTURE_TIMEOUT_MS);

  try {
    const response = await fetchFn(`${host}/capture/`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
      },
      body: JSON.stringify({
        api_key: apiKey,
        event: input.event,
        distinct_id: distinctId,
        timestamp: input.timestamp || new Date().toISOString(),
        properties: {
          ...cleanProperties(input.properties),
          ...(insertId ? { $insert_id: insertId } : {}),
          $lib: "aitutor-server",
        },
      }),
      signal: controller.signal,
    });

    if (!response.ok) {
      return { sent: false, reason: "http_error", status: response.status };
    }
    return { sent: true, status: response.status };
  } catch (error) {
    return {
      sent: false,
      reason: error instanceof Error ? error.message : "capture_failed",
    };
  } finally {
    clearTimeout(timer);
  }
}
