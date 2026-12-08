import "server-only";

/**
 * EnformionGO Person Search, by email only.
 *
 * The ONLY Enformion endpoint this codebase calls is `POST /PersonSearch` with
 * `galaxy-search-type: Person`. No criminal, property, bankruptcy, business or
 * other searches (see AGENTS.md, "Contact enrichment").
 *
 * Credentials are read at call time and are never logged. Field names come
 * back in mixed casing (`persons` / `Persons`, `emailAddresses` /
 * `EmailAddresses`), so every read goes through `field()`, which matches keys
 * case-insensitively.
 */

export const ENFORMION_PROVIDER = "enformiongo";
export const ENFORMION_DEFAULT_API_BASE = "https://devapi.enformion.com";
export const ENFORMION_PERSON_SEARCH_PATH = "/PersonSearch";
export const ENFORMION_TIMEOUT_MS = 10_000;

export type EnformionCredentials = { apName: string; apPassword: string; apiBase: string };

/** Credentials from the environment, or null when either one is missing. */
export function readEnformionCredentials(): EnformionCredentials | null {
  const apName = process.env.ENFORMION_AP_NAME?.trim();
  const apPassword = process.env.ENFORMION_AP_PASSWORD?.trim();
  if (!apName || !apPassword) return null;
  const apiBase = (process.env.ENFORMION_API_BASE?.trim() || ENFORMION_DEFAULT_API_BASE).replace(/\/+$/, "");
  return { apName, apPassword, apiBase };
}

// --- normalised summary -----------------------------------------------------

export type EnrichmentPhone = {
  number: string;
  type: string | null;
  carrier: string | null;
  connected: boolean | null;
  firstSeen: string | null;
  lastSeen: string | null;
};

export type EnrichmentAddress = {
  full: string;
  city: string | null;
  state: string | null;
  zip: string | null;
  firstSeen: string | null;
  lastSeen: string | null;
  mostRecent: boolean;
};

export type EnrichmentPersonRef = { name: string; age: number | null; relation: string | null };

export type EnrichmentSummary = {
  personId: string | null;
  matchCount: number;
  fullName: string | null;
  otherNames: string[];
  age: number | null;
  dateOfBirth: string | null;
  phones: EnrichmentPhone[];
  addresses: EnrichmentAddress[];
  otherEmails: string[];
  relatives: EnrichmentPersonRef[];
  associates: EnrichmentPersonRef[];
};

export type EnformionLookupResult =
  | { status: "found"; summary: EnrichmentSummary; raw: unknown }
  | { status: "not_found"; summary: EnrichmentSummary; raw: unknown }
  | { status: "error"; error: string; raw: unknown | null };

// --- tolerant readers -------------------------------------------------------

type Obj = Record<string, unknown>;

