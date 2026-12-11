import vm from "node:vm";
import { describe, expect, test, vi } from "vitest";

vi.mock("next/server", () => ({ NextRequest: Request }), { virtual: true });

import { ATTRIBUTION_STORAGE_KEY, attributionCaptureScript, sanitizeAttribution } from "@/lib/attribution";
import { FBCLID_MAX_LENGTH, META_FBC_MAX_LENGTH, metaFbcFromFbclid, proxyCookiesFor, validMetaFbc } from "@/lib/traffic-type";

const LONG_ID = `IwY2xjawF${"a".repeat(380)}_Zx-9`; // a real-looking click id well past the old 200/300 limits
const TOO_LONG_ID = "A".repeat(FBCLID_MAX_LENGTH + 1);
const T = 1765368000000;

function captureWith(search: string) {
  const store = new Map<string, string>();
  vm.runInNewContext(attributionCaptureScript, {
    window: {
      location: { search, pathname: "/lp/x", protocol: "https:", host: "www.myaiskilltutor.com" },
      localStorage: { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => store.set(k, v) },
    },
    document: { cookie: "", referrer: "" },
    URLSearchParams, JSON, Object, Boolean, String, RegExp, Date, encodeURIComponent, decodeURIComponent,
  });
  return JSON.parse(store.get(ATTRIBUTION_STORAGE_KEY) ?? "{}");
}

describe("fbclid survives whole or not at all", () => {
  test("a long click id is kept whole on the server and in the inline script", () => {
    expect(LONG_ID.length).toBeGreaterThan(300);
    expect(sanitizeAttribution({ fbclid: LONG_ID })?.fbclid).toBe(LONG_ID);
    expect(captureWith(`?fbclid=${LONG_ID}`).last?.fbclid).toBe(LONG_ID);
  });

  test("an id too long to fit a 500-character fbc, or with odd characters, is dropped, never truncated", () => {
    expect(sanitizeAttribution({ fbclid: TOO_LONG_ID, utmSource: "facebook" })?.fbclid).toBeUndefined();
    expect(sanitizeAttribution({ fbclid: "abc<script>", utmSource: "facebook" })?.fbclid).toBeUndefined();
    expect(captureWith(`?utm_source=facebook&fbclid=${TOO_LONG_ID}`).last?.fbclid).toBeUndefined();
  });

  test("the rebuilt fbc keeps the whole id and stays within Stripe's 500-character metadata limit", () => {
    const fbc = metaFbcFromFbclid(LONG_ID, T);
    expect(fbc).toBe(`fb.1.${T}.${LONG_ID}`);
    const longest = metaFbcFromFbclid("B".repeat(FBCLID_MAX_LENGTH), T);
    expect(longest?.length).toBeLessThanOrEqual(META_FBC_MAX_LENGTH);
    expect(META_FBC_MAX_LENGTH).toBe(500);
    expect(metaFbcFromFbclid(TOO_LONG_ID, T)).toBeNull();
  });
});

describe("fb.-prefixed values are validated too", () => {
  test("a well-formed fbc passes; malformed or oversized ones are refused", () => {
    expect(metaFbcFromFbclid(`fb.1.${T}.IwAbc_-9`, 1)).toBe(`fb.1.${T}.IwAbc_-9`);
    expect(validMetaFbc(`fb.2.${T}.IwAbc`)).toBe(`fb.2.${T}.IwAbc`);
    for (const bad of [
      "fb.",
      "fb.1.IwAbc",
      `fb.1.notatime.IwAbc`,
      `fb.1.${T}.`,
      `fb.1.${T}.Iw Abc`,
      `fb.1.${T}.Iw;Abc`,
      `fb.1.${T}.${"C".repeat(600)}`,
      `fb.x.${T}.IwAbc`,
    ]) {
      expect(metaFbcFromFbclid(bad, T), bad).toBeNull();
      expect(validMetaFbc(bad), bad).toBeNull();
    }
  });

  test("the proxy never sets a malformed or oversized _fbc cookie", () => {
    expect(proxyCookiesFor({ searchParams: new URLSearchParams(`fbclid=fb.1.${T}.${"C".repeat(600)}`), cookieHeader: null })).toEqual([]);
    expect(proxyCookiesFor({ searchParams: new URLSearchParams("fbclid=fb.1.x.y"), cookieHeader: null })).toEqual([]);
  });
});
