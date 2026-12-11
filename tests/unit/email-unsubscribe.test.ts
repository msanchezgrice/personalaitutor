import { describe, expect, test } from "vitest";
import {
  appendUnsubscribeFooter,
  buildListUnsubscribeHeaders,
  buildUnsubscribeUrl,
  checkEmailSuppression,
  escapeLikePattern,
  generateUnsubscribeToken,
  getOrCreateUnsubscribeToken,
  isTestEmailAddress,
  isWellFormedUnsubscribeToken,
  lookupUnsubscribeToken,
  memoryUnsubscribeStore,
  prepareMarketingEmail,
  recordUnsubscribeForAddress,
  unsubscribeByToken,
  type UnsubscribeStore,
} from "@aitutor/shared";

const BASE = "https://www.myaiskilltutor.com";

describe("unsubscribe tokens", () => {
  test("tokens are random, 43-char base64url, and never contain the address", () => {
    const a = generateUnsubscribeToken();
    const b = generateUnsubscribeToken();
    expect(a).not.toBe(b);
    expect(a).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(isWellFormedUnsubscribeToken(a)).toBe(true);
    expect(isWellFormedUnsubscribeToken("short")).toBe(false);
    expect(isWellFormedUnsubscribeToken("a@b.com".padEnd(40, "x"))).toBe(false);
  });

  test("get-or-create returns the same token for the same address, any case", async () => {
    const store = memoryUnsubscribeStore();
    const first = await getOrCreateUnsubscribeToken(store, "Person@Mail.com ");
    const second = await getOrCreateUnsubscribeToken(store, "person@mail.com");
    expect(first.ok && second.ok && first.token === second.token).toBe(true);
    expect(store.rows.size).toBe(1);
    expect(store.rows.get("person@mail.com")?.unsubscribedAt).toBeNull();
  });

  test("a row without a token (opt-out recorded by the webhook) gets one, and stays unsubscribed", async () => {
    const store = memoryUnsubscribeStore();
    store.rows.set("p@mail.com", { email: "p@mail.com", token: null, unsubscribedAt: "2026-12-01T00:00:00Z", source: "x", reason: null });
    const result = await getOrCreateUnsubscribeToken(store, "p@mail.com");
    expect(result.ok).toBe(true);
    expect(store.rows.get("p@mail.com")?.unsubscribedAt).toBe("2026-12-01T00:00:00Z");
  });

  test("a store error is a named error, not a silent fallback", async () => {
    const store = { ...memoryUnsubscribeStore(), findByEmail: async () => { throw new Error("column token does not exist"); } } as UnsubscribeStore;
    const result = await getOrCreateUnsubscribeToken(store, "p@mail.com");
    expect(result).toMatchObject({ ok: false, errorCode: "UNSUBSCRIBE_TOKEN_UNAVAILABLE" });
  });

  test("links and headers carry the token only, never the address", async () => {
    const url = buildUnsubscribeUrl(BASE + "/", "tok_abcdefghijklmnopqrstuvwxyz0123456789AB");
    expect(url).toBe(`${BASE}/unsubscribe?t=tok_abcdefghijklmnopqrstuvwxyz0123456789AB`);
    expect(buildListUnsubscribeHeaders(url)).toEqual({
      "List-Unsubscribe": `<${url}>`,
      "List-Unsubscribe-Post": "List-Unsubscribe=One-Click",
    });
  });

  test("footer is added to html and text", () => {
    const out = appendUnsubscribeFooter({ html: "<p>Hi</p>", text: "Hi" }, `${BASE}/unsubscribe?t=abc`);
    expect(out.html).toContain(`href="${BASE}/unsubscribe?t=abc"`);
    expect(out.text).toContain(`Unsubscribe: ${BASE}/unsubscribe?t=abc`);
    expect(out.html.startsWith("<p>Hi</p>")).toBe(true);
  });
});

