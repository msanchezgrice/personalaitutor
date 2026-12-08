import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";

const { mockGetAuthSeed, afterQueue } = vi.hoisted(() => ({
  mockGetAuthSeed: vi.fn(),
  afterQueue: [] as Array<() => unknown>,
}));

class MockNextRequest extends Request {
  nextUrl: URL;
  constructor(input: string, init?: RequestInit) {
    super(input, init);
    this.nextUrl = new URL(input);
  }
}

// `after()` queues the task, the way Next runs it once the response is sent.
vi.mock("next/server", () => ({ NextRequest: MockNextRequest }), { virtual: true });
vi.mock("@/lib/enrichment/after-response", () => ({
  runAfterResponse: (task: () => unknown) => afterQueue.push(task),
  flushEnrichmentTasksForTests: async () => {},
}));
vi.mock("@/lib/auth", () => ({ getAuthSeed: mockGetAuthSeed }));

import {
  buildPersonSearchRequest,
  summariseEnformionResponse,
  searchEnformionPersonByEmail,
} from "../../apps/web/lib/enrichment/provider-enformion";
import { enrichContactEmail, resetEnrichmentLogStateForTests } from "../../apps/web/lib/enrichment/enrich";
import { addEnrichmentOptout, hashOptoutEmail, isEmailOptedOut } from "../../apps/web/lib/enrichment/optout";
import {
  getContactEnrichmentByEmail,
  getContactEnrichmentWithRawById,
  listContactEnrichments,
  resetContactEnrichmentStateForTests,
  updateContactEnrichment,
} from "../../apps/web/lib/enrichment/store";
import { resetSignupEnrichmentMemoForTests } from "../../apps/web/lib/enrichment/triggers";
import { createCareerMapRecord, resetCareerMapStateForTests } from "../../apps/web/lib/career-map/store";
import { POST as emailPost } from "../../apps/web/app/api/career-map/[token]/email/route";
import { POST as optoutPost, DELETE as optoutDelete } from "../../apps/web/app/api/admin/enrichment/optout/route";
import { GET as rawGet } from "../../apps/web/app/api/admin/enrichment/[id]/raw/route";
import { runtimeGetBillingAccessState, runtimeGetOrCreateProfile } from "../../apps/web/lib/runtime";

const EMAIL = "jane.q.doe@realmail.io";

const CAMEL_RESPONSE = {
  persons: [
    {
      tahoeId: "G123456789",
      name: { firstName: "Jane", middleName: "Q", lastName: "Doe" },
      fullName: "Jane Q Doe",
      akas: [{ firstName: "Jane", lastName: "Smith" }],
      age: 41,
      dob: "4/1/1985",
      addresses: [
        { fullAddress: "1 Old Rd, Austin, TX 78701", city: "Austin", state: "TX", zip: "78701", firstReportedDate: "1/1/2010", lastReportedDate: "1/1/2015" },
        { fullAddress: "22 New St, Dallas, TX 75201", city: "Dallas", state: "TX", zip: "75201", firstReportedDate: "2/1/2016", lastReportedDate: "11/1/2026" },
      ],
      phoneNumbers: [{ phoneNumber: "(512) 555-0100", phoneType: "Wireless", company: "Carrier X", isConnected: true }],
      emailAddresses: [{ emailAddress: EMAIL }, { emailAddress: "jdoe.alt@othermail.io" }],
      relativesSummary: [{ firstName: "John", lastName: "Doe", age: 70, relativeType: "Parent" }],
      associatesSummary: [{ firstName: "Pat", lastName: "Roe" }],
    },
  ],
  pagination: { totalResults: 2 },
  isError: false,
};

const PASCAL_RESPONSE = {
  Persons: [
    {
      TahoeId: "G987",
      Name: { FirstName: "Jane", LastName: "Doe" },
      Age: "41",
      Addresses: [{ FullAddress: "22 New St, Dallas, TX 75201", City: "Dallas", State: "TX" }],
      PhoneNumbers: [{ PhoneNumber: "(512) 555-0100", PhoneType: "Wireless", IsConnected: "true" }],
      EmailAddresses: [{ EmailAddress: "JDOE.ALT@othermail.io" }],
      RelativesSummary: [{ FirstName: "John", LastName: "Doe" }],
      AssociatesSummary: [],
    },
  ],
};