function isObj(value: unknown): value is Obj {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/** First present value among `names`, matching keys case-insensitively. */
export function field(source: unknown, ...names: string[]): unknown {
  if (!isObj(source)) return undefined;
  for (const name of names) {
    if (name in source && source[name] !== undefined && source[name] !== null) return source[name];
    const lower = name.toLowerCase();
    for (const key of Object.keys(source)) {
      if (key.toLowerCase() === lower && source[key] !== undefined && source[key] !== null) return source[key];
    }
  }
  return undefined;
}

function arr(source: unknown, ...names: string[]): unknown[] {
  const value = field(source, ...names);
  return Array.isArray(value) ? value : [];
}

function str(source: unknown, ...names: string[]): string | null {
  const value = field(source, ...names);
  if (typeof value === "string") return value.trim() || null;
  if (typeof value === "number" && Number.isFinite(value)) return String(value);
  return null;
}

function num(source: unknown, ...names: string[]): number | null {
  const value = field(source, ...names);
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string" && value.trim() && Number.isFinite(Number(value))) return Number(value);
  return null;
}

function bool(source: unknown, ...names: string[]): boolean | null {
  const value = field(source, ...names);
  if (typeof value === "boolean") return value;
  if (typeof value === "string") {
    const v = value.trim().toLowerCase();
    if (v === "true" || v === "yes" || v === "1") return true;
    if (v === "false" || v === "no" || v === "0") return false;
  }
  return null;
}

function joinName(parts: Array<string | null>): string | null {
  const joined = parts.filter(Boolean).join(" ").replace(/\s+/g, " ").trim();
  return joined || null;
}

function nameOf(source: unknown): string | null {
  if (typeof source === "string") return source.trim() || null;
  const direct = str(source, "fullName", "name");
  if (direct) return direct;
  const nested = field(source, "name");
  const target = isObj(nested) ? nested : source;
  return (
    str(target, "fullName") ??
    joinName([str(target, "firstName"), str(target, "middleName"), str(target, "lastName"), str(target, "suffix")])
  );
}

function dateMs(value: string | null): number {
  if (!value) return Number.NaN;
  const parsed = Date.parse(value);
  return Number.isFinite(parsed) ? parsed : Number.NaN;
}

function personRefs(list: unknown[]): EnrichmentPersonRef[] {
  const out: EnrichmentPersonRef[] = [];
  for (const entry of list) {
    const name = nameOf(entry);
    if (!name) continue;
    out.push({
      name,
      age: num(entry, "age"),
      relation: str(entry, "relativeType", "relationType", "relationship", "relativeLevel", "type"),
    });
  }
  return out;
}

function addressFull(entry: unknown): string | null {
  const full = str(entry, "fullAddress", "address", "formattedAddress");
  if (full) return full;
  const street = str(entry, "addressLine1", "street") ??
    joinName([
      str(entry, "houseNumber"),
      str(entry, "streetPreDirection"),
      str(entry, "streetName"),
      str(entry, "streetType"),
      str(entry, "streetPostDirection"),
      str(entry, "unit"),
    ]);
  const cityLine = str(entry, "addressLine2") ?? joinName([
    str(entry, "city") ? `${str(entry, "city")},` : null,
    str(entry, "state"),
    str(entry, "zip", "zipCode", "postalCode"),
  ]);
  return joinName([street ? `${street},` : null, cityLine])?.replace(/,$/, "") ?? null;
}

function normaliseAddresses(list: unknown[]): EnrichmentAddress[] {
  const addresses: EnrichmentAddress[] = [];
  for (const entry of list) {
    const full = addressFull(entry);
    if (!full) continue;
    addresses.push({
      full,
      city: str(entry, "city"),
      state: str(entry, "state"),
      zip: str(entry, "zip", "zipCode", "postalCode"),
      firstSeen: str(entry, "firstReportedDate", "firstSeen", "firstSeenDate"),
      lastSeen: str(entry, "lastReportedDate", "lastSeen", "lastSeenDate"),
      mostRecent: false,
    });
  }
  if (addresses.length) {
    // Latest "last seen" wins; with no dates, the provider's first entry (its own ordering).
    let best = 0;
    let bestMs = dateMs(addresses[0].lastSeen);
    addresses.forEach((address, index) => {
      const ms = dateMs(address.lastSeen);
      if (Number.isFinite(ms) && (!Number.isFinite(bestMs) || ms > bestMs)) {
        best = index;
        bestMs = ms;
      }
    });
    addresses[best].mostRecent = true;
  }
  return addresses;
}

function normalisePhones(list: unknown[]): EnrichmentPhone[] {
  const phones: EnrichmentPhone[] = [];
  for (const entry of list) {
    const number = typeof entry === "string" ? entry.trim() : str(entry, "phoneNumber", "number", "phone");
    if (!number) continue;
    phones.push({
      number,
      type: str(entry, "phoneType", "type", "lineType"),
      carrier: str(entry, "company", "carrier", "provider"),
      connected: bool(entry, "isConnected", "connected"),
      firstSeen: str(entry, "firstReportedDate", "firstSeen"),
      lastSeen: str(entry, "lastReportedDate", "lastSeen"),
    });
  }
  return phones;
}

function normaliseEmails(list: unknown[], searched: string): string[] {
  const seen = new Set<string>();
  for (const entry of list) {
    const email = (typeof entry === "string" ? entry : str(entry, "emailAddress", "email", "address"))?.trim().toLowerCase();
    if (!email || email === searched) continue;
    seen.add(email);
  }
  return [...seen];
}

function emptySummary(matchCount: number): EnrichmentSummary {
  return {
    personId: null,
    matchCount,
    fullName: null,
    otherNames: [],
    age: null,
    dateOfBirth: null,
    phones: [],
    addresses: [],
    otherEmails: [],
    relatives: [],
    associates: [],
  };
}

/** The persons array, whichever casing or wrapper the endpoint used. */
export function personsFrom(raw: unknown): unknown[] {
  const direct = arr(raw, "persons", "people");
  if (direct.length) return direct;
  const nested = field(raw, "data", "result", "results");
  return arr(nested, "persons", "people");
}

/** Builds the normalised summary from a Person Search response (top match only; the raw response keeps the rest). */
export function summariseEnformionResponse(raw: unknown, searchedEmail: string): EnrichmentSummary {
  const persons = personsFrom(raw);
  const pagination = field(raw, "pagination");
  const counts = field(raw, "counts");
  const total = num(pagination, "totalResults") ?? num(counts, "searchResults") ?? num(raw, "totalResults", "totalRecords");
  const matchCount = Math.max(persons.length, total ?? 0);
  const person = persons[0];
  if (!isObj(person)) return emptySummary(matchCount);

  const fullName = nameOf(person);
  const otherNames = new Set<string>();
  for (const aka of arr(person, "akas", "aliases", "names", "otherNames")) {
    const name = nameOf(aka);
    if (name && name !== fullName) otherNames.add(name);
  }

  return {
    personId: str(person, "tahoeId", "personId", "id"),
    matchCount,
    fullName,
    otherNames: [...otherNames],
    age: num(person, "age"),
    dateOfBirth: str(person, "dob", "dateOfBirth", "dobFirstSeen"),
    phones: normalisePhones(arr(person, "phoneNumbers", "phones")),
    addresses: normaliseAddresses(arr(person, "addresses", "addressList")),
    otherEmails: normaliseEmails(arr(person, "emailAddresses", "emails"), searchedEmail),
    relatives: personRefs(arr(person, "relativesSummary", "relatives")),
    associates: personRefs(arr(person, "associatesSummary", "associates")),
  };
}

// --- the call -----------------------------------------------------------------

export function buildPersonSearchRequest(email: string, credentials: EnformionCredentials) {
  return {
    url: `${credentials.apiBase}${ENFORMION_PERSON_SEARCH_PATH}`,
    init: {
      method: "POST",
      headers: {
        "content-type": "application/json",
        accept: "application/json",
        "galaxy-ap-name": credentials.apName,
        "galaxy-ap-password": credentials.apPassword,
        "galaxy-search-type": "Person",
      },
      body: JSON.stringify({ Email: email, Page: 1, ResultsPerPage: 5 }),
    } satisfies RequestInit,
  };
}

/**
 * One Person Search by email. Never throws; failures come back as
 * `{ status: "error", error: <stable code> }`. The code never contains the
 * email or any part of the response body.
 */
export async function searchEnformionPersonByEmail(
  email: string,
  credentials: EnformionCredentials,
): Promise<EnformionLookupResult> {
  const { url, init } = buildPersonSearchRequest(email, credentials);
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), ENFORMION_TIMEOUT_MS);
  try {
    const response = await fetch(url, { ...init, signal: controller.signal });
    let raw: unknown = null;
    try {
      raw = await response.json();
    } catch {
      raw = null;
    }
    if (!response.ok) {
      return { status: "error", error: `ENFORMION_HTTP_${response.status}`, raw };
    }
    if (raw === null || typeof raw !== "object") {
      return { status: "error", error: "ENFORMION_INVALID_JSON", raw: null };
    }
    if (field(raw, "isError") === true) {
      return { status: "error", error: "ENFORMION_API_ERROR", raw };
    }
    const summary = summariseEnformionResponse(raw, email);
    return { status: personsFrom(raw).length ? "found" : "not_found", summary, raw };
  } catch (error) {
    const aborted = controller.signal.aborted || (error instanceof Error && error.name === "AbortError");
    return { status: "error", error: aborted ? "ENFORMION_TIMEOUT" : "ENFORMION_NETWORK_ERROR", raw: null };
  } finally {
    clearTimeout(timer);
  }
}
