import "server-only";

type Ga4RelayResult = {
  provider: "ga4";
  delivered: boolean;
  status?: number;
  reason?: string;
};

type Ga4ParamValue = string | number | boolean;

function cleanText(value: string | null | undefined) {
  if (typeof value !== "string") return null;
  const normalized = value.trim();
  return normalized || null;
}

/**
 * Extracts the `<cid1>.<cid2>` GA4 client_id from a `_ga` cookie value (e.g.
 * `GA1.1.1234567890.1700000000`) or returns a bare `<digits>.<digits>` id.
 */
export function parseGaClientId(rawValue: string | null | undefined): string | null {
  const cleaned = cleanText(rawValue);
  if (!cleaned) return null;
  const gaCookieMatch = cleaned.match(/^GA\d+\.\d+\.(\d+\.\d+)$/i);
  if (gaCookieMatch?.[1]) return gaCookieMatch[1];
  if (/^\d+\.\d+$/.test(cleaned)) return cleaned;
  return null;
}

function sanitizeGa4Params(input: Record<string, string | number | boolean | null | undefined> | undefined) {
  const params: Record<string, Ga4ParamValue> = {};
  if (!input) return params;
  for (const [key, value] of Object.entries(input)) {
    if (value === null || value === undefined) continue;
    if (typeof value === "number" && !Number.isFinite(value)) continue;
    if (typeof value === "string" && !value.trim()) continue;
    params[key] = typeof value === "string" ? value.trim().slice(0, 100) : value;
  }
  return params;
}

export async function sendGa4MeasurementEvent(input: {
  name: string;
  clientId: string;
  params?: Record<string, string | number | boolean | null | undefined>;
  timestampMicros?: number;
}): Promise<Ga4RelayResult> {
  const measurementId = cleanText(process.env.NEXT_PUBLIC_GA_MEASUREMENT_ID);
  const apiSecret = cleanText(process.env.GA4_MEASUREMENT_PROTOCOL_API_SECRET);
  if (!measurementId || !apiSecret) {
    return { provider: "ga4", delivered: false, reason: "MISSING_CONFIG" };
  }

  const clientId = cleanText(input.clientId);
  if (!clientId) {
    return { provider: "ga4", delivered: false, reason: "MISSING_CLIENT_ID" };
  }

  const res = await fetch(
    `https://www.google-analytics.com/mp/collect?measurement_id=${encodeURIComponent(measurementId)}&api_secret=${encodeURIComponent(apiSecret)}`,
    {
      method: "POST",
      headers: {
        "content-type": "application/json",
      },
      body: JSON.stringify({
        client_id: clientId,
        ...(typeof input.timestampMicros === "number" && Number.isFinite(input.timestampMicros)
          ? { timestamp_micros: Math.trunc(input.timestampMicros) }
          : {}),
        events: [
          {
            name: input.name,
            params: sanitizeGa4Params(input.params),
          },
        ],
      }),
    },
  );

  return {
    provider: "ga4",
    delivered: res.ok,
    status: res.status,
    reason: res.ok ? undefined : "GA4_RELAY_FAILED",
  };
}
