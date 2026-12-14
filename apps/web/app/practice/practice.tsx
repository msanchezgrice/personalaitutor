"use client";

import { useEffect, useRef, useState } from "react";
import { captureAnalyticsEvent } from "@/lib/analytics";
import { isRevision, practicePath, trackFor, validWork, type Work } from "@/lib/practice";
import styles from "./practice.module.css";

type Props = {
  role: string;
  task: number;
  choices: { id: string; title: string }[];
  suggestions: string[];
  signedIn: boolean;
  paid: boolean;
  saved: Work[];
  unavailable: boolean;
  mapPath: string | null;
  email: boolean;
  emailRef: string | null;
  resume: boolean;
  direct: boolean;
};
const pendingKey = "practice-signin-v1";
const lastKey = "practice-last-v1";
const matches = (w: Work, role: string, task: number) => w.role === role && w.task === task;
function day() {
  return new Date().toLocaleDateString("en-CA", { timeZone: "America/Chicago" });
}

export function Practice(p: Props) {
  const { role, task, signedIn } = p;
  const track = trackFor(role);
  const exercise = track.tasks[task - 1];
  const title = (id: string) => p.choices.find((r) => r.id === id)?.title || trackFor(id).label;
  const [saved, setSaved] = useState(p.saved);
  const current = saved.find((w) => matches(w, role, task));
  const [step, setStep] = useState<"check" | "revise" | "done">(current ? "done" : "check");
  const [attempt, setAttempt] = useState<number | null>(null);
  const [draft, setDraft] = useState(current?.text ?? "");
  const [message, setMessage] = useState("");
  const [tip, setTip] = useState("");
  const [busy, setBusy] = useState(false);
  const [last, setLast] = useState<{ role: string; task: number } | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const entered = useRef(false);
  const started = useRef(false);
  const revised = useRef(false);
  const engaged = useRef(false);
  const heading = useRef<HTMLHeadingElement>(null);
  const link = practicePath(role, task);
  const login = "?from=practice&redirect_url=" + encodeURIComponent(link + "&resume=1");
  const next = (task % 3) + 1;
  const work = { role, task, text: draft.trim() };
  function trackEvent(event: string, extra: Record<string, string | boolean | number> = {}) {
    captureAnalyticsEvent("practice_" + event, {
      title_id: role,
      task,
      signed_in: signedIn,
      from_email: p.email,
      ...(p.emailRef ? { practice_ref: p.emailRef } : {}),
      ...extra,
    });
  }
  function engage() {
    if (p.email && !engaged.current) {
      engaged.current = true;
      trackEvent("email_engaged");
    }
  }
  function advance(to: typeof step) {
    setStep(to);
    setMessage("");
    setConfirmDelete(false);
    requestAnimationFrame(() => {
      heading.current?.focus({ preventScroll: true });
      window.scrollTo(0, 0);
    });
  }
  useEffect(() => {
    if (entered.current) return;
    entered.current = true;
    trackEvent("viewed");
    if (p.email) trackEvent("email_landed");
    try {
      const prior = JSON.parse(localStorage.getItem(lastKey) ?? "null");
      if (prior && p.choices.some((x) => x.id === prior.role) && [1, 2, 3].includes(prior.task)) {
        if (prior.day !== day()) trackEvent("returned", { later_day: true });
        if (p.direct) setLast(prior);
      }
      if (signedIn && p.resume) {
        const stash = JSON.parse(sessionStorage.getItem(pendingKey) ?? "null");
        sessionStorage.removeItem(pendingKey);
        const item = validWork(stash);
        trackEvent("account_return", { has_brief: !!item });
        if (item && matches(item, role, task) && Date.now() - stash.time < 3600000) {
          setDraft(item.text);
          setStep("done");
          if (!current) void persist(item, false);
          else setMessage("You already have a saved brief. Choose Update to replace it.");
        } else if (!current) setMessage("Your draft stayed in the original tab. You can try the task again here.");
      }
    } catch {
      /* Storage may be disabled in private browsing. */
    }
  }, []);
  async function persist(item: Work, remove: boolean) {
    setBusy(true);
    setMessage("");
    try {
      const response = await fetch("/api/practice/work", {
        method: remove ? "DELETE" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(item),
      });
      if (!response.ok || !(await response.json()).ok) throw Error();
      const others = saved.filter((w) => !matches(w, item.role, item.task));
      setSaved(remove ? others : [item, ...others]);
      trackEvent(remove ? "deleted" : "saved");
      if (remove) {
        setDraft("");
        setTip("");
        setAttempt(null);
        started.current = false;
        advance("check");
      }
      setMessage(remove ? "Private copy deleted." : "Saved privately to your account.");
    } catch {
      trackEvent("error", { action: remove ? "delete" : "save" });
      setMessage(
        remove ? "Couldn’t delete this brief. Please retry." : "Couldn’t save yet. Copy your brief or try again.",
      );
    } finally {
      setBusy(false);
    }
  }
  function stash(e: React.MouseEvent<HTMLAnchorElement>) {
    trackEvent("save_clicked");
    engage();
    try {
      sessionStorage.setItem(pendingKey, JSON.stringify({ ...work, time: Date.now() }));
    } catch {
      e.preventDefault();
      setMessage("Browser storage is unavailable. Copy your brief first or allow storage.");
    }
  }
  function answer(index: number) {
    if (!started.current) {
      started.current = true;
      trackEvent("started");
    }
    engage();
    const correct = index === exercise.answer;
    trackEvent("answered", { correct, first_attempt: attempt === null });
    setAttempt(index);
    trackEvent("feedback", { correct, source: "answer_key" });
    if (correct) {
      setDraft(exercise.options[index]);
      advance("revise");
    }
  }
  function finish() {
    if (!isRevision(exercise, draft)) return;
    trackEvent(current ? "revised" : "completed", {
      custom_edit: draft.trim() !== exercise.options[exercise.answer] + " " + exercise.next,
    });
    try {
      localStorage.setItem(lastKey, JSON.stringify({ role, task: next, day: day() }));
    } catch {}
    advance("done");
  }
  async function tutor() {
    setBusy(true);
    setTip("");
    setMessage("");
    engage();
    try {
      const r = await fetch("/api/practice/feedback", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(work),
      });
      if (r.status === 429) {
        trackEvent("tutor", { state: "limited" });
        setMessage("Today’s free reviews are used up. Keep practicing or try again tomorrow.");
        return;
      }
      if (!r.ok) throw Error();
      const result = await r.json();
      setTip(result.tip);
      trackEvent("tutor", { state: "success" });
    } catch {
      trackEvent("error", { action: "tutor" });
      setMessage("The tutor couldn’t respond. Try again or finish with the answer key.");
    } finally {
      setBusy(false);
    }
  }
  const brief =
    title(role) +
    " · " +
    exercise.title +
    "\nFictional practice brief\n\n" +
    draft.trim() +
    "\n\nSource notes\n" +
    exercise.source;
  function download() {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([brief], { type: "text/plain;charset=utf-8" }));
    a.download = role + "-brief-" + task + ".txt";
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 30000);
    engage();
    trackEvent("downloaded");
  }
  const ready = isRevision(exercise, draft);
  const primary = "rm-btn rm-btn--primary";
  const secondary = "rm-btn rm-btn--secondary";
  return (
    <main className={styles.shell}>
      <div className={styles.top}>
        <a href={p.mapPath || "/map"}>{p.mapPath ? "← My Career Map" : "← Get a free Career Map"}</a>
        <span>Free practice · {task} of 3</span>
      </div>
      {last && (last.role !== role || last.task !== task) && (
        <a className={styles.return} href={practicePath(last.role, last.task)}>
          Continue as {title(last.role)} · Task {last.task} →
        </a>
      )}
      <div className={styles.layout}>
        <section>
          <label className={styles.role}>
            Practice as
            <select
              aria-label="Practice role"
              value={role}
              onChange={(e) => {
                const id = e.currentTarget.value;
                if (
                  step !== "check" &&
                  draft !== current?.text &&
                  !window.confirm("Switch roles and discard this unsaved draft?")
                )
                  return;
                trackEvent("role_changed", { new_role: id });
                engage();
                location.assign(practicePath(id));
              }}
            >
              {p.suggestions.length > 0 && (
                <optgroup label="From your map">
                  {p.suggestions.map((id) => (
                    <option key={id} value={id}>
                      {title(id)}
                    </option>
                  ))}
                </optgroup>
              )}
              <optgroup label="All roles">
                {p.choices
                  .filter((c) => !p.suggestions.includes(c.id))
                  .map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.title}
                    </option>
                  ))}
              </optgroup>
            </select>
          </label>
          <h1 tabIndex={-1} ref={heading}>
            {step === "done" ? "Your corrected brief" : step === "revise" ? "Add the next step" : exercise.title}
          </h1>
          {step === "check" ? (
            <>
              <p className={styles.sub}>Fictional case · About 90 seconds · No signup</p>
              <div className={styles.sheet}>
                <h2>Source notes</h2>
                <ul>
                  {exercise.source.split(" · ").map((line) => (
                    <li key={line}>{line}</li>
                  ))}
                </ul>
                <div className={styles.draft}>
                  <h2>AI draft</h2>
                  <p>{exercise.draft}</p>
                </div>
              </div>
              <h3>Which correction fits the facts?</h3>
              {exercise.options.map((text, i) => (
                <button
                  type="button"
                  key={text}
                  data-testid={"answer-" + i}
                  className={styles.option}
                  aria-pressed={attempt === i}
                  onClick={() => answer(i)}
                >
                  <b>{String.fromCharCode(65 + i)}</b>
                  <span>{text}</span>
                </button>
              ))}
              {attempt !== null && (
                <p className={styles.note} role="status">
                  Check the notes again. {exercise.lesson} Try another line.
                </p>
              )}
            </>
          ) : step === "revise" ? (
            <>
              <p className={styles.note} role="status">
                <strong>Good catch.</strong> {exercise.lesson}
              </p>
              <p className={styles.sub}>{exercise.source}</p>
              <div className="ph-no-capture" data-private="" data-ph-no-capture="">
                <label className={styles.edit}>
                  What should your colleague do next?
                  <textarea
                    maxLength={900}
                    value={draft}
                    spellCheck
                    disabled={busy}
                    onChange={(e) => {
                      setDraft(e.target.value);
                      setTip("");
                      if (!revised.current) {
                        revised.current = true;
                        trackEvent("revised", { method: "typed" });
                      }
                    }}
                  />
                </label>
                {!ready && (
                  <p className={styles.small}>Add a short action in your own words or use the suggestion below.</p>
                )}
                {!draft.includes(exercise.next) && (
                  <button
                    className={styles.suggestion}
                    disabled={busy}
                    onClick={() => {
                      setDraft((draft.trim() + " " + exercise.next).trim().slice(0, 900));
                      setTip("");
                      trackEvent("revised", { method: "suggestion" });
                    }}
                  >
                    ＋ Add this line
                    <br />
                    {exercise.next}
                  </button>
                )}
                {tip && (
                  <p className={styles.note}>
                    <strong>AI tutor</strong> · {tip}
                  </p>
                )}
              </div>
              <div className={styles.buttons}>
                <button data-testid="finish-brief" className={primary} disabled={!ready || busy} onClick={finish}>
                  Finish my brief →
                </button>
                <button className={secondary} disabled={!ready || busy} onClick={tutor}>
                  {busy ? "Reviewing…" : "Ask the AI tutor"}
                </button>
              </div>
              <p className={styles.small}>
                Use fictional details only. Asking the tutor sends this draft to AI for a writing tip. Up to 3 reviews
                per network each day. Check suggestions against the notes.
              </p>
            </>
          ) : (
            <>
              <div data-private="" data-ph-no-capture="" className={styles.sheet + " ph-no-capture"}>
                <h2>{exercise.title} · Fictional case</h2>
                <p className={styles.final}>{draft}</p>
              </div>
              <div className={styles.links}>
                <button
                  onClick={async () => {
                    try {
                      await navigator.clipboard.writeText(brief);
                      setMessage("Copied.");
                      trackEvent("copied");
                      engage();
                    } catch {
                      setMessage("Select the text above to copy it.");
                    }
                  }}
                >
                  Copy brief
                </button>
                <button onClick={download}>Download</button>
                <button disabled={busy} onClick={() => advance("revise")}>
                  Edit
                </button>
              </div>
              <div className={styles.buttons}>
                <a
                  className={primary}
                  href={task === 3 ? "/vignettes" : practicePath(role, next)}
                  onClick={() => {
                    engage();
                    trackEvent("next");
                  }}
                >
                  {task === 3 ? "Explore more cases" : "Next task"} →
                </a>
                {signedIn ? (
                  <button
                    className={secondary}
                    data-testid="save-private"
                    disabled={busy || current?.text === work.text || p.unavailable}
                    onClick={() => {
                      trackEvent("save_clicked");
                      void persist(work, false);
                    }}
                  >
                    {busy
                      ? "Saving…"
                      : current?.text === work.text
                        ? "Saved privately"
                        : current
                          ? "Update private brief"
                          : "Save privately"}
                  </button>
                ) : (
                  <a data-testid="save-private" className={secondary} href={"/sign-up" + login} onClick={stash}>
                    Save to a free account
                  </a>
                )}
              </div>
              {!signedIn && (
                <p className={styles.small}>
                  Copy or download before leaving. Sign up or{" "}
                  <a onClick={stash} href={"/sign-in" + login}>
                    log in
                  </a>{" "}
                  to keep a private copy across devices. No card.
                </p>
              )}
              {current && (
                <button
                  className={styles.delete}
                  disabled={busy}
                  onClick={() => {
                    if (confirmDelete) void persist(current, true);
                    else setConfirmDelete(true);
                  }}
                >
                  {confirmDelete ? "Confirm deletion" : "Delete saved copy"}
                </button>
              )}
              <div className={styles.offer}>
                {p.paid ? (
                  <a href="/dashboard">Continue your full course →</a>
                ) : (
                  <a href="/pricing" onClick={() => trackEvent("upgrade_clicked")}>
                    Want coaching, verified badges and a public portfolio? See the $99 program →
                  </a>
                )}
              </div>
            </>
          )}
          <p role="status" className={styles.status}>
            {message}
          </p>
        </section>
        <aside>
          <h2>{track.label}</h2>
          {track.tasks.map((t, i) => (
            <a
              key={i}
              aria-current={task === i + 1 ? "step" : undefined}
              href={practicePath(role, i + 1)}
              onClick={() => {
                engage();
                trackEvent("next", { destination: i + 1 });
              }}
            >
              <span>{saved.some((w) => matches(w, role, i + 1)) ? "✓" : "0" + (i + 1)}</span>
              {t.title}
            </a>
          ))}
          {p.unavailable && <p role="alert">Saved work is temporarily unavailable. Try reloading.</p>}
          {saved.length > 0 && (
            <>
              <h2>Private briefs</h2>
              {saved.map((w) => (
                <a key={w.role + w.task} href={practicePath(w.role, w.task)}>
                  {title(w.role)} · {w.task}
                </a>
              ))}
            </>
          )}
          <p className={styles.small}>The answer key checks your choice. The final wording is yours.</p>
        </aside>
      </div>
    </main>
  );
}
