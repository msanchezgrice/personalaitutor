"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

/** ADMIN ONLY. Adds or removes a contact-enrichment opt-out through the admin API. */
export function AdminEnrichmentOptoutForm() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [note, setNote] = useState("");
  const [message, setMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(method: "POST" | "DELETE") {
    setBusy(true);
    setMessage(null);
    try {
      const res = await fetch("/api/admin/enrichment/optout", {
        method,
        headers: { "content-type": "application/json" },
        body: JSON.stringify(method === "POST" ? { email, note: note || undefined } : { email }),
      });
      const json = (await res.json().catch(() => ({}))) as { ok?: boolean; deletedRecords?: number; removed?: boolean; error?: { message?: string } };
      if (!res.ok || !json.ok) {
        setMessage(json.error?.message ?? "Request failed");
      } else if (method === "POST") {
        setMessage(`Opted out. Deleted ${json.deletedRecords ?? 0} stored record(s).`);
        setEmail("");
        setNote("");
        router.refresh();
      } else {
        setMessage(json.removed ? "Opt-out removed." : "That email was not on the opt-out list.");
      }
    } catch {
      setMessage("Request failed");
    } finally {
      setBusy(false);
    }
  }

  return (
    <form
      className="grid items-end gap-3 sm:grid-cols-[minmax(220px,1fr),minmax(160px,1fr),auto,auto]"
      onSubmit={(event) => {
        event.preventDefault();
        void submit("POST");
      }}
    >
      <label className="block">
        <span className="mb-2 block text-xs font-semibold uppercase tracking-[0.18em] text-gray-500">Email</span>
        <input
          type="email"
          required
          value={email}
          onChange={(event) => setEmail(event.target.value)}
          className="w-full rounded-full border border-white/10 bg-black/40 px-4 py-3 text-sm text-white focus:border-emerald-500 focus:outline-none"
        />
      </label>
      <label className="block">
        <span className="mb-2 block text-xs font-semibold uppercase tracking-[0.18em] text-gray-500">Note (optional)</span>
        <input
          type="text"
          value={note}
          maxLength={500}
          onChange={(event) => setNote(event.target.value)}
          className="w-full rounded-full border border-white/10 bg-black/40 px-4 py-3 text-sm text-white focus:border-emerald-500 focus:outline-none"
        />
      </label>
      <button type="submit" disabled={busy || !email} className="btn btn-primary px-5 py-3 text-sm">
        Opt out + delete
      </button>
      <button type="button" disabled={busy || !email} onClick={() => void submit("DELETE")} className="btn btn-secondary px-5 py-3 text-sm">
        Undo opt-out
      </button>
      {message ? <p className="text-sm text-gray-300 sm:col-span-4" role="status">{message}</p> : null}
    </form>
  );
}