type FetchCall = { url: string; init: RequestInit };

function mockProvider(responder: () => unknown | Promise<unknown> = () => CAMEL_RESPONSE, status = 200) {
  const calls: FetchCall[] = [];
  const fetchMock = vi.fn(async (url: string, init: RequestInit) => {
    calls.push({ url, init });
    if (!String(url).includes("enformion")) throw new Error(`UNEXPECTED_FETCH`);
    const body = await responder();
    return { ok: status >= 200 && status < 300, status, json: async () => body, text: async () => JSON.stringify(body) };
  });
  vi.stubGlobal("fetch", fetchMock);
  return calls;
}

function configure() {
  vi.stubEnv("ENFORMION_AP_NAME", "ap-name-test");
  vi.stubEnv("ENFORMION_AP_PASSWORD", "ap-password-test");
}

async function runAfterQueue() {
  while (afterQueue.length) {
    const task = afterQueue.shift()!;
    await task();
  }
}

beforeEach(() => {
  resetContactEnrichmentStateForTests();
  resetCareerMapStateForTests();
  resetSignupEnrichmentMemoForTests();
  resetEnrichmentLogStateForTests();
  afterQueue.length = 0;
  mockGetAuthSeed.mockReset();
  vi.stubEnv("CONTACT_ENRICHMENT_SALT", "test-salt");
  vi.stubEnv("ADMIN_EMAIL_ALLOWLIST", "admin@ops.io");
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("EnformionGO provider", () => {
  test("Person Search request: endpoint, headers and email-only body", () => {
    const { url, init } = buildPersonSearchRequest(EMAIL, { apName: "n", apPassword: "p", apiBase: "https://devapi.enformion.com" });
    expect(url).toBe("https://devapi.enformion.com/PersonSearch");
    expect(init.method).toBe("POST");
    expect(init.headers).toEqual({
      "content-type": "application/json",
      accept: "application/json",
      "galaxy-ap-name": "n",
      "galaxy-ap-password": "p",
      "galaxy-search-type": "Person",
    });
    expect(JSON.parse(String(init.body))).toEqual({ Email: EMAIL, Page: 1, ResultsPerPage: 5 });
  });

  test("ENFORMION_API_BASE overrides the base and the call goes to /PersonSearch only", async () => {
    configure();
    vi.stubEnv("ENFORMION_API_BASE", "https://api.enformion.example/");
    const calls = mockProvider();
    await enrichContactEmail({ email: EMAIL, source: "career_map" });
    expect(calls).toHaveLength(1);
    expect(calls[0].url).toBe("https://api.enformion.example/PersonSearch");
    expect(calls[0].init.signal).toBeInstanceOf(AbortSignal);
  });

  test("parses the camelCase shape into the normalised summary", () => {
    const summary = summariseEnformionResponse(CAMEL_RESPONSE, EMAIL);
    expect(summary).toMatchObject({
      personId: "G123456789",
      matchCount: 2,
      fullName: "Jane Q Doe",
      otherNames: ["Jane Smith"],
      age: 41,
      dateOfBirth: "4/1/1985",
      otherEmails: ["jdoe.alt@othermail.io"],
      relatives: [{ name: "John Doe", age: 70, relation: "Parent" }],
      associates: [{ name: "Pat Roe", age: null }],
    });
    expect(summary.phones).toEqual([
      { number: "(512) 555-0100", type: "Wireless", carrier: "Carrier X", connected: true, firstSeen: null, lastSeen: null },
    ]);
    expect(summary.addresses.map((a) => [a.city, a.mostRecent])).toEqual([["Austin", false], ["Dallas", true]]);
  });

  test("parses the PascalCase shape the same way", () => {
    const summary = summariseEnformionResponse(PASCAL_RESPONSE, EMAIL);
    expect(summary).toMatchObject({
      personId: "G987",
      matchCount: 1,
      fullName: "Jane Doe",
      age: 41,
      otherEmails: ["jdoe.alt@othermail.io"],
      relatives: [{ name: "John Doe" }],
    });
    expect(summary.phones[0]).toMatchObject({ number: "(512) 555-0100", type: "Wireless", connected: true });
    expect(summary.addresses[0]).toMatchObject({ city: "Dallas", state: "TX", mostRecent: true });
  });

  test("no persons -> not_found; HTTP failure, isError and timeouts -> error codes", async () => {
    const creds = { apName: "n", apPassword: "p", apiBase: "https://devapi.enformion.com" };
    mockProvider(() => ({ persons: [] }));
    expect((await searchEnformionPersonByEmail(EMAIL, creds)).status).toBe("not_found");
    mockProvider(() => ({ message: "nope" }), 500);
    expect(await searchEnformionPersonByEmail(EMAIL, creds)).toMatchObject({ status: "error", error: "ENFORMION_HTTP_500" });
    mockProvider(() => ({ isError: true, error: { warnings: ["bad"] } }));
    expect(await searchEnformionPersonByEmail(EMAIL, creds)).toMatchObject({ status: "error", error: "ENFORMION_API_ERROR" });
    vi.stubGlobal("fetch", vi.fn(async () => {
      const error = new Error("aborted");
      error.name = "AbortError";
      throw error;
    }));
    expect(await searchEnformionPersonByEmail(EMAIL, creds)).toMatchObject({ status: "error", error: "ENFORMION_TIMEOUT" });
  });
});

describe("enrichContactEmail rules", () => {
  test("not configured: no provider call, no record, one console.info per cold start", async () => {
    const calls = mockProvider();
    const info = vi.spyOn(console, "info").mockImplementation(() => {});
    expect(await enrichContactEmail({ email: EMAIL, source: "career_map" })).toBe("skipped_not_configured");
    expect(await enrichContactEmail({ email: EMAIL, source: "signup" })).toBe("skipped_not_configured");
    expect(calls).toHaveLength(0);
    expect(await getContactEnrichmentByEmail(EMAIL)).toBeNull();
    expect(info.mock.calls.filter((c) => String(c[0]).includes("not configured"))).toHaveLength(1);
  });

  test("found: stores the summary and the complete raw response", async () => {
    configure();
    mockProvider();
    expect(await enrichContactEmail({ email: `  ${EMAIL.toUpperCase()} `, source: "career_map", careerMapId: null })).toBe("found");
    const record = await getContactEnrichmentByEmail(EMAIL);
    expect(record).toMatchObject({ email: EMAIL, status: "found", matchCount: 2, provider: "enformiongo", source: "career_map" });
    expect(record?.summary?.fullName).toBe("Jane Q Doe");
    const full = await getContactEnrichmentWithRawById(record!.id);
    expect(full?.raw).toEqual(CAMEL_RESPONSE);
  });

  test("GPC: records skipped_gpc, never calls the provider, and stays skipped later", async () => {
    configure();
    const calls = mockProvider();
    expect(await enrichContactEmail({ email: EMAIL, source: "career_map", gpc: true })).toBe("skipped_gpc");
    expect((await getContactEnrichmentByEmail(EMAIL))?.status).toBe("skipped_gpc");
    expect(await enrichContactEmail({ email: EMAIL, source: "signup" })).toBe("skipped_duplicate");
    expect(calls).toHaveLength(0);
  });

  test("opted out: no provider call and nothing stored", async () => {
    configure();
    const calls = mockProvider();
    await addEnrichmentOptout({ email: EMAIL });
    expect(await enrichContactEmail({ email: EMAIL, source: "career_map" })).toBe("opted_out");
    expect(calls).toHaveLength(0);
    expect(await getContactEnrichmentByEmail(EMAIL)).toBeNull();
  });

  test("skip list: example domains, test. domains, +qa addresses and CONTACT_ENRICHMENT_SKIP_EMAILS", async () => {
    configure();
    vi.stubEnv("CONTACT_ENRICHMENT_SKIP_EMAILS", "ops@realmail.io, @internal.co");
    const calls = mockProvider();
    for (const email of ["a@example.com", "b@example.org", "c@test.realmail.io", "d+qa1@realmail.io", "ops@realmail.io", "x@internal.co"]) {
      expect(await enrichContactEmail({ email, source: "career_map" }), email).toBe("skipped_non_person");
    }
    expect(calls).toHaveLength(0);
    expect((await listContactEnrichments({ page: 1, pageSize: 10 })).total).toBe(0);
  });

  test("one lookup per email, ever", async () => {
    configure();
    const calls = mockProvider(() => ({ persons: [] }));
    expect(await enrichContactEmail({ email: EMAIL, source: "career_map" })).toBe("not_found");
    expect(await enrichContactEmail({ email: EMAIL, source: "signup" })).toBe("skipped_duplicate");
    expect(calls).toHaveLength(1);
  });

  test("an error is retried only after 24 hours", async () => {
    configure();
    const calls = mockProvider(() => ({}), 503);
    expect(await enrichContactEmail({ email: EMAIL, source: "career_map" })).toBe("error");
    expect((await getContactEnrichmentByEmail(EMAIL))?.error).toBe("ENFORMION_HTTP_503");
    expect(await enrichContactEmail({ email: EMAIL, source: "career_map" })).toBe("skipped_duplicate");
    expect(calls).toHaveLength(1);

    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(Date.now() + 25 * 60 * 60 * 1000);
    try {
      mockProvider();
      expect(await enrichContactEmail({ email: EMAIL, source: "signup" })).toBe("found");
      expect((await getContactEnrichmentByEmail(EMAIL))).toMatchObject({ status: "found", error: null });
    } finally {
      vi.useRealTimers();
    }
  });

  test("global daily cap on provider calls", async () => {
    configure();
    vi.stubEnv("CONTACT_ENRICHMENT_DAILY_CAP", "2");
    const calls = mockProvider(() => ({ persons: [] }));
    expect(await enrichContactEmail({ email: "one@realmail.io", source: "career_map" })).toBe("not_found");
    expect(await enrichContactEmail({ email: "two@realmail.io", source: "career_map" })).toBe("not_found");
    expect(await enrichContactEmail({ email: "three@realmail.io", source: "career_map" })).toBe("skipped_cap");
    expect(calls).toHaveLength(2);
    expect(await getContactEnrichmentByEmail("three@realmail.io")).toBeNull();
  });

  test("never throws, even when fetch itself blows up", async () => {
    configure();
    vi.stubGlobal("fetch", vi.fn(async () => { throw new Error("boom"); }));
    await expect(enrichContactEmail({ email: EMAIL, source: "career_map" })).resolves.toBe("error");
  });

  test("nothing is logged with the email or any part of the response", async () => {
    const spies = (["log", "info", "warn", "error", "debug"] as const).map((level) => vi.spyOn(console, level).mockImplementation(() => {}));
    await enrichContactEmail({ email: EMAIL, source: "career_map" }); // not configured
    configure();
    mockProvider();
    await enrichContactEmail({ email: EMAIL, source: "career_map" });
    mockProvider(() => ({ message: EMAIL }), 500);
    await enrichContactEmail({ email: "other.person@realmail.io", source: "signup" });
    await enrichContactEmail({ email: "gpc.person@realmail.io", source: "signup", gpc: true });
    vi.stubGlobal("fetch", vi.fn(async () => { throw new Error(`network down for ${EMAIL}`); }));
    await enrichContactEmail({ email: "third.person@realmail.io", source: "signup" });
    const logged = JSON.stringify(spies.flatMap((spy) => spy.mock.calls));
    expect(logged.length).toBeGreaterThan(10);
    for (const secret of [EMAIL, "realmail", "Jane", "Doe", "555-0100", "Austin", "Dallas", "G123456789", "ap-password-test"]) {
      expect(logged, secret).not.toContain(secret);
    }
  });
});

describe("opt-outs", () => {
  test("store a salted hash, not the email, and delete stored enrichment", async () => {
    configure();
    mockProvider();
    await enrichContactEmail({ email: EMAIL, source: "career_map" });
    expect(await getContactEnrichmentByEmail(EMAIL)).not.toBeNull();
    const hash = hashOptoutEmail(EMAIL);
    expect(hash).toMatch(/^[0-9a-f]{64}$/);
    expect(hash).not.toBe(hashOptoutEmail(EMAIL.replace("jane", "june")));
    vi.stubEnv("CONTACT_ENRICHMENT_SALT", "other-salt");
    expect(hashOptoutEmail(EMAIL)).not.toBe(hash);
    vi.stubEnv("CONTACT_ENRICHMENT_SALT", "test-salt");

    expect(await addEnrichmentOptout({ email: EMAIL.toUpperCase(), note: "asked by email" })).toEqual({ deleted: 1 });
    expect(await getContactEnrichmentByEmail(EMAIL)).toBeNull();
    expect(await isEmailOptedOut(EMAIL)).toBe(true);
  });
});

describe("career map email trigger", () => {
  async function newMap() {
    return createCareerMapRecord({ source: "paste", inputText: "I ran a warehouse for ten years." });
  }

  function postEmail(token: string, email: string, extraHeaders: Record<string, string> = {}) {
    return emailPost(
      new Request(`http://localhost/api/career-map/${token}/email`, {
        method: "POST",
        headers: { "content-type": "application/json", cookie: `mast_cm=${encodeURIComponent(token)}`, ...extraHeaders },
        body: JSON.stringify({ email }),
      }),
      { params: Promise.resolve({ token }) },
    );
  }

  test("runs once, after the response, and leaves the response unchanged", async () => {
    configure();
    let release: () => void = () => {};
    const gate = new Promise<void>((resolve) => { release = resolve; });
    const calls = mockProvider(async () => { await gate; return CAMEL_RESPONSE; });
    const map = await newMap();

    const res = await postEmail(map.token, EMAIL);
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ok: true, captured: true, emailed: false, mapPath: `/map/${map.token}` });
    // Response is complete before the provider is even called.
    expect(calls).toHaveLength(0);
    expect(afterQueue).toHaveLength(1);

    const running = runAfterQueue();
    release();
    await running;
    expect(calls).toHaveLength(1);
    expect(await getContactEnrichmentByEmail(EMAIL)).toMatchObject({ status: "found", source: "career_map", careerMapId: map.id });

    // Saving the same address again does not trigger a second lookup.
    const again = await postEmail(map.token, EMAIL);
    expect(again.status).toBe(200);
    expect(afterQueue).toHaveLength(0);
  });

  test("Sec-GPC: 1 is passed through: recorded as skipped_gpc, no provider call", async () => {
    configure();
    const calls = mockProvider();
    const map = await newMap();
    const res = await postEmail(map.token, EMAIL, { "sec-gpc": "1" });
    expect(res.status).toBe(200);
    await runAfterQueue();
    expect(calls).toHaveLength(0);
    expect((await getContactEnrichmentByEmail(EMAIL))?.status).toBe("skipped_gpc");
  });

  test("not configured: nothing is scheduled", async () => {
    vi.spyOn(console, "info").mockImplementation(() => {});
    const map = await newMap();
    const res = await postEmail(map.token, EMAIL);
    expect(res.status).toBe(200);
    expect(afterQueue).toHaveLength(0);
  });
});

