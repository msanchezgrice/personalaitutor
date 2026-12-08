"use client";

import { useState } from "react";

/**
 * Client actions for the course pages: start (or reopen) a module, and switch
 * track. Both call the course API and then move the learner on.
 */

export function CourseStartButton({ moduleId, label, testId }: { moduleId: string; label: string; testId?: string }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function start() {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/course/start", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ moduleId }),
      });
      const data = (await res.json().catch(() => ({}))) as { ok?: boolean; next?: string; error?: { message?: string } };
      if (!res.ok || !data.ok) {
        setError(data.error?.message ?? "We couldn't start this module. Try again in a moment.");
        setBusy(false);
        return;
      }
      window.location.href = data.next ?? "/dashboard/projects";
    } catch {
      setError("We couldn't start this module. Check your connection and try again.");
      setBusy(false);
    }
  }

  return (
    <div>
      <button type="button" className="rm-btn rm-btn--primary" onClick={start} disabled={busy} data-testid={testId ?? "course-start"}>
        {busy ? "Opening your workbench..." : label}
      </button>
      {error ? (
        <p className="rm-small" role="alert" style={{ marginTop: 8, color: "var(--rm-danger)" }}>
          {error}
        </p>
      ) : null}
    </div>
  );
}

export function CourseTrackSwitch({
  current,
  options,
}: {
  current: string;
  options: Array<{ id: string; name: string }>;
}) {
  const [value, setValue] = useState(current);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function save(next: string) {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/course/track", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ careerPathId: next }),
      });
      if (!res.ok) {
        setError("We couldn't switch your track. Try again in a moment.");
        setBusy(false);
        return;
      }
      window.location.reload();
    } catch {
      setError("We couldn't switch your track. Check your connection and try again.");
      setBusy(false);
    }
  }

  return (
    <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 10 }}>
      <label htmlFor="course-track" className="rm-small" style={{ fontWeight: 600 }}>
        Track
      </label>
      <select
        id="course-track"
        value={value}
        disabled={busy}
        onChange={(event) => setValue(event.target.value)}
        data-testid="course-track-select"
        style={{ padding: "8px 10px", borderRadius: 10, border: "1px solid var(--rm-border)", background: "var(--rm-surface)", color: "inherit" }}
      >
        {options.map((option) => (
          <option key={option.id} value={option.id}>
            {option.name}
          </option>
        ))}
      </select>
      {value !== current ? (
        <button type="button" className="rm-btn rm-btn--secondary rm-btn--sm" disabled={busy} onClick={() => save(value)} data-testid="course-track-save">
          {busy ? "Switching..." : "Switch track"}
        </button>
      ) : null}
      {error ? (
        <p className="rm-small" role="alert" style={{ width: "100%", color: "var(--rm-danger)" }}>
          {error}
        </p>
      ) : null}
    </div>
  );
}

export function CourseTrackSuggestion({ trackId, trackName, titleName }: { trackId: string; trackName: string; titleName: string }) {
  const [busy, setBusy] = useState(false);
  async function apply() {
    setBusy(true);
    const res = await fetch("/api/course/track", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ careerPathId: trackId }),
    }).catch(() => null);
    if (res?.ok) window.location.reload();
    else setBusy(false);
  }
  return (
    <p className="rm-small" data-testid="course-track-suggestion">
      Your career map points to <strong>{titleName}</strong>, which fits the {trackName} track.{" "}
      <button type="button" className="rm-btn rm-btn--secondary rm-btn--sm" onClick={apply} disabled={busy} style={{ marginLeft: 6 }}>
        {busy ? "Switching..." : `Switch to ${trackName}`}
      </button>
    </p>
  );
}