describe("unsubscribe by token", () => {
  test("unknown or malformed tokens change nothing", async () => {
    const store = memoryUnsubscribeStore();
    expect(await unsubscribeByToken(store, "nope", { source: "link" })).toBe("unknown_token");
    expect(await unsubscribeByToken(store, generateUnsubscribeToken(), { source: "link" })).toBe("unknown_token");
    expect(await lookupUnsubscribeToken(store, null)).toBe("unknown_token");
  });

  test("POST unsubscribes once; repeating is harmless", async () => {
    const store = memoryUnsubscribeStore();
    const token = await getOrCreateUnsubscribeToken(store, "p@mail.com");
    if (!token.ok) throw new Error("no token");
    expect(await lookupUnsubscribeToken(store, token.token)).toBe("subscribed");
    expect(await unsubscribeByToken(store, token.token, { source: "one_click" })).toBe("unsubscribed");
    expect(await unsubscribeByToken(store, token.token, { source: "link" })).toBe("already_unsubscribed");
    expect(store.rows.get("p@mail.com")).toMatchObject({ source: "one_click" });
    expect(await lookupUnsubscribeToken(store, token.token)).toBe("unsubscribed");
  });
});

describe("one suppression check for every sender", () => {
  test("unsubscribed addresses and Resend opt-out events are suppressed", async () => {
    const store = memoryUnsubscribeStore({ suppressedByProvider: ["bounced@mail.com", "learner-9"] });
    await recordUnsubscribeForAddress(store, { email: "Gone@Mail.com", source: "resend_webhook", reason: "complained" });
    expect(await checkEmailSuppression(store, { email: "gone@mail.com" })).toEqual({ ok: true, suppressed: true, reason: "unsubscribed" });
    expect(await checkEmailSuppression(store, { email: "bounced@mail.com" })).toEqual({ ok: true, suppressed: true, reason: "provider_event" });
    expect(await checkEmailSuppression(store, { email: "x@mail.com", learnerProfileId: "learner-9" })).toEqual({
      ok: true,
      suppressed: true,
      reason: "provider_event",
    });
    expect(await checkEmailSuppression(store, { email: "fine@mail.com" })).toEqual({ ok: true, suppressed: false });
  });

  test("prepareMarketingEmail: link + headers when allowed, a reason when not", async () => {
    const store = memoryUnsubscribeStore({ suppressedByProvider: ["bounced@mail.com"] });
    const ok = await prepareMarketingEmail(store, { email: "fine@mail.com", baseUrl: BASE });
    expect(ok.send).toBe(true);
    if (ok.send) {
      expect(ok.unsubscribeUrl).toMatch(/^https:\/\/www\.myaiskilltutor\.com\/unsubscribe\?t=[A-Za-z0-9_-]{43}$/);
      expect(ok.headers["List-Unsubscribe-Post"]).toBe("List-Unsubscribe=One-Click");
    }
    expect(await prepareMarketingEmail(store, { email: "bounced@mail.com", baseUrl: BASE })).toMatchObject({ send: false, reason: "provider_event" });
    const broken = { ...store, hasProviderSuppressionEvent: async () => { throw new Error("db down"); } } as UnsubscribeStore;
    expect(await prepareMarketingEmail(broken, { email: "fine@mail.com", baseUrl: BASE })).toMatchObject({
      send: false,
      reason: "SUPPRESSION_LOOKUP_FAILED",
    });
  });
});

describe("test addresses", () => {
  test("example/test domains and +qa tags are test traffic; real addresses are not", () => {
    for (const email of ["a@example.com", "a@example.org", "a@test.mail.com", "me+qa@gmail.com", "me+qa2@gmail.com", "a@foo.test", "a@x.invalid"]) {
      expect(isTestEmailAddress(email), email).toBe(true);
    }
    for (const email of ["me@gmail.com", "first.last@company.co", "me+jobs@gmail.com"]) {
      expect(isTestEmailAddress(email), email).toBe(false);
    }
  });

  test("LIKE wildcards in addresses are escaped", () => {
    expect(escapeLikePattern("first_last%x@mail.com")).toBe("first\\_last\\%x@mail.com");
  });
});