describe("sign-up trigger", () => {
  test("fires once when a profile is first created, not on later loads", async () => {
    configure();
    const calls = mockProvider(() => ({ persons: [] }));
    const userId = `user_enrich_${Date.now()}`;
    const seed = { name: "Jane Doe", email: EMAIL, handleBase: "jane-doe" };
    await runtimeGetBillingAccessState({ userId, seed });
    await runtimeGetBillingAccessState({ userId, seed });
    await runtimeGetOrCreateProfile({ userId, email: EMAIL });
    await runAfterQueue();
    expect(calls).toHaveLength(1);
    expect(await getContactEnrichmentByEmail(EMAIL)).toMatchObject({ source: "signup", learnerProfileId: userId, status: "not_found" });

    // A second new account with the same email is still deduped by the one-lookup rule.
    resetSignupEnrichmentMemoForTests();
    await runtimeGetOrCreateProfile({ userId: `${userId}_b`, email: EMAIL });
    await runAfterQueue();
    expect(calls).toHaveLength(1);
  });

  test("a profile created without an email does not trigger", async () => {
    configure();
    const calls = mockProvider();
    await runtimeGetOrCreateProfile({ userId: `user_noemail_${Date.now()}` });
    await runAfterQueue();
    expect(calls).toHaveLength(0);
  });
});

