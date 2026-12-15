"use client";
import { useEffect, useRef, useState, type ReactNode } from "react";
import {
  type CurriculumModuleContent as Lesson,
  type CareerMap,
  CAREER_MAP_INPUT_MIN_CHARS,
  isUnchangedStarterText,
} from "@aitutor/shared";
import { StudioPrint, type PrintKind } from "@/components/studio-print";
import { recordCareerMapCompleted } from "@/components/career-map/completion-tracking";
import { captureAnalyticsEvent, getOrCreateFunnelVisitorId } from "@/lib/analytics";
import { goals, experienceYears, levels, recs } from "@/lib/workspace-onboarding";
import { ASSESSMENT_QUIZ_QUESTIONS as quiz } from "@/lib/assessment-quiz";
import {
  applySuggestion,
  firstProject,
  hasDraft,
  workspaceSchema,
  projectSchema,
  learnerMatch,
  firstLesson,
  publicSnapshot,
  gates,
  type Workspace,
  type WorkProject,
  type Gate,
  type Match,
} from "@/lib/workspace";
import { Questions, Orientation, Dialog, sections, projectTabs, proofTabs } from "./guide";
import { PortfolioView } from "./portfolio";
type User = { name: string; paid: boolean; handle: string; id: string };
type Boot = {
  user: User | null;
  work: Workspace | null;
  revision: number;
  live: string | null;
  reminders: boolean;
  used: number;
  roles: Match[];
  preferences?: Pick<Workspace, "goal" | "focus" | "answers">;
  mapPath: string | null;
};
type Course = { modules: Lesson[]; title: string; domain: string };
const localKey = "mast:workspace:1";
const phases = ["Experience", "Goal", "AI skills", "Career map"];
const routes = [
  "home",
  "course",
  "starter",
  "lesson",
  "steps",
  "route",
  "projects",
  "draft",
  "tutor",
  "notes",
  "model",
  "lab",
  "activity",
  "news",
  "profile",
  ...Object.keys(proofTabs),
  "portfolio",
  "published",
  "dashboard",
];
const formatName = (key: string) =>
  (
    ({
      ...sections,
      ...proofTabs,
      starter: "First lesson",
      lesson: "Read",
      steps: "Try it",
      draft: "Write",
      notes: "Revision notes",
      lab: "Model Lab",
      profile: "Profile",
      portfolio: "Private preview",
      published: "Published site",
    }) as Record<string, string>
  )[key] || "Home";
const track = (name: string, props: Record<string, unknown> = {}) =>
  captureAnalyticsEvent("workspace_" + name, { funnel: "free_workspace", ...props });
function getGuest() {
  try {
    return workspaceSchema.parse(JSON.parse(localStorage.getItem(localKey) || "{}"));
  } catch {
    return workspaceSchema.parse({});
  }
}
async function api<T>(path: string, data?: object) {
  const r = await fetch(path, {
    cache: "no-store",
    ...(data
      ? { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(data) }
      : {}),
  });
  const value = await r.json().catch(() => null);
  if (!r.ok || !value)
    throw new Error(
      value?.limit
        ? "quota"
        : typeof value?.error === "string"
          ? value.error
          : value?.error?.message || "We couldn’t load this. Try again.",
    );
  return value as T;
}
const toggle = (list: string[], id: string) =>
  list.includes(id) ? list.filter((v) => v !== id) : [...list, id];
