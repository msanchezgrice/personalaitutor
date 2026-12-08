import type { ReactNode } from "react";
import type { EnrichmentSummary } from "@/lib/enrichment/provider-enformion";

/**
 * ADMIN ONLY. Renders the normalised contact-enrichment summary. Never import
 * this from a non-admin page.
 */

function mostRecentAddress(summary: EnrichmentSummary | null) {
  if (!summary) return null;
  return summary.addresses.find((address) => address.mostRecent) ?? summary.addresses[0] ?? null;
}

export function enrichmentCityState(summary: EnrichmentSummary | null): string {
  const address = mostRecentAddress(summary);
  if (!address) return "—";
  const parts = [address.city, address.state].filter(Boolean);
  return parts.length ? parts.join(", ") : address.full;
}

function seen(first: string | null, last: string | null) {
  if (!first && !last) return null;
  return `${first ?? "?"} → ${last ?? "?"}`;
}

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="grid gap-1 sm:grid-cols-[160px,1fr]">
      <dt className="text-xs uppercase tracking-[0.18em] text-gray-500">{label}</dt>
      <dd className="text-sm text-gray-200">{children}</dd>
    </div>
  );
}

export function AdminEnrichmentSummary({ summary }: { summary: EnrichmentSummary | null }) {
  if (!summary) return <p className="text-sm text-gray-400">No details were returned.</p>;
  return (
    <dl className="space-y-3">
      <Row label="Name">{summary.fullName ?? "—"}</Row>
      <Row label="Other names">{summary.otherNames.length ? summary.otherNames.join("; ") : "—"}</Row>
      <Row label="Age / DOB">
        {[summary.age !== null ? `${summary.age}` : null, summary.dateOfBirth].filter(Boolean).join(" · ") || "—"}
      </Row>
      <Row label="Phones">
        {summary.phones.length ? (
          <ul className="space-y-1">
            {summary.phones.map((phone, index) => (
              <li key={`${phone.number}-${index}`}>
                {phone.number}
                {[phone.type, phone.carrier, phone.connected === null ? null : phone.connected ? "connected" : "not connected", seen(phone.firstSeen, phone.lastSeen)]
                  .filter(Boolean)
                  .map((part) => ` · ${part}`)
                  .join("")}
              </li>
            ))}
          </ul>
        ) : (
          "—"
        )}
      </Row>
      <Row label="Addresses">
        {summary.addresses.length ? (
          <ul className="space-y-1">
            {summary.addresses.map((address, index) => (
              <li key={`${address.full}-${index}`}>
                {address.full}
                {address.mostRecent ? <span className="ml-2 rounded-full bg-emerald-500/15 px-2 text-xs text-emerald-300">most recent</span> : null}
                {seen(address.firstSeen, address.lastSeen) ? <span className="text-gray-400"> · {seen(address.firstSeen, address.lastSeen)}</span> : null}
              </li>
            ))}
          </ul>
        ) : (
          "—"
        )}
      </Row>
      <Row label="Other emails">{summary.otherEmails.length ? summary.otherEmails.join(", ") : "—"}</Row>
      <Row label="Relatives">
        {summary.relatives.length
          ? summary.relatives.map((p) => [p.name, p.age !== null ? `(${p.age})` : null, p.relation ? `– ${p.relation}` : null].filter(Boolean).join(" ")).join("; ")
          : "—"}
      </Row>
      <Row label="Associates">
        {summary.associates.length
          ? summary.associates.map((p) => [p.name, p.age !== null ? `(${p.age})` : null].filter(Boolean).join(" ")).join("; ")
          : "—"}
      </Row>
      <Row label="Provider person id">{summary.personId ?? "—"}</Row>
      <Row label="Persons matched">{summary.matchCount}</Row>
    </dl>
  );
}
