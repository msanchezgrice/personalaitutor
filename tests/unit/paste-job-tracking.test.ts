import { afterEach, expect, test, vi } from "vitest";
import { captureAnalyticsEvent, normalizePaidSource } from "@/lib/analytics";
import { buildServerConversionPayload } from "@/lib/ad-conversions";

afterEach(() => vi.unstubAllGlobals());

test.each([
  ["linkedin", "organic_social", "unknown"],
  ["google", "organic", "unknown"],
  ["facebook", "email", "unknown"],
  ["linkedin", "paid_social", "linkedin"],
  ["facebook", "paid_social", "facebook"],
  ["ig", "paid_social", "facebook"],
])("paid attribution agrees across browser and relay for %s / %s", (utmSource, utmMedium, expected) => {
  const attribution = { last: { utmSource, utmMedium } };
  expect(normalizePaidSource(attribution)).toBe(expected);
  const relay = buildServerConversionPayload({ event: "landing_view" }, {
    sourceUrl: "https://www.myaiskilltutor.com/apply", visitorId: "visitor", attribution,
  });
  expect(relay.paidSource).toBe(expected);
  expect(relay.utmSource).toBe(utmSource);
  expect(relay.utmMedium).toBe(utmMedium);
});

function browser(path = "/apply", qa = false, gpc = false) {
  const fbq = vi.fn();
  const location = new URL("https://www.myaiskilltutor.com" + path);
  vi.stubGlobal("navigator", { globalPrivacyControl: gpc, sendBeacon: () => true });
  vi.stubGlobal("document", { cookie: qa ? "pb_traffic_type=qa" : "" });
  vi.stubGlobal("window", { fbq, location });
  return fbq;
}
const milestone = { action: "drafted", drafted: true, pasted: true, quick: true, posting: 1234 };
test("only a newly created pasted application emits the content-free pixel milestone", () => {
  const fbq = browser();
  captureAnalyticsEvent("job_studio_step", milestone);
  captureAnalyticsEvent("job_studio_outcome", { ...milestone, action: "choice" });
  captureAnalyticsEvent("job_studio_outcome", { ...milestone, drafted: false });
  captureAnalyticsEvent("job_studio_outcome", { ...milestone, pasted: false });
  expect(fbq).not.toHaveBeenCalled();
  captureAnalyticsEvent("job_studio_outcome", milestone);
  expect(fbq.mock.calls).toEqual([["trackCustom", "PastedJobDraftCreated"]]);
});
test.each([["/apply", true, false], ["/apply", false, true], ["/workspace", false, false]] as const)(
  "no draft pixel on ineligible visit %s QA=%s GPC=%s", (path, qa, gpc) => {
    const fbq = browser(path, qa, gpc);
    captureAnalyticsEvent("job_studio_outcome", milestone);
    expect(fbq).not.toHaveBeenCalled();
  },
);