function Brand() {
  return (
    <a className="brand" href="/">
      <img src="/assets/branding/logo-mark.svg" width="32" height="32" alt="" />
      My AI Skill Tutor
    </a>
  );
}
function Art({ kind }: { kind: PrintKind }) {
  return (
    <div className="art">
      <StudioPrint kind={kind} />
    </div>
  );
}
function Action({
  control,
  children,
  onClick,
  soft,
  disabled,
  title,
}: {
  control?: string;
  children: ReactNode;
  onClick: () => void;
  soft?: boolean;
  disabled?: boolean;
  title?: string;
}) {
  return (
    <button
      title={title}
      data-control={control}
      disabled={disabled}
      className={"btn" + (soft ? " light" : "")}
      onClick={onClick}
    >
      {children}
    </button>
  );
}
const navIcon: Record<string, string> = {
  dashboard: "M3 10 12 3l9 7v10H3z M9 20v-7h6v7",
  course: "M2 5q5-2 10 1 5-3 10-1v15q-5-2-10 1-5-3-10-1z M12 6v15",
  route: "m2 5 6-2 8 3 6-2v15l-6 2-8-3-6 2z M8 3v15m8-12v15",
  projects: "M2 5h7l2 3h11v12H2z M2 11h20",
  tutor: "M21 15a3 3 0 0 1-3 3H9l-6 4V6a3 3 0 0 1 3-3h12a3 3 0 0 1 3 3z M7 9h10M7 13h6",
  proof: "M18 9a6 6 0 1 1-12 0 6 6 0 1 1 12 0M8 14l-2 8 6-3 6 3-2-8",
  model: "m12 3 9 5v9l-9 5-9-5V8z M3 8l9 5 9-5m-9 5v9",
  activity: "M2 12h5l3-8 4 16 3-8h5",
  news: "M5 20h14V3H5z M8 7h8M8 11h8M8 15h5",
};
function Icon({ id }: { id: string }) {
  return (
    <svg
      width="19"
      height="19"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
    >
      <path d={navIcon[id]} />
    </svg>
  );
}
export default function WorkspaceApp() {
  const [undo, setUndo] = useState<{ index: number; before: string; after: string } | null>(null);
  const [w, set] = useState<Workspace>(() => workspaceSchema.parse({})),
    [boot, B] = useState<Boot | null>(null);
  const [page, show] = useState("loading"),
    [matches, M] = useState<Match[]>([]),
    [choice, C] = useState(0),
    [course, K] = useState<Course | null>(null);
  const [job, J] = useState(""),
    [text, T] = useState(""),
    [years, Y] = useState(""),
    [q, Q] = useState(0),
    [busy, busySet] = useState(""),
    [err, E] = useState("");
  const [dialog, D] = useState(""),
    [menu, U] = useState(false),
    [lessonIndex, L] = useState(0),
    [message, H] = useState(""),
    [note, N] = useState(""),
    [sample, A] = useState(""),
    [optIn, O] = useState(false);
  const [gate, G] = useState<Gate>("tutor"),
    [saveState, S] = useState(""),
    [notice, F] = useState(""),
    [newTitle, Z] = useState("");
  const [assigned, assign] = useState(false),
    [retry, R] = useState(0);
  const syncing = useRef(false);
  const last = useRef(""),
    rev = useRef(0),
    pending = useRef(Promise.resolve()),
    seen = useRef(new Set<string>()),
    draftTimer = useRef(0);
  const current = w.items[w.active],
    member = boot?.user,
    paid = !!member?.paid,
    selected = matches[choice],
    roleId = current?.role || selected?.id || "operations-manager";
  const lesson = course?.modules[lessonIndex],
    guided = firstLesson(w.answers),
    starter = current?.starter,
    projectLesson = starter
      ? undefined
      : course?.modules.find((m) => m.id === current?.module) || course?.modules[guided];
  const go = (where: string) => {
    E("");
    U(false);
    D("");
    show(where);
    if (routes.includes(where) || where === "results") history.pushState(null, "", "#" + where);
    window.scrollTo(0, 0);
  };
  const update = (values: Partial<Workspace>, event?: string) =>
    set((old) => ({
      ...old,
      ...values,
      ...(event
        ? {
            activity: [{ label: event.slice(0, 240), when: new Date().toISOString() }, ...old.activity].slice(
              0,
              50,
            ),
          }
        : {}),
    }));
  function edit(changes: Partial<WorkProject>, label?: string) {
    update({ items: w.items.map((it, i) => (i === w.active ? { ...it, ...changes } : it)) }, label);
  }
  const authLink = (action = "save") =>
    "/sign-up?from=workspace&redirect_url=" +
    encodeURIComponent("/workspace?sync=1&next=" + page + "&action=" + action);
  function save(action: "save" | "publish" = "save") {
    const payload = JSON.stringify(w);
    const task = pending.current.then(async () => {
      if (last.current === payload && action === "save") return;
      const res = await api<{ revision: number; live: string | null }>("/api/workspace", {
        work: w,
        revision: rev.current,
        action,
      });
      rev.current = res.revision;
      last.current = payload;
      B((prev) => (prev ? { ...prev, live: res.live } : prev));
      S("Saved to account");
    });
    pending.current = task.catch(() => {});
    return task;
  }
  useEffect(() => {
    let enabled = true;
    async function init() {
      const b = await api<Boot>("/api/workspace");
      if (!enabled) return;
      const params = new URLSearchParams(location.search),
        sync = params.has("sync"),
        draft = getGuest(),
        entry = params.get("step"),
        email =
          params.get("utm_medium") === "email" ||
          params.get("utm_medium") === "lifecycle" ||
          params.get("utm_source") === "email";
      const imported = !!(
        sync &&
        b.user &&
        (draft.items.length || draft.samples.length || draft.done.length)
      );
      syncing.current = imported;
      const cloud = b.work ? workspaceSchema.parse(b.work) : null;
      if (email && !b.user && params.get("utm_source") === "workspace") {
        const back =
          "/workspace?next=draft&utm_medium=email&utm_source=workspace&utm_campaign=" +
          encodeURIComponent(params.get("utm_campaign") || "workspace_return");
        location.replace("/sign-in?redirect_url=" + encodeURIComponent(back));
        return;
      }
      const initial: Workspace = cloud || (!b.user || imported ? draft : workspaceSchema.parse({}));
      if (b.preferences && !imported && (entry === "results" || !initial.items.length)) {
        Object.assign(initial, b.preferences);
      }
      if (imported && cloud) {
        const added = draft.items.filter(
          (item) => !cloud.items.some((other) => other.body === item.body && other.title === item.title),
        );
        if (
          added.length + cloud.items.length > 40 ||
          new Set([...cloud.samples, ...draft.samples]).size > 20
        ) {
          F("Your account is full. Device work is still here when you sign out.");
          show("dashboard");
          set(cloud);
          rev.current = b.revision;
          last.current = JSON.stringify(cloud);
          B(b);
          M(b.roles);
          return;
        }
        initial.samples = [...new Set([...cloud.samples, ...draft.samples])];
        initial.done = [...new Set([...cloud.done, ...draft.done])];
        initial.checked = [...new Set([...cloud.checked, ...draft.checked])];
        if (added.length) {
          initial.items = [...added, ...cloud.items];
          initial.active = 0;
        }
      }
      if (!initial.name && b.user?.name) initial.name = b.user.name;
      if (!initial.items[initial.active]) initial.active = 0;
      rev.current = b.revision;
      last.current = cloud && !imported ? JSON.stringify(initial) : "";
      set(initial);
      B(b);
      M(b.roles);
      const request = location.hash.slice(1) || params.get("next") || "";
      let next = initial.items.length ? "dashboard" : b.roles.length ? "results" : "experience";
      if (params.get("from") === "home") {
        try {
          const saved = sessionStorage.getItem("mast_cm_draft");
          if (saved) {
            T(JSON.parse(saved).text || "");
            sessionStorage.removeItem("mast_cm_draft");
          }
        } catch {}
        next = "experience";
      } else if (entry === "goal" && b.roles.length) {
        next = "goal";
        assign(true);
      } else if (entry === "new") next = "experience";
      else if (entry === "results" && b.roles.length) next = "results";
      else if (
        routes.includes(request) &&
        (initial.items.length ||
          ["model", "lab", "profile", "news", "proof", "course", "projects"].includes(request))
      )
        next = request;
      else if (request === "results" && b.roles.length) next = request;
      if (sync && !b.user?.paid && params.get("action")?.startsWith("plans-")) {
        const feature = params.get("action")?.slice(6);
        if (feature && Object.hasOwn(gates, feature)) {
          G(feature as Gate);
          D("plans");
        }
      }
      if (imported) F("Your work is here. Review it before sharing.");
      if (sync || entry || params.get("from") === "home" || email)
        history.replaceState(null, "", "/workspace#" + next);
      if (email) {
        const campaign = params.get("utm_campaign") || "";
        track("email_return", {
          step: next,
          signed_in: !!b.user,
          resumed_project: !!initial.items[initial.active],
          email_campaign:
            /^(workspace_(return|day1|day2|welcome)|welcome|day_1_next_steps|day_2_follow_up|career_map_ready)$/.test(
              campaign,
            )
              ? campaign
              : "other",
        });
      }
      if (initial.items.length) track("returned", { step: next });
      if (b.roles.length) C(roleChoice(b.roles, initial));
      if (next === "experience") track("started");
      show(next);
    }
    init().catch(() => {
      if (enabled) {
        show("failed");
        track("error", { step: "load" });
      }
    });
    return () => {
      enabled = false;
    };
  }, [retry]);
  useEffect(() => {
    const back = () => {
      const dest = location.hash.slice(1);
      U(false);
      D("");
      show(
        routes.includes(dest) &&
          (current || ["model", "lab", "profile", "news", "proof", "course", "projects"].includes(dest))
          ? dest
          : dest === "results" && matches.length
            ? "results"
            : current
              ? "dashboard"
              : matches.length
                ? "results"
                : "experience",
      );
    };
    window.addEventListener("popstate", back);
    return () => window.removeEventListener("popstate", back);
  }, [current, matches]);
  useEffect(() => {
    if (!boot) return;
    if (!member) {
      try {
        localStorage.setItem(localKey, JSON.stringify(w));
        S("Saved in this browser");
      } catch {
        S("Browser storage unavailable. Copy your work before leaving.");
      }
      return;
    }
    if (
      (!w.items.length && !w.samples.length && !w.done.length && !rev.current) ||
      last.current === JSON.stringify(w)
    )
      return;
    S("Saving…");
    const timer = window.setTimeout(() => {
      save()
        .then(() => {
          if (
            syncing.current &&
            localStorage.getItem(localKey) &&
            getGuest().samples.every((s) => w.samples.includes(s)) &&
            getGuest().items.every((item) =>
              w.items.some((x) => item.title === x.title && x.body === item.body),
            )
          )
            localStorage.removeItem(localKey);
        })
        .catch((e) => {
          S("Not saved");
          E(e.message);
          track("error", { step: "sync" });
        });
    }, 550);
    return () => clearTimeout(timer);
    // Only changes to the learner's work should schedule a write.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [w, member?.id]);
  useEffect(() => {
    if (!boot) return;
    let active = true;
    K(null);
    api<Course>("/api/workspace?course=" + encodeURIComponent(roleId))
      .then((c) => {
        if (active) {
          K(c);
          L(
            Math.max(
              0,
              c.modules.findIndex((m) => m.id === current?.module),
            ),
          );
        }
      })
      .catch(() => {
        if (active) E("Couldn’t load the lessons. Reload to try again.");
      });
    return () => {
      active = false;
    };
  }, [roleId, boot?.user?.id, !!boot]);
  useEffect(() => {
    if (!boot) return;
    if (page === "draft" && starter && !seen.current.has("opened:" + current.module)) {
      seen.current.add("opened:" + current.module);
      track("starter_opened");
    }
    if (page === "tutor") document.getElementById("askBox")?.scrollIntoView({ block: "nearest" });
    if (page === "dashboard" && !seen.current.has("dashboard")) {
      seen.current.add("dashboard");
      track("opened", { project_count: w.items.length });
    }
  }, [page, !!boot, current?.module, current?.chat.length]);
  useEffect(() => {
    if (!boot || page === "loading") return;
    track("screen", { step: page, signed_in: !!member });
  }, [page, !!boot]);
  useEffect(() => {
    if (page === "quiz") track("question_viewed", { step: page, question: q + 1 });
  }, [page, q]);
  useEffect(() => {
    if (!notice) return;
    const id = setTimeout(() => F(""), 4000);
    return () => clearTimeout(id);
  }, [notice]);
  async function run(name: string, fn: () => Promise<void>) {
    if (busy) return;
    busySet(name);
    E("");
    try {
      await fn();
    } catch (error) {
      const msg = error instanceof Error ? error.message : "Please try again.";
      if (msg === "quota") {
        B((prev) => (prev ? { ...prev, used: 5 } : prev));
        limit("tutor");
      } else {
        E(msg);
        track("error", { step: name });
      }
    } finally {
      busySet("");
    }
  }
  function limit(key: Gate) {
    G(key);
    if (paid) {
      D("access");
      return;
    }
    track("gate_viewed", { feature: key });
    D("gate");
  }
  function close() {
    if (dialog === "gate" || dialog === "plans") track("gate_dismissed", { feature: gate, step: dialog });
    D("");
    E("");
  }
  function roleChoice(roles: Match[], preferences = w) {
    const same = preferences.goal === goals[1],
      terms = preferences.focus
        .toLowerCase()
        .split(/\W+/)
        .filter((s) => s.length > 3);
    const scores = roles.map(
      (r) =>
        (same && r.same ? 5 : 0) +
        terms.filter((s) => (r.title + " " + r.why).toLowerCase().includes(s)).length,
    );
    return Math.max(0, scores.indexOf(Math.max(...scores)));
  }
  async function mapNow(skipped = false) {
    const answers = skipped ? [] : w.answers;
    const quiz = {
      goal: w.goal || goals[0],
      focus: w.focus,
      answers: skipped ? w.answers.slice(0, q) : w.answers,
      skipped,
    };
    update({ answers });
    if (assigned && matches.length) {
      await run("matching", async () => {
        await api("/api/workspace/quiz", { quiz, mapPath: boot?.mapPath });
        C(roleChoice(matches));
        go("results");
      });
      return;
    }
    const input = [job.trim(), years, text.trim()].filter(Boolean).join("\n");
    if (input.length < CAREER_MAP_INPUT_MIN_CHARS || !text.trim()) {
      go("experience");
      E("Add a few details about your work.");
      return;
    }
    const started = Date.now();
    await run("matching", async () => {
      const source = text.split("\n").filter((s) => s.trim()).length >= 5 ? "paste" : "describe";
      captureAnalyticsEvent("career_map_started", { source, chars: input.length });
      const result = await api<{ view: { map: CareerMap }; mapPath: string; roles?: Match[] }>(
        "/api/career-map",
        {
          text: input,
          onboarding: { role: job, years, quiz },
          source,
          visitorId: getOrCreateFunnelVisitorId(),
        },
      ).catch((e) => {
        captureAnalyticsEvent("career_map_failed", {
          source,
          seconds: Math.round((Date.now() - started) / 1000),
        });
        throw e;
      });
      const map = result.view.map;
      recordCareerMapCompleted({
        text: input,
        source,
        chars: input.length,
        titleId: map.primary.titleId,
        fit: map.primary.fit,
        seconds: Math.round((Date.now() - started) / 1000),
      });
      const roles = result.roles || learnerMatch(map, { background: input, years });
      B((prev) => (prev ? { ...prev, mapPath: result.mapPath, roles } : prev));
      M(roles);
      C(roleChoice(roles));
      assign(true);
      track("matched", { count: roles.length, recommended_rank: roleChoice(roles) + 1 });
      go("results");
    });
  }
  async function enter(match: Match) {
    await run("project", async () => {
      const item = firstProject(match, w);
      const already = w.items.findIndex((p) => p.module === item.module && p.role === match.id);
      if (already >= 0) {
        update({ active: already });
      } else {
        if (w.items.length >= 40) throw Error("You’ve reached the 40 project limit.");
        update({ items: [...w.items, item], active: w.items.length }, "Started " + item.title);
      }
      // The short lesson is part of the project. The rest of the course loads independently.
      track("role_selected", {
        role_id: match.id,
        rank: choice + 1,
        recommended_rank: roleChoice(matches) + 1,
        lesson_index: guided,
      });
      go("dashboard");
    });
  }
  const basic = (body: ReactNode) => (
    <div
      className="ws ph-block ph-mask ph-no-capture"
      data-ws-screen={page}
      data-private=""
      data-clarity-mask="true"
    >
      <main className="walk">
        <header className="walkheader">
          <div className="spread">
            <Brand />
            {member ? (
              <a href="/workspace">My workspace</a>
            ) : (
              <a href="/sign-in?redirect_url=%2Fworkspace">Sign in</a>
            )}
          </div>
        </header>
        {body}
      </main>
    </div>
  );
  if (page === "failed")
    return basic(
      <div className="journey short stack">
        <h1>Let’s reconnect.</h1>
        <p>Your work hasn’t been changed.</p>
        <Action onClick={() => R(retry + 1)}>Try again</Action>
      </div>,
    );
  if (!boot || page === "loading")
    return basic(
      <div className="journey short">
        <p role="status">Opening your workspace…</p>
      </div>,
    );
  const error = err ? (
    <div className="wsError" role="alert">
      {err}
    </div>
  ) : null;
  const onboarding = ["experience", "goal", "quiz", "summary", "results"].includes(page);
  function question(topic: string) {
    return <Questions topic={topic} onRead={(i) => track("help_opened", { step: topic, question: i + 1 })} />;
  }
  const jump = (where: string, label: string, cl = "link") => (
    <button data-control={"go_" + where} className={cl} onClick={() => go(where)}>
      {label}
    </button>
  );
  const artwork = (name: PrintKind) => <Art kind={name} />;
  function mapCard() {
    if (!selected)
      return (
        <div className="panel stack">
          <h2>Which role would you like to explore?</h2>
          {jump("experience", "Make my career map", "btn")}
        </div>
      );
    const projects = matches.map((r) => firstProject(r, w));
    const project = projects[choice];
    const plan = project.starter!;
    const existing = w.items.some((p) => p.module === project.module);
    return (
      <div className="stack wide">
        <div className="resultTitle stack tight">
          <span className="label">
            {choice === 0
              ? "Your top match"
              : choice === roleChoice(matches)
                ? "Suggested for your goal"
                : "Another direction"}{" "}
            · {w.goal || "Career map"}
          </span>
          <h1>{selected.title}</h1>
        </div>
        <div className="resultGrid">
          <section className="flowcard stack detailcard">
            <div className="starter">
              <span className="label">First project · 5 min</span>
              <h2>{project.title}</h2>
              <p>{plan.question}</p>
              <div className="lessonrow">
                <Icon id="course" />
                <span>
                  {plan.badge} · <b>{plan.lesson}</b>
                </span>
              </div>
            </div>
            <div className="spread">
              <Action control="start_project" disabled={!!busy} onClick={() => void enter(selected)}>
                {busy ? "Opening…" : existing ? "Open this project" : "Open my free workspace"}
              </Action>
              <small>{existing ? "Your edits are saved" : "Includes a draft · No sign-up needed"}</small>
            </div>
            <div className="rule" />
            <div className="stack tight">
              <span className="label">Why this role fits</span>
              <p>{selected.why}</p>
              {selected.quote && <p className="quote">“{selected.quote}”</p>}
            </div>
            {selected.gap && (
              <div className="stack tight">
                <span className="label">What to show next</span>
                <p>{selected.gap}</p>
              </div>
            )}
          </section>
          <div className="stack others">
            <h3>Compare {matches.length} roles</h3>
            <div className="rankgroup">
              {matches.map((r, i) => (
                <button
                  data-control="compare_role"
                  className={"match " + (i === choice ? "chosen" : "")}
                  key={r.id + i}
                  aria-pressed={choice === i}
                  onClick={() => {
                    C(i);
                    track("role_compared", { rank: i + 1 });
                    window.scrollTo(0, 0);
                  }}
                >
                  <span className="rank">0{i + 1}</span>
                  <span>
                    <b>{r.title}</b>
                    <small>{projects[i].title}</small>
                  </span>
                </button>
              ))}
            </div>
            {boot?.mapPath && (
              <a className="link" href={boot.mapPath}>
                Full map, sharing & deletion →
              </a>
            )}
            <button
              className="link"
              onClick={() => {
                assign(false);
                go("experience");
              }}
            >
              Map different experience
            </button>
            {question("route")}
          </div>
        </div>
      </div>
    );
  }

  if (onboarding) {
    const phase =
      page === "experience" ? 0 : page === "goal" ? 1 : page === "results" || busy === "matching" ? 3 : 2;
    const describe = [job.trim(), years, text.trim()].filter(Boolean).join("\n");
    const invalid = !text.trim() || describe.length < CAREER_MAP_INPUT_MIN_CHARS || describe.length > 20000;
    return basic(
      <div className={"journey " + (phase === 1 || phase === 2 ? "short" : "")}>
        <div className="milestones">
          {phases.map((label, i) => (
            <div key={label} className={"milestone " + (i === phase ? "current" : i < phase ? "past" : "")}>
              <div />
              <span>{label}</span>
            </div>
          ))}
        </div>
        {error}
        {busy === "matching" ? (
          <div className="flowcard stack center wide loading" role="status">
            {artwork("route")}
            <h1>Building your career map</h1>
            <p>
              Matching your work to job titles and choosing a first project. This usually takes 10 to 30
              seconds.
            </p>
            <progress aria-label="Matching roles" />
          </div>
        ) : page === "experience" ? (
          <section className="flowcard firstcard">
            <div className="stack">
              <div className="stack tight">
                <span className="label">Free career map</span>
                <h1>What work have you done?</h1>
                <p>
                  Tell us about one task you’ve handled. We’ll look for four roles that use those skills and
                  suggest a project you can try.
                </p>
              </div>
              <div className="qfields">
                <label className="field">
                  Most recent role
                  <input
                    data-control="job_role"
                    placeholder="e.g. Store manager"
                    maxLength={95}
                    value={job}
                    onChange={(e) => J(e.target.value)}
                  />
                </label>
                <label className="field">
                  Experience
                  <select data-control="years" value={years} onChange={(e) => Y(e.target.value)}>
                    <option value="">Optional</option>
                    {experienceYears.map((v) => (
                      <option key={v}>{v}</option>
                    ))}
                  </select>
                </label>
              </div>
              <label className="field">
                What did you do in that role?
                <textarea
                  maxLength={20000}
                  rows={4}
                  data-control="experience"
                  value={text}
                  onChange={(e) => T(e.target.value)}
                  placeholder="I planned weekly shifts for the store, checked deliveries against orders and coached new cashiers."
                />
              </label>
              <small>
                Use 40 characters or more. Leave out contact details and confidential data. Your map has a
                private link. Anyone you share it with can read it.
              </small>
              <div className="spread">
                <a href="/map?upload=1" className="link">
                  Upload a résumé instead
                </a>
                <Action
                  control="submit_experience"
                  onClick={() => {
                    if (isUnchangedStarterText(text.trim()))
                      return E("Replace the example with a task you handled.");
                    if (invalid) return E("Describe your work in 40 to 20,000 characters.");
                    assign(false);
                    track("experience_submitted", {
                      role_provided: !!job.trim(),
                      years_provided: !!years,
                      chars: text.trim().length,
                    });
                    go("goal");
                  }}
                >
                  Continue
                </Action>
              </div>
              {current && jump("dashboard", "Back to my workspace")}
            </div>
            <div className="paperpanel">
              {artwork("route")}
              <div className="papertext">
                <div className="label">What you’ll get</div>
                <h2>
                  A role to explore.
                  <br />A project to try.
                </h2>
                <p>Read the lesson, write a draft, then get feedback. No account needed to begin.</p>
              </div>
            </div>
          </section>
        ) : page === "goal" ? (
          <section className="flowcard stack wide">
            <div className="stack tight">
              <span className="label">Your direction</span>
              <h1>What’s your next move?</h1>
              <p>Your goal and focus help us suggest a project. They stay private with your map.</p>
            </div>
            <div className="stack choices">
              {goals.map((label, i) => (
                <button
                  key={label}
                  data-control="select_goal"
                  className={"pick " + ((w.goal || goals[0]) === label ? "chosen" : "")}
                  aria-pressed={(w.goal || goals[0]) === label}
                  onClick={() => update({ goal: label })}
                >
                  <Icon id={["route", "activity", "projects"][i]} />
                  <span>
                    <b>{label}</b>
                    <small>
                      {
                        [
                          "See where my experience could take me.",
                          "Improve the work I do today.",
                          "Create an example I can show in an interview.",
                        ][i]
                      }
                    </small>
                  </span>
                  {(w.goal || goals[0]) === label && <span className="radio">✓</span>}
                </button>
              ))}
            </div>
            <label className="field">
              Which skill would you like to build on? (optional)
              <input
                maxLength={120}
                data-control="focus"
                value={w.focus}
                onChange={(e) => update({ focus: e.target.value })}
                placeholder="e.g. Reporting, customer emails, project planning"
              />
            </label>
            <div className="spread">
              {jump(assigned ? "results" : "experience", "← Back")}
              <Action
                control="submit_goal"
                onClick={() => {
                  update({ goal: w.goal || goals[0] });
                  track("goal", {
                    option: goals.findIndex((g) => g === (w.goal || goals[0])),
                    focus_provided: !!w.focus,
                  });
                  Q(0);
                  go("quiz");
                }}
              >
                Continue
              </Action>
            </div>
          </section>
        ) : page === "quiz" ? (
          <section className="flowcard stack wide">
            <div className="spread">
              <span className="label">Question {q + 1} of 5</span>
              <button
                data-control="skip_quiz"
                className="previous"
                onClick={() => {
                  track("skipped", { question: q + 1 });
                  void mapNow(true);
                }}
              >
                Skip to my map
              </button>
            </div>
            <div className="stack tight">
              <h1 className="question">{quiz[q].question}</h1>
              <p>
                We use your answers to pick a first lesson. We save them privately with your map when you
                submit it.{" "}
                <a href="/privacy#career-map" className="link" target="_blank" rel="noreferrer">
                  Privacy
                </a>
              </p>
            </div>
            <div className="stack choices">
              {levels[q].map((value, i) => (
                <button
                  key={q + "-" + i}
                  data-control="quiz_option"
                  className={"pick rate " + (w.answers[q] === i + 1 ? "chosen" : "")}
                  onClick={() => {
                    const answers = w.answers.slice();
                    answers[q] = i + 1;
                    update({ answers });
                    track("answered", { question: q + 1, level: i + 1 });
                    if (q < 4) {
                      Q(q + 1);
                      window.scrollTo(0, 0);
                    } else {
                      track("lesson_recommended", { index: firstLesson(answers) });
                      go("summary");
                    }
                  }}
                >
                  <span className="keycap">{i + 1}</span>
                  <b>{value}</b>
                  <span style={{ marginLeft: "auto" }}>→</span>
                </button>
              ))}
            </div>
            <div className="spread">
              <button className="previous" onClick={() => (q ? Q(q - 1) : go("goal"))}>
                ← Back
              </button>
              <div className="dots">
                {levels.map((_, i) => (
                  <span key={i} className={i <= q ? "fill" : ""} />
                ))}
              </div>
            </div>
          </section>
        ) : page === "summary" ? (
          <section className="flowcard stack wide">
            <span className="label">Your AI skills</span>
            <h1>Here’s where to start.</h1>
            <div className="rec">
              <div className="stack tight">
                <span className="label">First project · 5 min</span>
                <h2>{guided === 4 ? "Put an AI draft to the test" : recs[guided][0]}</h2>
                <p>
                  {guided === 4
                    ? "You’ll get a draft based on your experience. Make one decision, then ask your tutor to challenge it."
                    : recs[guided][1]}
                </p>
              </div>
              {artwork("course")}
            </div>
            <div>
              {w.answers.map((a, i) => (
                <button
                  key={i}
                  className="answer"
                  style={{ width: "100%" }}
                  onClick={() => {
                    Q(i);
                    go("quiz");
                  }}
                >
                  <span>
                    {
                      [
                        "Using AI at work",
                        "Getting a useful draft",
                        "Automating a task",
                        "Checking the result",
                        "Building a portfolio",
                      ][i]
                    }
                  </span>
                  <b>{levels[i]?.[a - 1]} ›</b>
                </button>
              ))}
            </div>
            <div className="spread">
              {jump("goal", "Edit my goal")}
              <Action control="submit_map" onClick={() => void mapNow()}>
                Show my career map
              </Action>
            </div>
          </section>
        ) : (
          mapCard()
        )}
      </div>,
    );
  }
  function addProject(title: string, task: string, module?: Lesson) {
    if (w.items.length >= 40) return E("Your workspace has 40 projects. Edit an existing one to continue.");
    const item = projectSchema.parse({
      title: title.trim(),
      role: roleId,
      module: module?.id || projectLesson?.id || "",
      task,
    });
    update({ items: [...w.items, item], active: w.items.length }, "Created " + item.title);
    Z("");
    track("created");
    go("draft");
  }
  function ask(message: string) {
    if (!current || !message.trim()) return;
    const index = w.active;
    if (!paid && boot!.used >= 5) return limit("tutor");
    void run("tutor", async () => {
      track("tutor_asked");
      const result = await api<{ answer: string; used: number }>("/api/workspace/tutor", {
        role: course?.title || current.role,
        task: starter
          ? [current.task, starter.badge, starter.skill, starter.focus && "Learning goal — " + starter.focus]
              .filter(Boolean)
              .join("\n")
              .slice(0, 1800)
          : current.task,
        body: current.body,
        question: message,
        recent: current.chat.slice(-3),
      });
      set((prev) => ({
        ...prev,
        items: prev.items.map((item, i) =>
          i === index ? { ...item, chat: [...item.chat, { q: message, a: result.answer }].slice(-30) } : item,
        ),
        activity: [
          { label: ("Got feedback on " + current.title).slice(0, 240), when: new Date().toISOString() },
          ...prev.activity,
        ].slice(0, 50),
      }));
      B((old) => (old ? { ...old, used: result.used } : old));
      H("");
      track("tutor_reply", { count: result.used });
    });
  }
  function openStarter() {
    track("lesson_opened", { step: "starter" });
    go("starter");
  }
  function openDraft() {
    go("draft");
  }
  function openLesson(i: number) {
    L(i);
    track("lesson_opened", { index: i });
    go("lesson");
  }
  function details(title: string, purpose: string, button?: ReactNode) {
    return (
      <div className="spread head">
        <div className="stack tight">
          <h1>{title}</h1>
          <p className="copy">{purpose}</p>
        </div>
        {button}
      </div>
    );
  }
  const tabs = (list: Record<string, string>, label: string) => (
    <nav className="tabs" aria-label={label}>
      {Object.entries(list).map(([path, label]) => (
        <button
          key={path}
          aria-current={page === path ? "page" : undefined}
          data-control={"tab_" + path}
          className={"tab " + (page === path ? "on" : "")}
          onClick={() => go(path)}
        >
          {label}
        </button>
      ))}
    </nav>
  );
  const group =
    page in projectTabs
      ? "project"
      : page === "starter" || page === "lesson" || page === "steps"
        ? "module"
        : page in proofTabs || page === "published" || page === "portfolio"
          ? "proof"
          : page === "model" || page === "lab"
            ? "model"
            : page;
  const topic =
    group === "project" ? (page === "tutor" ? "tutor" : "draft") : group === "module" ? "course" : group;
  const active =
    group === "project" ? (page === "tutor" ? "tutor" : "projects") : group === "module" ? "course" : group;
  const launchHelp = (name: string) => {
    D("help:" + name);
    track("help_opened", { step: name });
  };
  const pageTitle = current?.title || "Your first project";
  const ctx = matches.find((r) => r.id === current?.role);
  const saveLink = member ? (
    <button
      className="link"
      onClick={() => {
        O(boot.reminders);
        D("email");
      }}
    >
      Email me a return link
    </button>
  ) : (
    <a className="link" href={authLink()}>
      Save across devices →
    </a>
  );
  const snapshot = publicSnapshot(w);
  const liveURL = boot.live ? "/portfolio/" + encodeURIComponent(boot.live) : "";
  function captureDraft(value: string) {
    edit({ body: value });
    clearTimeout(draftTimer.current);
    if (value.trim().length < 12 || !hasDraft({ ...current, body: value })) return;
    if (starter && !seen.current.has(current.module)) {
      seen.current.add(current.module);
      if (!w.done.includes(current.module)) {
        track("starter_edited");
        track("lesson_completed", { step: "starter" });
        update({ done: [...w.done, current.module] }, "Practiced " + starter.lesson);
      }
    }
    draftTimer.current = window.setTimeout(() => {
      if (member)
        void pending.current.then(() => {
          if (last.current && workspaceSchema.parse(JSON.parse(last.current)).items[w.active]?.body === value)
            track("draft_saved", { characters: value.trim().length, storage: "account" });
        });
      else if (getGuest().items[w.active]?.body === value)
        track("draft_saved", { characters: value.trim().length, storage: "browser" });
    }, 850);
  }
  function Dashboard() {
    const started = !!current && (hasDraft(current) || !!current.chat.length);
    const total = course ? course.modules.length + Number(!!starter) : 0;
    const done =
      (course?.modules.filter((m) => w.done.includes(m.id)).length || 0) +
      Number(!!starter && w.done.includes(current.module));
    return (
      <>
        {details(
          "Welcome" + (started ? " back" : "") + (member?.name ? ", " + member.name : "") + ".",
          current
            ? started
              ? "Continue your draft, or open Projects to switch tasks."
              : starter
                ? "Read a short example, make one change and get feedback from your tutor."
                : "Start with the project below. The lesson shows you how, and the tutor can review your draft."
            : "Start with your experience to find a role and a project.",
        )}
        <section className="hero">
          <div className="stack">
            <span className="label">
              {current ? (started ? "Continue your project" : "Your first project") : "Career map"}
              {starter && " · 5 min · " + starter.badge}
            </span>
            <h2>{current?.title || "Find a project for your role"}</h2>
            <p className="big">
              {starter?.question ||
                current?.task ||
                "Map your work to four roles and choose a first project."}
            </p>
            <div className="toolbar">
              {starter && !started ? (
                <>
                  <button className="btn light" data-control="open_lesson" onClick={openStarter}>
                    Start project
                  </button>
                  <button className="link" data-control="go_draft" onClick={openDraft}>
                    Go straight to my draft →
                  </button>
                </>
              ) : (
                jump(
                  current ? "draft" : "experience",
                  current ? (started ? "Continue project" : "Start project") : "Map my experience",
                  "btn light",
                )
              )}
              {starter && started && (
                <button className="link" data-control="open_lesson" onClick={openStarter}>
                  Revisit lesson →
                </button>
              )}
              {projectLesson && (
                <button
                  className="link"
                  data-control="open_lesson"
                  onClick={() => openLesson(course!.modules.indexOf(projectLesson))}
                >
                  Lesson · {projectLesson.title} ↗
                </button>
              )}
            </div>
          </div>
          {artwork("course")}
        </section>
        {!w.dismissed && (
          <Orientation
            dismiss={() => {
              update({ dismissed: true });
              track("help_dismissed");
              F("Reopen the guide anytime from Help.");
            }}
            open={launchHelp}
          />
        )}
        <div className="split">
          <section className="panel stack">
            <h3>Three steps to a finished project</h3>
            <div>
              {[
                [
                  current && hasDraft(current),
                  starter ? "Make the example yours" : "Write a first draft",
                  starter?.coach || "Start with your audience and one fact you can check.",
                  "draft",
                ],
                [
                  current?.chat.length,
                  "Ask for feedback",
                  "Get a suggestion on this draft and decide what to keep.",
                  "tutor",
                ],
                [
                  current?.included,
                  "Build your portfolio",
                  "Choose the work you want to share and preview it privately.",
                  "site",
                ],
              ].map(([done, t, d, h], i) => (
                <button
                  className="row"
                  key={i}
                  data-control="project_step"
                  onClick={() => go(current ? String(h) : "experience")}
                >
                  <span className="num">{done ? "✓" : i + 1}</span>
                  <span>
                    <b>{t}</b>
                    <small>{d}</small>
                  </span>
                  ›
                </button>
              ))}
            </div>
          </section>
          <section className="panel stack">
            <span className="label">Your path</span>
            <h2>{ctx?.title || course?.title || "My course"}</h2>
            <p>{starter?.focus || starter?.lesson || w.focus || ctx?.gap || course?.domain}</p>
            <div className="spread">
              <b>Lessons complete</b>
              <small>
                {done} of {total || "…"}
              </small>
            </div>
            <div className="progress">
              <i style={{ width: (done * 100) / (total || 1) + "%" }} />
            </div>
            <div className="spread">
              {jump("course", "Open course →")}
              {jump("route", "Change role")}
            </div>
          </section>
        </div>
        <section className="panel stack">
          <h3>How does this work?</h3>
          {question("dashboard")}
        </section>
      </>
    );
  }
  const loading = <p role="status">Loading lessons…</p>;
  function content(): ReactNode {
    if (page === "route") return mapCard();
    if (page === "starter" && starter) {
      const [, proposal, check] = starter.original.split("\n\n");
      return (
        <>
          <div className="spread">
            {jump("course", "← All lessons")}
            <span className="label">5 min · {starter.badge}</span>
          </div>
          <div className="stack tight">
            <h1>{starter.lesson}</h1>
            <p className="copy">
              {current.title} · {ctx?.title || course?.title}
            </p>
          </div>
          <div className="split start firstLesson">
            <article className="panel stack">
              <span className="label">Worked example · Fictional scenario</span>
              <h2>{starter.question}</h2>
              <div className="exampleNote stack">
                <div className="stack tight">
                  <b>A possible choice</b>
                  <p>{proposal}</p>
                </div>
                <div className="stack tight">
                  <b>How to check it</b>
                  <p>{check}</p>
                </div>
              </div>
              <small>This example is already in your draft. You can change any part of it.</small>
            </article>
            <section className="panel stack">
              <span className="label">Your turn</span>
              <h3>{starter.scope === "leadership" ? "Set a decision rule" : "Add one sentence"}</h3>
              <p>{starter.coach}</p>
              <button className="btn" data-control="open_starter_draft" onClick={openDraft}>
                Open my draft
              </button>
              <div className="rule" />
              <b>Then ask your tutor</b>
              <p>{starter.skill}</p>
              {starter.focus && <small>Your focus · {starter.focus}</small>}
            </section>
          </div>
        </>
      );
    }
    if (page === "course")
      return (
        <>
          {details(
            "Your course",
            "Learn a skill in each module, then use it on a project. Your progress is saved as you go.",
          )}
          {starter && (
            <section className="panel stack">
              <span className="label">Your first project · {starter.badge}</span>
              <button className="row" data-control="open_lesson" onClick={openStarter}>
                <span className="num">{w.done.includes(current.module) ? "✓" : "1"}</span>
                <span>
                  <b>{starter.lesson}</b>
                  <small>5 min · {starter.question}</small>
                </span>
                ›
              </button>
            </section>
          )}
          {course
            ? [
                [0, 4, "Foundations"],
                [4, course.modules.length - 3, "Skills for your role"],
                [course.modules.length - 3, course.modules.length, "Build and test"],
              ].map(([start, end, name], i) => (
                <section className="panel stack" key={i}>
                  <div className="label">Level {i + 1}</div>
                  <h2>{name}</h2>
                  <div>
                    {course.modules.slice(+start, +end).map((m, j) => (
                      <button
                        key={m.id}
                        className="row"
                        data-control="open_lesson"
                        onClick={() => openLesson(+start + j)}
                      >
                        <span className="num">{w.done.includes(m.id) ? "✓" : j + 1}</span>
                        <span>
                          <b>{m.title}</b>
                          <small>
                            {m.minutes} min · {m.summary}
                          </small>
                        </span>
                        ›
                      </button>
                    ))}
                  </div>
                </section>
              ))
            : loading}
          <section className="panel stack">
            <span className="label">Level 4</span>
            <h2>Show your work</h2>
            {jump("proof", "Explore Proof Studio →")}
            {jump("model", "How model training works →")}
          </section>
        </>
      );
    if (group === "module")
      return !lesson || !course ? (
        loading
      ) : (
        <>
          {jump("course", "← All lessons")}
          <div className="moduleScope">
            <span className="label">
              Course module {lessonIndex + 1} of {course.modules.length} · {lesson.minutes} min
            </span>
            <h1>{lesson.title}</h1>
            <p>{lesson.summary}</p>
            {tabs({ lesson: "Read", steps: "Try it" }, "Current module")}
          </div>
          <article className="panel read stack prose">
            {page === "lesson" ? (
              <>
                <h2>The idea</h2>
                {lesson.lesson.idea.map((t, i) => (
                  <p key={i}>{t}</p>
                ))}
                <section className="panel pale stack">
                  <h3>Worked example</h3>
                  <p>{lesson.lesson.example}</p>
                </section>
                <h3>Useful terms</h3>
                {lesson.lesson.terms.map((t) => (
                  <p key={t.term}>
                    <b>{t.term}</b> · {t.meaning}
                  </p>
                ))}
                <h3>What to watch for</h3>
                {lesson.lesson.mistakes.map((t, i) => (
                  <p key={i}>{t}</p>
                ))}
                {jump("steps", "Try the steps →", "btn")}
              </>
            ) : (
              <>
                <h2>What you’ll make</h2>
                <p>{lesson.playbook.expectedOutput}</p>
                <h3>Work through these steps</h3>
                {lesson.playbook.steps.map((t, i) => {
                  const id = lesson.id + "-" + i;
                  return (
                    <label className="check" key={id}>
                      <input
                        type="checkbox"
                        checked={w.checked.includes(id)}
                        onChange={() => update({ checked: toggle(w.checked, id) })}
                      />
                      <span>{t}</span>
                    </label>
                  );
                })}
                <h3>What to keep</h3>
                {lesson.playbook.proofChecklist.map((t) => (
                  <p key={t}>{t}</p>
                ))}
                <Action
                  onClick={() => {
                    const i = w.items.findIndex((it) => it.module === lesson.id && it.role === roleId);
                    if (i >= 0) {
                      update({ active: i });
                      go("draft");
                    } else addProject(lesson.title, lesson.playbook.expectedOutput, lesson);
                  }}
                >
                  Open project
                </Action>
              </>
            )}
          </article>
          <div className="spread">
            <Action
              soft
              onClick={() => {
                if (!w.done.includes(lesson.id)) track("lesson_completed", { module_id: lesson.id });
                update(
                  { done: toggle(w.done, lesson.id) },
                  (w.done.includes(lesson.id) ? "Reopened " : "Completed ") + lesson.title,
                );
              }}
            >
              {w.done.includes(lesson.id) ? "Mark incomplete" : "Mark lesson complete"}
            </Action>
            {lessonIndex + 1 < course.modules.length ? (
              <button className="link" data-control="open_lesson" onClick={() => openLesson(lessonIndex + 1)}>
                Next module →
              </button>
            ) : (
              jump("proof", "Open Proof Studio")
            )}
          </div>
        </>
      );
    if (page === "projects")
      return (
        <>
          {details(
            "Projects",
            "Choose a project to open its draft, feedback and notes.",
            <Action control="new_project" onClick={() => D("new")}>
              New project
            </Action>,
          )}
          <div className="pair">
            {w.items.map((it, i) => (
              <button
                key={i}
                className="panel stack boxlink"
                onClick={() => {
                  update({ active: i });
                  H("");
                  N("");
                  go("draft");
                }}
              >
                <span className="flag">
                  {it.included && hasDraft(it) ? "In portfolio" : hasDraft(it) ? "Draft" : "Ready to start"}
                </span>
                <h2>{it.title}</h2>
                <p>{(it.body || it.task).slice(0, 145)}</p>
                <span className="link">Open project →</span>
              </button>
            ))}
          </div>
        </>
      );
    if (group === "project" && !current) return jump("experience", "Make a career map", "btn");
    if (page === "draft")
      return (
        <div className="split start">
          <section className="panel stack">
            <div className="spread">
              <b>Your draft</b>
              <small>{saveState}</small>
            </div>
            {starter && (
              <div className="starterHint">
                <b>Make this example yours</b>
                <p>{starter.coach}</p>
              </div>
            )}
            <textarea
              data-control="draft"
              id="draft"
              aria-label="Project draft"
              value={current.body}
              maxLength={16000}
              placeholder="Who will use this? What do they need to decide? What evidence can you check?"
              onChange={(e) => captureDraft(e.target.value)}
            />
            <div className="flex">
              {undo && undo.index === w.active && undo.after === current.body && (
                <button
                  className="link"
                  onClick={() => {
                    edit({ body: undo.before }, "Undid tutor edit");
                    setUndo(null);
                    track("edit_undone");
                  }}
                >
                  Undo tutor edit
                </button>
              )}
              {jump("tutor", "Ask my tutor", "btn")}
              <Action
                control="add_to_portfolio"
                soft
                disabled={!hasDraft(current)}
                title={
                  starter && !hasDraft(current)
                    ? "Add a sentence of your own before including this project."
                    : undefined
                }
                onClick={() => {
                  edit({ included: true }, "Added to private portfolio");
                  track("added");
                  go("site");
                }}
              >
                Add to portfolio
              </Action>
            </div>
            {hasDraft(current) && (
              <div className="spread">
                <small>
                  {member
                    ? "Return to this draft anytime."
                    : saveState === "Saved in this browser"
                      ? "Saved in this browser only."
                      : saveState}
                </small>
                {saveLink}
              </div>
            )}
          </section>
          <div className="stack">
            <section className="panel stack">
              <span className="label">{starter ? "Your lesson · 5 min" : "Assignment"}</span>
              {starter ? (
                <>
                  <h3>{starter.lesson}</h3>
                  <p>{starter.skill}</p>
                  <button className="link" data-control="open_lesson" onClick={openStarter}>
                    View the example →
                  </button>
                  <div className="rule" />
                  <b>Ask your tutor</b>
                  <p>{starter.prompt}</p>
                  <button
                    className="link"
                    data-control="starter_prompt"
                    onClick={() => {
                      H(starter.prompt);
                      go("tutor");
                    }}
                  >
                    Use this question →
                  </button>
                </>
              ) : (
                <>
                  <p>{current.task}</p>
                  <button
                    className="link"
                    onClick={() => {
                      const body =
                        current.body +
                        (current.body ? "\n\n" : "") +
                        "Audience — \n\nDecision — \n\nEvidence — \n\nWhat I’ll check — ";
                      captureDraft(body.slice(0, 16000));
                      track("outline");
                    }}
                  >
                    Add a starting outline +
                  </button>
                </>
              )}
            </section>
            {projectLesson && (
              <section className="panel pale stack">
                <span className="label">Related lesson</span>
                <h3>{projectLesson.title}</h3>
                <p>{projectLesson.summary}</p>
                <button
                  className="link"
                  data-control="open_lesson"
                  onClick={() => openLesson(course!.modules.indexOf(projectLesson))}
                >
                  Open lesson →
                </button>
              </section>
            )}
          </div>
        </div>
      );
    if (page === "tutor")
      return (
        <div className="cols start">
          <section className="panel stack">
            <p>
              Your tutor uses this assignment and draft. Ask a specific question and check the reply before
              using it.
            </p>
            {current.chat.map(({ q, a }, i) => {
              const parts = a.split(/SUGGESTION:\s*/i);
              const line = parts[1]?.trim();
              const useSuggestion = (mode: "append" | "replace") => {
                if (!line) return;
                const after = applySuggestion(current.body, line, mode);
                if (!after) return E("That text is already there or the draft is full.");
                setUndo({ index: w.active, before: current.body, after });
                edit({ body: after }, "Applied tutor feedback");
                track("applied", { mode });
                go("draft");
              };
              return (
                <div className="stack" key={i}>
                  <div className="bubble mine">{q}</div>
                  <div className="bubble stack">
                    <p className="pre">{parts[0]}</p>
                    {line && (
                      <>
                        <span className="label">Suggested wording</span>
                        <b>{line}</b>
                        {current.body.includes(line) ? (
                          <small>Already in your draft</small>
                        ) : (
                          <div className="flex">
                            <button
                              className="link"
                              data-control="append_suggestion"
                              onClick={() => useSuggestion("append")}
                            >
                              {current.body ? "Add at the end" : "Use in draft"}
                            </button>
                            {current.body && (
                              <button
                                className="link"
                                data-control="replace_draft"
                                onClick={() => useSuggestion("replace")}
                              >
                                Replace draft
                              </button>
                            )}
                          </div>
                        )}
                        <small>Review the result in Write. You can undo this edit there.</small>
                      </>
                    )}
                  </div>
                </div>
              );
            })}
            <div className="flex">
              {["Review my draft", starter?.prompt || "Suggest a first line", "What should I verify?"].map(
                (t) => (
                  <button
                    key={t}
                    disabled={!!busy}
                    className="chip"
                    data-control="tutor_prompt"
                    onClick={() => ask(t)}
                  >
                    {t}
                  </button>
                ),
              )}
            </div>
            <form
              className="stack tight"
              id="askBox"
              onSubmit={(e) => {
                e.preventDefault();
                ask(message);
              }}
            >
              <input
                aria-label="Ask the tutor"
                value={message}
                maxLength={1200}
                onChange={(e) => H(e.target.value)}
                placeholder="Ask about this project…"
                required
              />
              <div className="spread">
                <small>
                  {paid ? "Tutor access" : Math.max(0, 5 - boot!.used) + " of 5 replies left today"}
                </small>
                <button className="btn" disabled={!!busy}>
                  {busy ? "Reviewing…" : "Send"}
                </button>
              </div>
            </form>
          </section>
          <section className="panel stack">
            <span className="label">Current draft</span>
            <p className="pre">{current.body || current.task}</p>
            {jump("draft", "Back to draft →")}
          </section>
        </div>
      );

    if (page === "notes" || page === "log")
      return !current ? (
        jump("experience", "Create your first project", "btn")
      ) : (
        <>
          <section className="panel stack">
            <span className="label">Private build log · {pageTitle}</span>
            <h2>What changed and why?</h2>
            <p>Keep a short record of decisions you can explain in an interview.</p>
            <textarea
              value={note}
              maxLength={3500}
              onChange={(e) => N(e.target.value)}
              placeholder="I checked… I changed… Next time I would…"
            />
            <Action
              control="save_note"
              disabled={!note.trim() || current.notes.length >= 40}
              onClick={() => {
                edit({ notes: [note.trim(), ...current.notes] }, "Saved a revision note");
                N("");
                track("note_saved");
              }}
            >
              Save note
            </Action>
          </section>
          {current.notes.map((t, i) => (
            <article key={i} className="panel stack">
              <p className="pre">{t}</p>
              <button
                className="link"
                onClick={() => {
                  update({ social: t });
                  go("social");
                }}
              >
                Draft a post →
              </button>
            </article>
          ))}
        </>
      );
    if (page === "proof")
      return (
        <div className="third">
          {(
            [
              [
                "site",
                "site",
                "Personal website",
                "Choose projects to share. Publish a free page when you’re ready.",
              ],
              ["log", "log", "Build log", "Record how you checked and revised your work."],
              ["credentials", "badge", "Credentials", "Check what a reviewer needs to verify a project."],
              ["social", "translate", "Social drafts", "Explain one project decision in your own words."],
              ["model", "model", "Model training", "Learn how writing examples can change AI responses."],
              ["lab", "lab", "Model Lab", "See an example before preparing training data."],
            ] as const
          ).map(([h, k, t, d]) => (
            <button key={h} className="panel stack boxlink" data-control="open_tool" onClick={() => go(h)}>
              <div className="cardArt">{artwork(k)}</div>
              <h3>{t}</h3>
              <p>{d}</p>
              <span className="link">Open →</span>
            </button>
          ))}
        </div>
      );
    if (page === "model" || page === "lab")
      return (
        <>
          <section className="panel stack">
            <div className="cols">
              <div className="stack">
                <span className="label">Optional · For tasks you repeat</span>
                <h2>Teach AI to write more like you</h2>
                <p>
                  Courses help you learn. Model training helps the AI pick up patterns from writing you
                  choose. If you answer the same kind of customer question every day, it can draft replies in
                  your tone.
                </p>
              </div>
              <div className="cardArt">{artwork("model")}</div>
            </div>
            <div className="pair">
              <div className="panel stack tight">
                <span className="label">Example · Generic reply</span>
                <p>“Your inquiry has been received and will be addressed in due course.”</p>
              </div>
              <div className="panel pale stack tight">
                <span className="label">Example · Short and direct</span>
                <p>“Thanks for the heads-up. I’ll check the order and get back to you today.”</p>
              </div>
            </div>
            <small>
              Illustrative examples. Training can change the tone. Always check facts and promises.
            </small>
            {question("model")}
          </section>
          {page === "lab" ? (
            jump("model", "Prepare writing samples →", "btn")
          ) : (
            <div className="cols start">
              <section className="panel stack">
                <h3>Collect writing samples</h3>
                <p>
                  Add at least five examples of the same type of writing. Remove names, customer data and
                  anything confidential. Saving these does not start training.
                </p>
                <label className="field">
                  Example {w.samples.length + 1}
                  <textarea
                    maxLength={3000}
                    value={sample}
                    onChange={(e) => A(e.target.value)}
                    placeholder="Paste a piece of your own writing…"
                  />
                </label>
                <Action
                  control="add_sample"
                  disabled={
                    sample.trim().length < 40 || w.samples.includes(sample.trim()) || w.samples.length >= 20
                  }
                  onClick={() => {
                    update({ samples: [...w.samples, sample.trim()] }, "Saved a writing sample");
                    A("");
                    track("sample_added", { count: w.samples.length + 1 });
                  }}
                >
                  Add sample
                </Action>
                <small>40–3,000 characters per sample · Use distinct examples</small>
                {w.samples.map((t, i) => (
                  <div className="stack tight" key={i}>
                    <div className="rule" />
                    <p className="pre">{t}</p>
                    <button
                      className="link"
                      onClick={() => update({ samples: w.samples.filter((_, idx) => idx !== i) })}
                    >
                      Remove
                    </button>
                  </div>
                ))}
              </section>
              <section className="panel stack">
                <h3>{w.samples.length} of 5 samples ready</h3>
                <div className="progress">
                  <i style={{ width: Math.min(100, w.samples.length * 20) + "%" }} />
                </div>
                <p>Review your examples before starting a run in Model Lab.</p>
                <Action
                  disabled={w.samples.length < 5}
                  control="train_model"
                  onClick={() => limit("training")}
                >
                  Train my model
                </Action>
              </section>
            </div>
          )}
        </>
      );
    if (page === "site")
      return (
        <>
          <div className="spread">
            <span className="flag">Private draft</span>
            <div className="flex">
              {liveURL && jump("published", "Manage published site", "btn light")}
              {jump("portfolio", "Preview site", "btn")}
            </div>
          </div>
          <div className="cols start">
            <PortfolioView data={snapshot} />
            <section className="panel stack">
              <label className="field">
                Public display name
                <input maxLength={75} value={w.name} onChange={(e) => update({ name: e.target.value })} />
              </label>
              <label className="field">
                Introduction
                <textarea
                  maxLength={450}
                  value={w.intro}
                  onChange={(e) => update({ intro: e.target.value })}
                />
              </label>
              <label className="field">
                Style
                <select
                  value={w.theme}
                  onChange={(e) => update({ theme: e.target.value as Workspace["theme"] })}
                >
                  <option value="paper">Paper</option>
                  <option value="blue">Blue</option>
                  <option value="night">Midnight</option>
                </select>
              </label>
              <b>Projects to include</b>
              {w.items.map((it, i) => (
                <label className="check" key={i}>
                  <input
                    type="checkbox"
                    disabled={!hasDraft(it)}
                    checked={hasDraft(it) && it.included}
                    onChange={() =>
                      update({
                        items: w.items.map((row, j) => (j === i ? { ...row, included: !row.included } : row)),
                      })
                    }
                  />
                  {it.title}
                  {!hasDraft(it) ? (it.starter ? " · Edit the example first" : " · Add a draft first") : ""}
                </label>
              ))}
              {jump("projects", "My projects →")}
            </section>
          </div>
        </>
      );
    if (page === "portfolio")
      return (
        <>
          {details(
            "Private preview",
            "Only the items shown below will be public.",
            jump("site", "Edit website", "btn light"),
          )}
          <PortfolioView data={snapshot} />
          <div className="spread">
            <p>
              {!snapshot.name || !snapshot.items.length
                ? "Add your name and select a project with a draft in Edit website."
                : "You can update or unpublish your site later."}
            </p>
            <Action
              control="publish"
              disabled={!snapshot.name || !snapshot.items.length}
              onClick={() => {
                track("publish_requested");
                D("publish");
              }}
            >
              {liveURL ? "Publish changes" : "Publish site"}
            </Action>
          </div>
        </>
      );
    if (page === "published")
      return (
        <section className="panel stack">
          {liveURL ? (
            <>
              <span className="flag">Published</span>
              <h1>Your site is live</h1>
              <p>Your public page shows the last version you published. You can keep working in private.</p>
              <a className="btn" href={liveURL} target="_blank" rel="noreferrer">
                View public page ↗
              </a>
              <button
                className="link"
                onClick={() =>
                  void run("copy", async () => {
                    await navigator.clipboard.writeText(location.origin + liveURL);
                    F("Link copied");
                  })
                }
              >
                Copy link
              </button>
              {jump("site", "Edit website")}
              <div className="rule" />
              <div className="spread">
                <button className="link" data-control="custom_domain" onClick={() => limit("domain")}>
                  Connect custom domain
                </button>
                <button className="link" data-control="unpublish" onClick={() => D("unpublish")}>
                  Unpublish
                </button>
              </div>
            </>
          ) : (
            jump("site", "Edit your website", "btn")
          )}
        </section>
      );
    if (page === "credentials") {
      const ready = w.items.some((p) => hasDraft(p) && p.included && p.notes.length);
      return (
        <section className="panel stack">
          <h2>Show how you made it</h2>
          <p>
            Collect a project draft, select it in your portfolio and add a revision note to that project. A
            reviewer can then assess your work. Submitting a request does not guarantee a credential.
          </p>
          {w.items.map((p, i) => (
            <button
              className="row"
              key={i}
              onClick={() => {
                update({ active: i });
                go(!hasDraft(p) ? "draft" : !p.included ? "site" : "notes");
              }}
            >
              <span className="num">{i + 1}</span>
              <span>
                <b>{p.title}</b>
                <small>
                  {!hasDraft(p)
                    ? "Write the draft"
                    : !p.included
                      ? "Select in portfolio"
                      : !p.notes.length
                        ? "Add one revision note"
                        : "Ready for review"}
                </small>
              </span>
              ›
            </button>
          ))}
          <Action disabled={!ready} control="request_verification" onClick={() => limit("verification")}>
            Request verification
          </Action>
        </section>
      );
    }
    if (page === "social")
      return (
        <section className="panel stack">
          <h2>Tell the story of your work</h2>
          <p>
            Describe a problem you solved, how you checked your answer and what you would do next. Only you
            can see this draft.
          </p>
          <textarea
            rows={8}
            value={w.social}
            maxLength={8000}
            onChange={(e) => update({ social: e.target.value })}
          />
          <Action
            disabled={!w.social.trim()}
            onClick={() =>
              void run("copy", async () => {
                await navigator.clipboard.writeText(w.social);
                F("Draft copied");
              })
            }
          >
            Copy draft
          </Action>
        </section>
      );
    if (page === "news")
      return (
        <>
          {details("Reading room", "Use a guide to answer a question that came up while you were working.")}
          <div className="panel stack">
            <a className="link" href="/learn">
              Explore the learning library →
            </a>
            <a className="link" href="/tools">
              Free tools →
            </a>
            <a className="link" href="/remapped">
              Career stories →
            </a>
          </div>
        </>
      );
    if (page === "activity")
      return (
        <>
          {details("Activity", "Your recent work in this workspace.")}
          <div className="panel stack">
            {!w.activity.length && <p>Your project activity will appear here.</p>}
            {w.activity.map((x, i) => (
              <div key={i} className="spread">
                <b>{x.label}</b>
                <small>{new Date(x.when).toLocaleString()}</small>
              </div>
            ))}
            {jump("projects", "Open projects →")}
          </div>
        </>
      );
    if (page === "profile")
      return (
        <>
          {details(
            "Your workspace",
            member
              ? "Your projects sync with your account."
              : "Your work is stored on this device. Save across devices by signing in.",
          )}
          <section className="panel stack">
            {current ? saveLink : jump("experience", "Start a project to save your work")}
            {boot?.reminders && (
              <button
                className="link"
                onClick={() =>
                  void run("unsubscribe", async () => {
                    await api("/api/workspace", { action: "unsubscribe", revision: rev.current });
                    B((b) => (b ? { ...b, reminders: false } : b));
                    F("Reminders off");
                  })
                }
              >
                Turn off project reminders
              </button>
            )}
            {w.dismissed && (
              <button
                className="link"
                onClick={() => {
                  update({ dismissed: false });
                  go("dashboard");
                }}
              >
                Show the getting started guide
              </button>
            )}
            {member ? (
              <a className="link" href="/sign-out">
                Sign out
              </a>
            ) : (
              <button className="link" data-control="clear_browser" onClick={() => D("clear")}>
                Clear work on this device
              </button>
            )}
            {paid && (
              <a href="/dashboard" className="link">
                Open member dashboard →
              </a>
            )}
          </section>
        </>
      );
    return Dashboard();
  }
  const helpName = dialog.slice(5);
  const helpTopic = helpName in sections ? formatName(helpName) : "Using this workspace";
  const account = (
    <>
      <p>
        Use a free account to keep control of your published work and open your drafts on another device.
        You’ll review the page again before publishing.
      </p>
      <a className="btn" href={authLink("publish")}>
        Save and continue
      </a>
    </>
  );
  const confirmGate = async () => {
    if (!member) return;
    await save();
    if (gate === "training") {
      const res = await api<{ model: { id: string } }>("/api/voice-models", {
        name: "Workspace writing",
        purpose: "Draft in my writing style",
        sampleType: "Writing samples",
      });
      await api("/api/voice-models/" + encodeURIComponent(res.model.id) + "/samples", {
        text: w.samples.join("\n---\n"),
      });
      location.href = "/dashboard/proof/lab?model=" + encodeURIComponent(res.model.id);
    } else {
      await api("/api/workspace", { action: gate, revision: rev.current });
      track("requested", { feature: gate });
      D("");
      F("Request saved. Our team will review it.");
    }
  };
  function popup() {
    if (!dialog) return null;
    const content = dialog.startsWith("help:")
      ? [
          helpTopic,
          <div className="stack" key="help">
            <p>
              Workspace navigation changes tools. The tabs under a lesson or project title change only what
              you’re doing inside it.
            </p>
            {question(helpName)}
            {w.dismissed && (
              <button
                className="link"
                onClick={() => {
                  update({ dismissed: false });
                  go("dashboard");
                }}
              >
                Show the getting started guide
              </button>
            )}
            {["model", "course", "projects"].includes(helpName) &&
              jump(helpName, "Open " + formatName(helpName), "btn")}
          </div>,
        ]
      : dialog === "new"
        ? [
            "New project",
            <div className="stack" key="new">
              <label className="field">
                What are you making?
                <input value={newTitle} maxLength={140} onChange={(e) => Z(e.target.value)} />
              </label>
              <Action
                disabled={!newTitle.trim()}
                onClick={() =>
                  addProject(
                    newTitle,
                    "Define the audience, draft your approach and describe how you’ll check it.",
                  )
                }
              >
                Create project
              </Action>
            </div>,
          ]
        : dialog === "publish"
          ? [
              member ? "Share this version?" : "Keep control of your site",
              member ? (
                <div key="publish" className="stack">
                  <p>
                    Your display name, introduction and the following drafts will be visible to anyone with
                    your link. Check for sensitive details first.
                  </p>
                  {snapshot.items.map((p, i) => (
                    <b key={i}>{p.title}</b>
                  ))}
                  <Action
                    disabled={!!busy}
                    onClick={() =>
                      void run("publish", async () => {
                        await save("publish");
                        track("published");
                        go("published");
                      })
                    }
                  >
                    {busy ? "Publishing…" : liveURL ? "Publish changes" : "Publish free"}
                  </Action>
                </div>
              ) : (
                account
              ),
            ]
          : dialog === "unpublish"
            ? [
                "Take your site offline?",
                <div className="stack" key="unpublish">
                  <p>Your drafts will stay in your workspace.</p>
                  <Action
                    disabled={!!busy}
                    onClick={() =>
                      void run("unpublish", async () => {
                        await pending.current;
                        await api("/api/workspace", { action: "unpublish", revision: rev.current });
                        B((b) => (b ? { ...b, live: null } : b));
                        track("unpublished");
                        go("site");
                      })
                    }
                  >
                    Unpublish site
                  </Action>
                </div>,
              ]
            : dialog === "email"
              ? [
                  "Return to your draft",
                  <div className="stack" key="email">
                    <p>We’ll send one link to your account email. Your draft stays private behind sign-in.</p>
                    <label className="check">
                      <input type="checkbox" checked={optIn} onChange={() => O(!optIn)} />
                      Send me two optional progress reminders over the next 48 hours.
                    </label>
                    <Action
                      control="send_link"
                      disabled={!!busy || !current}
                      onClick={() =>
                        void run("email", async () => {
                          await save();
                          track("email_requested", { opted_in: optIn });
                          await api("/api/workspace/email", { reminders: optIn });
                          B((b) => (b ? { ...b, reminders: optIn } : b));
                          D("");
                          track("email_accepted");
                          F("Return email sent. Check your inbox.");
                        })
                      }
                    >
                      Send my link
                    </Action>
                  </div>,
                ]
              : dialog === "clear"
                ? [
                    "Clear private work?",
                    <div key="clear" className="stack">
                      <p>
                        This removes the drafts, samples and course progress stored in this browser. Delete
                        the career map separately on its full map page.
                      </p>
                      <Action
                        onClick={() => {
                          localStorage.removeItem(localKey);
                          location.replace("/workspace?step=new");
                        }}
                      >
                        Clear local work
                      </Action>
                    </div>,
                  ]
                : dialog === "access"
                  ? [
                      gates[gate].action,
                      <div key="access" className="stack">
                        <p>
                          {gate === "training"
                            ? "Transfer these samples into Model Lab. Review the training data and confirm there before the run starts."
                            : gate === "domain"
                              ? "Request setup assistance for a domain you own. The team will use your account email to follow up."
                              : "Request a review of your selected projects and revision notes. Share only work you have permission to disclose."}
                        </p>
                        <Action disabled={!!busy} onClick={() => void run("request", confirmGate)}>
                          {gate === "training" ? "Continue to Model Lab" : "Submit request"}
                        </Action>
                      </div>,
                    ]
                  : dialog === "plans"
                    ? [
                        "Compare plans",
                        <div key="plans" className="stack">
                          <p>
                            Includes personal model training, extra tutor use, domain setup assistance and
                            review requests.
                          </p>
                          {(["career_switch_90d", "month"] as const).map((plan, i) => (
                            <section key={plan} className="panel stack tight">
                              <h3>{i ? "$49.99 per month" : "$99 once for 90 days"}</h3>
                              <p>
                                {i
                                  ? "7-day trial with a card. Renews at $49.99 per month unless canceled."
                                  : "No automatic renewal. 7-day money-back guarantee."}
                              </p>
                              <button
                                className="link"
                                disabled={!!busy}
                                onClick={() =>
                                  void run("checkout", async () => {
                                    track("checkout_intent", { feature: gate, plan });
                                    if (!member) {
                                      location.href = authLink("plans-" + gate);
                                      return;
                                    }
                                    await save();
                                    const r = await api<{ url: string }>("/api/billing/checkout", {
                                      plan,
                                      returnTo: "/dashboard",
                                      visitorId: getOrCreateFunnelVisitorId(),
                                    });
                                    location.href = r.url;
                                  })
                                }
                              >
                                {member ? "Continue to checkout" : "Sign in to choose a plan"} →
                              </button>
                            </section>
                          ))}
                          <Action control="keep_free" soft onClick={close}>
                            Keep working free
                          </Action>
                        </div>,
                      ]
                    : [
                        gates[gate].title,
                        <div key="gate" className="stack">
                          <p>{gates[gate].text}</p>
                          <Action control="keep_free" soft onClick={close}>
                            Keep working free
                          </Action>
                          <button
                            data-control="compare_plans"
                            className="link"
                            onClick={() => {
                              track("plans_viewed", { feature: gate });
                              D("plans");
                            }}
                          >
                            Compare plans
                          </button>
                        </div>,
                      ];
    return (
      <Dialog title={String(content[0])} close={close}>
        {content[1]}
        {error}
      </Dialog>
    );
  }
  return (
    <div
      className="ws ph-block ph-mask ph-no-capture"
      data-ws-screen={page}
      data-private=""
      data-clarity-mask="true"
    >
      {menu && <button className="scrim" aria-label="Close navigation" onClick={() => U(false)} />}
      <aside className={menu ? "open" : ""}>
        <div className="spread">
          <Brand />
          <button className="mob" aria-label="Close menu" onClick={() => U(false)}>
            ×
          </button>
        </div>
        <nav aria-label="Workspace navigation">
          <span className="label">Workspace</span>
          {Object.entries(sections).map(([h, t]) => (
            <button
              key={h}
              data-control={"nav_" + h}
              className={"navlink " + (active === h ? "on" : "")}
              aria-current={active === h ? "page" : undefined}
              onClick={() => go(h)}
            >
              <Icon id={h} />
              {t}
            </button>
          ))}
        </nav>
        <footer>
          {paid && (
            <a className="navlink" href="/dashboard">
              Member dashboard ↗
            </a>
          )}
          <button className="user" data-control="profile" onClick={() => go("profile")}>
            <span className="avatar">{member?.name?.[0] || "M"}</span>
            <span>
              <b>{member?.name || "My workspace"}</b>
              <br />
              <small>{member ? "Profile & email" : "On this device"}</small>
            </span>
            ›
          </button>
        </footer>
      </aside>
      <div className="main">
        <header className="top">
          <div className="spread">
            <div className="crumb flex">
              {jump("dashboard", "Workspace")} › <b>{formatName(active)}</b>
            </div>
            <button className="mob" aria-label="Open menu" data-control="open_menu" onClick={() => U(!menu)}>
              ☰ Menu
            </button>
            <span className="mob">{formatName(active)}</span>
            <div className="flex">
              <button data-control="help" className="helpBtn" onClick={() => launchHelp(topic)}>
                ⓘ Help
              </button>
              {!member && (
                <a className="pc link" href={authLink()}>
                  Save across devices
                </a>
              )}
              <button
                className="mob avatar"
                aria-label="Profile"
                data-control="profile"
                onClick={() => go("profile")}
              >
                {member?.name?.[0] || "M"}
              </button>
            </div>
          </div>
        </header>
        <main className="wrap">
          <div className="stack wide">
            {!dialog && error}
            {group === "project" && current && (
              <div className="moduleScope">
                <div className="spread">
                  <span className="label">Current project · {ctx?.title || course?.title}</span>
                  {jump("projects", "Switch project")}
                </div>
                <h1>{current.title}</h1>
                <p>
                  {starter
                    ? "Write your decision, get feedback and record what changed. These tabs stay with this project."
                    : "These tools use this project’s draft. Change projects to work on something else."}
                </p>
                {tabs(projectTabs, "Current project")}
              </div>
            )}
            {group === "proof" && (
              <div className="moduleScope">
                <span className="label">Proof Studio</span>
                <h2>{formatName(page)}</h2>
                <p>Choose what to share. Your drafts, notes and conversations stay private.</p>
                {tabs(proofTabs, "Proof Studio")}
              </div>
            )}
            {group === "model" && (
              <div className="moduleScope">
                <span className="label">Model training</span>
                <h1>{page === "model" ? "Writing samples" : "Model Lab"}</h1>
                {tabs({ model: "Writing samples", lab: "Compare styles" }, "Model training")}
              </div>
            )}
            {content()}
            {page !== "dashboard" && group !== "model" && page !== "route" && (
              <button className="link" data-control="help" onClick={() => launchHelp(topic)}>
                How does this work?
              </button>
            )}
          </div>
          <footer className="spread">
            <small>{saveState}</small>
            {jump("dashboard", "Back to workspace")}
          </footer>
        </main>
      </div>
      {popup()}
      {notice && (
        <div className="notice" role="status">
          {notice}
        </div>
      )}
    </div>
  );
}