describe("admin APIs", () => {
  function json(method: string, url: string, body?: unknown) {
    return new Request(url, { method, headers: { "content-type": "application/json" }, body: body === undefined ? undefined : JSON.stringify(body) });
  }

  test("401 signed out, 403 for non-admins on every admin route", async () => {
    configure();
    mockProvider();
    await enrichContactEmail({ email: EMAIL, source: "career_map" });
    const record = await getContactEnrichmentByEmail(EMAIL);

    for (const [seed, status] of [[null, 401], [{ userId: "u1", email: "learner@realmail.io" }, 403], [{ userId: "u2", email: null }, 403]] as const) {
      mockGetAuthSeed.mockResolvedValue(seed);
      expect((await optoutPost(json("POST", "http://localhost/api/admin/enrichment/optout", { email: EMAIL }))).status).toBe(status);
      expect((await optoutDelete(json("DELETE", "http://localhost/api/admin/enrichment/optout", { email: EMAIL }))).status).toBe(status);
      const raw = await rawGet(new Request(`http://localhost/api/admin/enrichment/${record!.id}/raw`), { params: Promise.resolve({ id: record!.id }) });
      expect(raw.status).toBe(status);
      expect(await raw.text()).not.toContain("Jane");
    }
    expect(await getContactEnrichmentByEmail(EMAIL)).not.toBeNull();
  });

  test("admin: raw download, opt-out deletes stored data, and undo", async () => {
    configure();
    mockProvider();
    await enrichContactEmail({ email: EMAIL, source: "career_map" });
    const record = await getContactEnrichmentByEmail(EMAIL);
    mockGetAuthSeed.mockResolvedValue({ userId: "admin", email: "Admin@Ops.io" });

    const raw = await rawGet(new Request(`http://localhost/api/admin/enrichment/${record!.id}/raw`), { params: Promise.resolve({ id: record!.id }) });
    expect(raw.status).toBe(200);
    expect(raw.headers.get("content-disposition")).toContain("attachment");
    expect(JSON.parse(await raw.text())).toEqual(CAMEL_RESPONSE);

    const added = await optoutPost(json("POST", "http://localhost/api/admin/enrichment/optout", { email: EMAIL, note: "support ticket" }));
    expect(await added.json()).toEqual({ ok: true, optedOut: true, deletedRecords: 1 });
    expect(await getContactEnrichmentByEmail(EMAIL)).toBeNull();
    expect(await isEmailOptedOut(EMAIL)).toBe(true);

    const removed = await optoutDelete(json("DELETE", "http://localhost/api/admin/enrichment/optout", { email: EMAIL }));
    expect(await removed.json()).toEqual({ ok: true, removed: true });
    expect(await isEmailOptedOut(EMAIL)).toBe(false);

    expect((await optoutPost(json("POST", "http://localhost/api/admin/enrichment/optout", { email: "nope" }))).status).toBe(400);
  });

  test("updateContactEnrichment keeps other fields (store sanity)", async () => {
    configure();
    mockProvider(() => ({ persons: [] }));
    await enrichContactEmail({ email: EMAIL, source: "career_map" });
    const record = await getContactEnrichmentByEmail(EMAIL);
    await updateContactEnrichment(record!.id, { error: "X" });
    expect(await getContactEnrichmentByEmail(EMAIL)).toMatchObject({ status: "not_found", error: "X" });
  });
});
