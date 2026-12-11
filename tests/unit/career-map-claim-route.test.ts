import { beforeEach, describe, expect, test, vi } from "vitest";
import { CAREER_MAP_COOKIE_NAME, CAREER_MAP_OWNER_COOKIE_NAME, EXAMPLE_CAREER_MAP, EXAMPLE_CAREER_MAP_INPUT } from "@aitutor/shared";

const { mockGetAuthSeed, mockBilling, MockNextRequest, MockNextResponse } = vi.hoisted(() => {
  class HoistedNextRequest extends Request {
    nextUrl: URL;
    constructor(input: string, init?: RequestInit) {
      super(input, init);
      this.nextUrl = new URL(input);
    }
  }
  class HoistedNextResponse extends Response {
    static redirect(url: URL | string, status = 307) {
      return new HoistedNextResponse(null, { status, headers: { location: String(url) } });
    }
  }
  return { mockGetAuthSeed: vi.fn(), mockBilling: vi.fn(), MockNextRequest: HoistedNextRequest, MockNextResponse: HoistedNextResponse };
});

vi.mock("next/server", () => ({ NextRequest: MockNextRequest, NextResponse: MockNextResponse }), { virtual: true });
vi.mock("../../apps/web/node_modules/next/server.js", () => ({ NextRequest: MockNextRequest, NextResponse: MockNextResponse }));
vi.mock("@/lib/auth", () => ({ getAuthSeed: mockGetAuthSeed }));
vi.mock("@/lib/runtime", () => ({ runtimeGetBillingAccessState: mockBilling }));

import { GET as claimGet } from "../../apps/web/app/api/career-map/claim/route";
import { issueCareerMapClaim } from "../../apps/web/lib/career-map/claim-token";
import {
  addCareerMapOwnerKey,
  completeCareerMapRecord,
  createCareerMapRecord,
  findCareerMapById,
  generateCareerMapOwnerKey,
  hashCareerMapOwnerKey,
  resetCareerMapStateForTests,
} from "../../apps/web/lib/career-map/store";

const SIGNED_IN = { userId: "user_claim", name: "New Learner", email: "new.learner@example.com", handleBase: "new-learner" };

async function ownedMap(learnerProfileId: string | null = null) {
  const ownerKey = generateCareerMapOwnerKey();
  const record = await createCareerMapRecord({
    source: "paste",
    inputText: EXAMPLE_CAREER_MAP_INPUT,
    ownerKeyHash: hashCareerMapOwnerKey(ownerKey),
    learnerProfileId,
  });
  const completed = await completeCareerMapRecord({ id: record.id, map: EXAMPLE_CAREER_MAP, model: "test-model" });
  return { record: completed, ownerKey };
}

function claimRequest(claim: string | null, cookie: string | null = null) {
  const url = `http://localhost/api/career-map/claim${claim ? `?claim=${encodeURIComponent(claim)}` : ""}`;
  return claimGet(new MockNextRequest(url, cookie ? { headers: { cookie } } : undefined) as never);
}

beforeEach(() => {
  resetCareerMapStateForTests();
  mockGetAuthSeed.mockReset();
  mockGetAuthSeed.mockResolvedValue(SIGNED_IN);
  mockBilling.mockReset();
  mockBilling.mockResolvedValue({ profile: { id: "profile-new" } });
});

describe("GET /api/career-map/claim", () => {
  test("signed out: back to sign-up with this URL as the return path, nothing linked", async () => {
    mockGetAuthSeed.mockResolvedValue(null);
    const { record } = await ownedMap();
    const claim = issueCareerMapClaim({ mapId: record.id });
    const res = await claimRequest(claim);
    expect(res.status).toBe(303);
    const location = new URL(res.headers.get("location")!);
    expect(location.pathname).toBe("/sign-up");
    expect(location.searchParams.get("from")).toBe("map");
    expect(location.searchParams.get("redirect_url")).toBe(`/api/career-map/claim?claim=${encodeURIComponent(claim)}`);
    expect((await findCareerMapById(record.id))?.learnerProfileId).toBeNull();
  });

  test("owner cookie path: links the map and goes to Proof Studio", async () => {
    const { record, ownerKey } = await ownedMap();
    // The owner cookie may hold newer keys too.
    const cookieValue = addCareerMapOwnerKey(ownerKey, generateCareerMapOwnerKey());
    const res = await claimRequest(issueCareerMapClaim({ mapId: record.id, ttlMs: -1 }), `${CAREER_MAP_OWNER_COOKIE_NAME}=${encodeURIComponent(cookieValue)}`);
    expect(res.status).toBe(303);
    expect(new URL(res.headers.get("location")!).pathname).toBe("/dashboard/proof");
    // Expired claim, but the cookie proves ownership.
    expect(res.headers.get("x-career-map-claim")).toBe("owner_cookie");
    expect((await findCareerMapById(record.id))?.learnerProfileId).toBe("profile-new");
  });

  test("owner cookie path without a claim uses the map cookie", async () => {
    const { record, ownerKey } = await ownedMap();
    const res = await claimRequest(null, `${CAREER_MAP_COOKIE_NAME}=${record.token}; ${CAREER_MAP_OWNER_COOKIE_NAME}=${encodeURIComponent(ownerKey)}`);
    expect(res.headers.get("x-career-map-claim")).toBe("owner_cookie");
    expect((await findCareerMapById(record.id))?.learnerProfileId).toBe("profile-new");
  });

  test("signed claim path: links an unlinked map when the owner cookie is gone", async () => {
    const { record } = await ownedMap();
    const res = await claimRequest(issueCareerMapClaim({ mapId: record.id }));
    expect(res.headers.get("x-career-map-claim")).toBe("signed_claim");
    expect((await findCareerMapById(record.id))?.learnerProfileId).toBe("profile-new");
  });

  test("the share token alone never links", async () => {
    const { record } = await ownedMap();
    const res = await claimRequest(null, `${CAREER_MAP_COOKIE_NAME}=${record.token}`);
    expect(res.headers.get("x-career-map-claim")).toBe("none");
    expect((await findCareerMapById(record.id))?.learnerProfileId).toBeNull();
  });

  test("an expired or forged claim links nothing", async () => {
    const { record } = await ownedMap();
    const expired = issueCareerMapClaim({ mapId: record.id, now: Date.now() - 31 * 60_000 });
    expect((await claimRequest(expired)).headers.get("x-career-map-claim")).toBe("none");
    const [, sig] = issueCareerMapClaim({ mapId: "other-map" }).split(".");
    const payload = Buffer.from(JSON.stringify({ v: "v1", mapId: record.id, exp: Date.now() + 60_000 })).toString("base64url");
    expect((await claimRequest(`${payload}.${sig}`)).headers.get("x-career-map-claim")).toBe("none");
    expect((await findCareerMapById(record.id))?.learnerProfileId).toBeNull();
  });

  test("a signed claim never moves a linked map, and never plants a map in an account that has one", async () => {
    const linked = await ownedMap("profile-someone-else");
    expect((await claimRequest(issueCareerMapClaim({ mapId: linked.record.id }))).headers.get("x-career-map-claim")).toBe("none");
    expect((await findCareerMapById(linked.record.id))?.learnerProfileId).toBe("profile-someone-else");

    await ownedMap("profile-new");
    const { record } = await ownedMap();
    expect((await claimRequest(issueCareerMapClaim({ mapId: record.id }))).headers.get("x-career-map-claim")).toBe("none");
    expect((await findCareerMapById(record.id))?.learnerProfileId).toBeNull();
  });
});
