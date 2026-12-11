import React from "react";
import { HEADLINE_MIN_POSTINGS, POSTED_AS_MIN_POSTINGS, formatIsoDate, getTitleCount, type TitleCount } from "@aitutor/shared";

/**
 * The 2026-12b ad set (campaign `career_map_2026_12`, brief section A), drawn
 * from code with next/og so each image can be re-rendered when the counts
 * change: /api/og/ad/<id>?format=feed (1080x1350) or ?format=story
 * (1080x1920). Every count and its check date are read from the counts
 * snapshot (or the newer live overlay) when the image renders; a title under
 * its floor (10 shown, 25 as a headline) makes the ad unrenderable rather
 * than stale. Examples are fictional and labelled. The voice model (tuned in
 * context, visitors can try it) and Model Lab (a LoRA fine-tune that stays in
 * the learner's account) are kept apart.
 *
 * Exported PNGs: apps/web/public/ads/2026-12b/<id>-feed.png / <id>-story.png
 * (scripts/ads/export-2026-12b.ts). Upload sheet: docs/ads/2026-12b-meta-ads.md.
 */

export type AdFormat = "feed" | "story";

export const AD_2026_12B_SIZE: Record<AdFormat, { width: number; height: number }> = {
  feed: { width: 1080, height: 1350 },
  story: { width: 1080, height: 1920 },
};

const INK = "#0F172A";
const MUTED = "#475569";
const FAINT = "#64748B";
const GREEN = "#10B981";
const GREEN_DEEP = "#047857";
const GREEN_SOFT = "#ECFDF5";
const GREY_LINE = "#7C8794";
const GROUND = "#F6F8F7";
const BORDER = "#E2E8E5";

const LOGO_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" rx="16" fill="#047857"/><g fill="#ffffff"><circle cx="18" cy="46" r="4.5"/><circle cx="27" cy="45" r="2"/><circle cx="33" cy="38.5" r="2"/><circle cx="35" cy="30" r="2"/><circle cx="45" cy="19" r="8.5"/></g><circle cx="45" cy="19" r="3.75" fill="#10b981"/></svg>`;
const LOGO_SRC = `data:image/svg+xml;base64,${Buffer.from(LOGO_SVG).toString("base64")}`;

const CHECK_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><circle cx="12" cy="12" r="12" fill="#047857"/><path d="M7 12.5l3.2 3.2L17 9" stroke="#ffffff" stroke-width="2.4" fill="none" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
const CHECK_SRC = `data:image/svg+xml;base64,${Buffer.from(CHECK_SVG).toString("base64")}`;

// ---------------------------------------------------------------------------
// Counts
// ---------------------------------------------------------------------------

function countAtLeast(title: string, min: number): TitleCount | null {
  const entry = getTitleCount(title);
  return entry && entry.count >= min ? entry : null;
}

const fmt = (n: number) => n.toLocaleString("en-US");

/** Shared fine-print line for every map ad (date from the snapshot at render time). */
export function countsFinePrint(checkedAt: string): string {
  return `Counts: US job postings, last 30 days, one job index (Hirebase). Checked ${formatIsoDate(checkedAt)}.`;
}

// ---------------------------------------------------------------------------
// Building blocks
// ---------------------------------------------------------------------------

function Brand() {
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 20 }}>
      {/* eslint-disable-next-line @next/next/no-img-element -- next/og renders plain img */}
      <img src={LOGO_SRC} width={56} height={56} alt="" />
      <div style={{ display: "flex", fontFamily: "Outfit", fontSize: 38, fontWeight: 700, letterSpacing: -0.8, color: INK }}>My AI Skill Tutor</div>
    </div>
  );
}

function Eyebrow({ text }: { text: string }) {
  return <div style={{ display: "flex", fontFamily: "Inter", fontSize: 30, fontWeight: 600, color: GREEN_DEEP }}>{text}</div>;
}

/**
 * Satori mis-measures some words in Outfit (a kerned "Y", a trailing comma),
 * leaving a double-width gap after them. Laying out each word as its own box
 * with a fixed gap keeps the spacing even.
 */
/** The pairs satori measures unkerned but draws kerned: a leading T/V/W/Y, a trailing comma. */
export function splitKernedPairs(word: string): string[] {
  const parts: string[] = [];
  let rest = word;
  if (rest.length > 1 && /^[TVWY]/.test(rest)) {
    parts.push(rest[0]);
    rest = rest.slice(1);
  }
  if (rest.length > 1 && rest.endsWith(",")) parts.push(rest.slice(0, -1), ",");
  else parts.push(rest);
  return parts;
}

function Words({ text, size }: { text: string; size: number }) {
  return (
    <div style={{ display: "flex", flexWrap: "wrap", columnGap: Math.round(size * 0.24) }}>
      {text.split(/\s+/).map((word, index) => (
        <div key={`${word}-${index}`} style={{ display: "flex" }}>
          {splitKernedPairs(word).map((part, partIndex) => (
            <div key={partIndex} style={{ display: "flex" }}>
              {part}
            </div>
          ))}
        </div>
      ))}
    </div>
  );
}

function Headline({ dark, green, size }: { dark: string; green?: string; size: number }) {
  return (
    <div style={{ display: "flex", flexDirection: "column", fontFamily: "Outfit", fontSize: size, fontWeight: 700, lineHeight: 1.06, letterSpacing: -1 }}>
      <div style={{ display: "flex", color: INK }}>
        <Words text={dark} size={size} />
      </div>
      {green ? (
        <div style={{ display: "flex", color: GREEN_DEEP }}>
          <Words text={green} size={size} />
        </div>
      ) : null}
    </div>
  );
}

function Chip({ text, tone = "grey" }: { text: string; tone?: "grey" | "green" }) {
  return (
    <div
      style={{
        display: "flex",
        alignSelf: "flex-start",
        fontFamily: "Inter",
        fontSize: 22,
        fontWeight: 600,
        color: tone === "green" ? GREEN_DEEP : MUTED,
        background: tone === "green" ? GREEN_SOFT : "#F1F5F9",
        border: `2px solid ${tone === "green" ? "#A7F3D0" : BORDER}`,
        borderRadius: 999,
        padding: "6px 18px",
      }}
    >
      {text}
    </div>
  );
}

function Card({ children, gap = 22, padding = 40 }: { children: React.ReactNode; gap?: number; padding?: number }) {
  return (
    <div
      style={{
        display: "flex",
        flexDirection: "column",
        gap,
        background: "#FFFFFF",
        border: `2px solid ${BORDER}`,
        borderRadius: 28,
        padding,
        boxShadow: "0 18px 40px rgba(15, 23, 42, 0.06)",
      }}
    >
      {children}
    </div>
  );
}

function CtaRow({ label, beside, story }: { label: string; beside?: string; story: boolean }) {
  const button = (
    <div
      style={{
        display: "flex",
        justifyContent: "center",
        alignSelf: story ? "stretch" : "flex-start",
        background: GREEN_DEEP,
        color: "#FFFFFF",
        fontFamily: "Outfit",
        fontSize: 42,
        fontWeight: 700,
        padding: "28px 46px",
        borderRadius: 20,
        flexShrink: 0,
      }}
    >
      <Words text={label} size={42} />
    </div>
  );
  if (!beside) return button;
  return story ? (
    <div style={{ display: "flex", flexDirection: "column", gap: 18 }}>
      {button}
      <div style={{ display: "flex", justifyContent: "center", textAlign: "center", fontFamily: "Inter", fontSize: 28, fontWeight: 600, color: MUTED }}>{beside}</div>
    </div>
  ) : (
    <div style={{ display: "flex", alignItems: "center", gap: 32 }}>
      {button}
      <div style={{ display: "flex", flex: 1, fontFamily: "Inter", fontSize: 27, fontWeight: 600, lineHeight: 1.35, color: MUTED }}>{beside}</div>
    </div>
  );
}

function Fine({ text, story }: { text: string; story: boolean }) {
  return (
    <div
      style={{
        display: "flex",
        justifyContent: story ? "center" : "flex-start",
        textAlign: story ? "center" : "left",
        fontFamily: "Inter",
        fontSize: 21,
        fontWeight: 600,
        lineHeight: 1.4,
        color: FAINT,
      }}
    >
      {text}
    </div>
  );
}

/**
 * Feed: content top to bottom with the CTA at the foot. Story: the same blocks
 * with the card centred and a 250 px safe area top and bottom (Meta's UI).
 */
/** next/og lays a Fragment's children out as a row: hand the column its children directly. */
function unwrap(node: React.ReactNode): React.ReactNode {
  if (React.isValidElement(node) && node.type === React.Fragment) {
    return React.Children.toArray((node.props as { children?: React.ReactNode }).children);
  }
  return node;
}

function Frame({ story, top, card, bottom }: { story: boolean; top: React.ReactNode; card: React.ReactNode; bottom: React.ReactNode }) {
  return (
    <div
      style={{
        width: "100%",
        height: "100%",
        display: "flex",
        flexDirection: "column",
        justifyContent: "space-between",
        gap: story ? 48 : 36,
        background: `linear-gradient(170deg, ${GROUND} 0%, #ECFDF5 100%)`,
        padding: story ? "250px 72px 250px" : "64px 72px 60px",
        fontFamily: "Inter",
      }}
    >
      <div style={{ display: "flex", flexDirection: "column", gap: story ? 40 : 30 }}>{unwrap(top)}</div>
      <div style={{ display: "flex", flexDirection: "column" }}>{card}</div>
      <div style={{ display: "flex", flexDirection: "column", gap: 22 }}>{unwrap(bottom)}</div>
    </div>
  );
}

function Station({ title, tone, count }: { title: string; tone: "grey" | "green"; count?: string }) {
  const color = tone === "green" ? GREEN : GREY_LINE;
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 14, flex: 1 }}>
      <div style={{ display: "flex", alignItems: "center", gap: 0 }}>
        <div style={{ display: "flex", width: 34, height: 34, borderRadius: 17, border: `7px solid ${color}`, background: tone === "green" ? color : "#FFFFFF" }} />
        <div style={{ display: "flex", flex: 1, height: 10, background: color, borderRadius: 5 }} />
      </div>
      <div style={{ display: "flex", fontFamily: "Outfit", fontSize: 38, fontWeight: 700, lineHeight: 1.12, color: tone === "green" ? INK : MUTED }}>{title}</div>
      {count ? <div style={{ display: "flex", fontFamily: "Inter", fontSize: 24, fontWeight: 600, lineHeight: 1.35, color: GREEN_DEEP }}>{count}</div> : null}
    </div>
  );
}

function RouteCard({ from, to, toCount, footnote }: { from: string; to: string; toCount: TitleCount; footnote: string }) {
  return (
    <Card gap={26}>
      <Chip text="Example route" />
      <div style={{ display: "flex", gap: 30, alignItems: "flex-start" }}>
        <Station title={from} tone="grey" />
        <div style={{ display: "flex", fontFamily: "Outfit", fontSize: 44, fontWeight: 700, color: GREEN, paddingTop: 0 }}>→</div>
        <Station title={to} tone="green" count={`About ${fmt(toCount.count)} US postings had this title in the last 30 days`} />
      </div>
      <div style={{ display: "flex", fontFamily: "Inter", fontSize: 23, fontWeight: 600, lineHeight: 1.4, color: MUTED }}>{footnote}</div>
    </Card>
  );
}

function CompareCard({
  chip,
  prompt,
  baseLabel,
  base,
  tunedLabel,
  tuned,
  story,
}: {
  chip: string;
  prompt: string;
  baseLabel: string;
  base: string;
  tunedLabel: string;
  tuned: string;
  story: boolean;
}) {
  return (
    <Card gap={22} padding={34}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 16 }}>
        <div style={{ display: "flex", fontFamily: "Inter", fontSize: 21, fontWeight: 600, color: FAINT, letterSpacing: 1 }}>PROMPT</div>
        <Chip text={chip} />
      </div>
      <div style={{ display: "flex", fontFamily: "Inter", fontSize: 28, fontWeight: 600, lineHeight: 1.35, color: INK }}>{prompt}</div>
      <div style={{ display: "flex", flexDirection: story ? "column" : "row", gap: 18 }}>
        <div style={{ display: "flex", flexDirection: "column", gap: 10, ...(story ? {} : { flex: 1 }), border: `2px solid ${BORDER}`, background: "#F8FAFC", borderRadius: 18, padding: 22 }}>
          <div style={{ display: "flex", fontFamily: "Inter", fontSize: 20, fontWeight: 600, color: FAINT, letterSpacing: 1 }}>{baseLabel.toUpperCase()}</div>
          <div style={{ display: "flex", fontFamily: "Inter", fontSize: 25, fontWeight: 600, lineHeight: 1.4, color: MUTED }}>{base}</div>
        </div>
        <div style={{ display: "flex", flexDirection: "column", gap: 10, ...(story ? {} : { flex: 1 }), border: `3px solid ${GREEN}`, background: GREEN_SOFT, borderRadius: 18, padding: 22 }}>
          <div style={{ display: "flex", fontFamily: "Inter", fontSize: 20, fontWeight: 600, color: GREEN_DEEP, letterSpacing: 1 }}>{tunedLabel.toUpperCase()}</div>
          <div style={{ display: "flex", fontFamily: "Inter", fontSize: 25, fontWeight: 600, lineHeight: 1.4, color: INK }}>{tuned}</div>
        </div>
      </div>
    </Card>
  );
}

// ---------------------------------------------------------------------------
// The ads
// ---------------------------------------------------------------------------

type AdRender = (format: AdFormat) => React.ReactElement | null;

function routeAd(input: { from: string; to: string; dark: string; green: string; footnote: string }): AdRender {
  return (format) => {
    const story = format === "story";
    const fromCount = countAtLeast(input.from, POSTED_AS_MIN_POSTINGS);
    const toCount = countAtLeast(input.to, POSTED_AS_MIN_POSTINGS);
    if (!fromCount || !toCount) return null;
    return (
      <Frame
        story={story}
        top={
          <>
            <Brand />
            <Eyebrow text="Free Career Map" />
            <Headline dark={input.dark} green={input.green} size={story ? 84 : 76} />
          </>
        }
        card={<RouteCard from={input.from} to={input.to} toCount={toCount} footnote={input.footnote} />}
        bottom={
          <>
            <CtaRow label="Map my career, free" beside="Paste your résumé. No account needed." story={story} />
            <Fine text={countsFinePrint(toCount.checkedAt)} story={story} />
          </>
        }
      />
    );
  };
}

const mapRouteStoreOps = routeAd({
  from: "Store Manager",
  to: "Operations Manager",
  dark: "Ran the store?",
  green: "See what employers call that work.",
  footnote: "Operations Manager lists Store Manager as a common background in our job-title catalog. Your map reads your own résumé.",
});

const mapRouteCsrCsm = routeAd({
  from: "Customer Service Representative",
  to: "Customer Success Manager",
  dark: "Years on the phones?",
  green: "Your work has a posted title.",
  footnote: "Customer Success Manager lists Customer Service Representative as a common background in our job-title catalog. Your map reads your own résumé.",
});

const countOpsManager: AdRender = (format) => {
  const story = format === "story";
  const title = "Operations Manager";
  const entry = countAtLeast(title, HEADLINE_MIN_POSTINGS);
  if (!entry) return null;
  return (
    <Frame
      story={story}
      top={
        <>
          <Brand />
          <Eyebrow text="Real job title · real count" />
        </>
      }
      card={
        <Card gap={18} padding={48}>
          <div style={{ display: "flex", fontFamily: "Outfit", fontSize: 72, fontWeight: 700, letterSpacing: -1.5, color: INK }}>{title}</div>
          <div style={{ display: "flex", fontFamily: "Outfit", fontSize: 180, fontWeight: 700, lineHeight: 1, letterSpacing: -4, color: GREEN_DEEP }}>{fmt(entry.count)}</div>
          <div style={{ display: "flex", fontFamily: "Inter", fontSize: 30, fontWeight: 600, lineHeight: 1.35, color: MUTED }}>
            {`US postings had this title in the last 30 days (checked ${formatIsoDate(entry.checkedAt)})`}
          </div>
          <div style={{ display: "flex", height: 2, background: BORDER, margin: "10px 0" }} />
          <div style={{ display: "flex", fontFamily: "Outfit", fontSize: 44, fontWeight: 700, lineHeight: 1.15, color: INK }}>
            Does your résumé fit it? Or a title next to it?
          </div>
        </Card>
      }
      bottom={
        <>
          {/* 4 = best fit + three alternates (landing-content: "4 matched roles total"). */}
          <CtaRow label="Check my résumé, free" beside="4 matched titles. Counts and job searches for each." story={story} />
          <Fine text={countsFinePrint(entry.checkedAt)} story={story} />
        </>
      }
    />
  );
};


const privacyTitleStaysYours: AdRender = (format) => {
  const story = format === "story";
  const privateMock = (
    <div style={{ display: "flex", flexDirection: "column", gap: 16, ...(story ? {} : { flex: 1 }) }}>
      <div style={{ display: "flex", fontFamily: "Inter", fontSize: 22, fontWeight: 600, color: FAINT, letterSpacing: 1 }}>PRIVATE · ONLY YOU</div>
      <Card gap={18} padding={28}>
        <Chip text="Example" />
        {["Planning go-to-market launches", "Writing lifecycle email programs"].map((now) => (
          <div key={now} style={{ display: "flex", alignItems: "center", gap: 14 }}>
            <div style={{ display: "flex", width: 92, height: 18, borderRadius: 9, background: "#CBD5E1", filter: "blur(3px)", flexShrink: 0 }} />
            <div style={{ display: "flex", fontFamily: "Outfit", fontSize: 28, fontWeight: 700, color: GREEN }}>→</div>
            <div style={{ display: "flex", flex: 1, fontFamily: "Inter", fontSize: 23, fontWeight: 600, lineHeight: 1.3, color: INK }}>{now}</div>
          </div>
        ))}
      </Card>
    </div>
  );
  const publicMock = (
    <div style={{ display: "flex", flexDirection: "column", gap: 16, ...(story ? {} : { flex: 1 }) }}>
      <div style={{ display: "flex", fontFamily: "Inter", fontSize: 22, fontWeight: 600, color: FAINT, letterSpacing: 1 }}>PUBLIC · YOURNAME.MYAISKILLTUTOR.APP</div>
      <Card gap={14} padding={28}>
        <Chip text="Example" />
        <div style={{ display: "flex", fontFamily: "Outfit", fontSize: 40, fontWeight: 700, color: INK }}>Maya Ortiz</div>
        <div style={{ display: "flex", fontFamily: "Outfit", fontSize: 30, fontWeight: 600, color: GREEN_DEEP }}>Product Marketing Manager</div>
        <div style={{ display: "flex", fontFamily: "Inter", fontSize: 22, fontWeight: 600, color: MUTED }}>Live proof tool · Verified skill badge</div>
      </Card>
    </div>
  );
  return (
    <Frame
      story={story}
      top={
        <>
          <Brand />
          <Eyebrow text="Your Career Map is private" />
          <Headline dark="Your public page shows your new title." green="How you got there stays yours." size={story ? 78 : 66} />
        </>
      }
      card={
        <div style={{ display: "flex", flexDirection: story ? "column" : "row", gap: 26 }}>
          {privateMock}
          {publicMock}
        </div>
      }
      bottom={
        <>
          <CtaRow label="Map my career, free" beside="Free map. Your public site comes with the $99 pass." story={story} />
          <Fine text="Maya is fictional. Your map stays private unless you share its link." story={story} />
        </>
      }
    />
  );
};

const offerCareerSwitch99: AdRender = (format) => {
  const story = format === "story";
  const rows = [
    "Your own site: yourname.myaiskilltutor.app",
    "A live proof tool hiring managers can try",
    "Verified skill badges anyone can check",
    "Guided modules and an AI tutor that knows your map",
  ];
  return (
    <Frame
      story={story}
      top={
        <>
          <Brand />
          <Eyebrow text="90-Day Career Switch" />
          <Headline dark="$99 once." green="90 days to build the proof." size={story ? 96 : 88} />
        </>
      }
      card={
        <Card gap={26} padding={42}>
          {rows.map((row) => (
            <div key={row} style={{ display: "flex", alignItems: "center", gap: 22 }}>
              {/* eslint-disable-next-line @next/next/no-img-element -- next/og renders plain img */}
              <img src={CHECK_SRC} width={40} height={40} alt="" />
              <div style={{ display: "flex", flex: 1, fontFamily: "Inter", fontSize: 31, fontWeight: 600, lineHeight: 1.3, color: INK }}>{row}</div>
            </div>
          ))}
        </Card>
      }
      bottom={
        <>
          <CtaRow label="Get the 90-Day Career Switch" story={story} />
          <Fine text="No subscription. 7-day money-back guarantee." story={story} />
          <Fine text="The Career Map is free. Prefer monthly? $49.99/mo with a 7-day trial." story={story} />
        </>
      }
    />
  );
};

const voiceModelTryMyModel: AdRender = (format) => {
  const story = format === "story";
  return (
    <Frame
      story={story}
      top={
        <>
          <Brand />
          <Eyebrow text="Voice model · on your public page" />
          <Headline dark="A model that writes like you." green="Visitors can try it." size={story ? 80 : 70} />
        </>
      }
      card={
        <div style={{ display: "flex", flexDirection: "column", gap: 18 }}>
          <CompareCard
            chip="Illustrative example"
            prompt="“Write my VP a status update on the Q3 vendor migration.”"
            baseLabel="Untuned base model"
            base="“I hope this message finds you well! I wanted to share a quick update…”"
            tunedLabel="Your voice model"
            tuned="“Vendor migration: 3 of 5 systems live. One risk: payroll sync slips 4 days. I need your call on Friday's freeze.”"
            story={story}
          />
          <div style={{ display: "flex", fontFamily: "Inter", fontSize: 25, fontWeight: 600, lineHeight: 1.4, color: MUTED }}>
            Visitors give it a task and compare it with the base model. Its model card says how it was tuned.
          </div>
        </div>
      }
      bottom={
        <>
          <CtaRow label="See how it works" story={story} />
          <Fine
            text="Illustrative example. Tuned in context on 5 to 40 samples of your writing, not fine-tuned. Part of the 90-Day Career Switch: $99 one-time for 90 days."
            story={story}
          />
        </>
      }
    />
  );
};

const modelLabSideBySide: AdRender = (format) => {
  const story = format === "story";
  return (
    <Frame
      story={story}
      top={
        <>
          <Brand />
          <Eyebrow text="Model Lab · real fine-tuning · no code" />
          <Headline dark="Train a small AI model" green="on your own writing." size={story ? 88 : 80} />
        </>
      }
      card={
        <div style={{ display: "flex", flexDirection: "column", gap: 18 }}>
          <CompareCard
            chip="Illustrative example"
            prompt="“Announce the new team calendar.”"
            baseLabel="Base model"
            base="“We are excited to announce an innovative new feature that will revolutionize…”"
            tunedLabel="Your model"
            tuned="“Your team's calendars now live in one place. Open Schedule, click Team, done.”"
            story={story}
          />
          <div style={{ display: "flex", fontFamily: "Outfit", fontSize: 34, fontWeight: 700, color: INK }}>Then run the side-by-side in your interview.</div>
        </div>
      }
      bottom={
        <>
          <CtaRow label="See how it works" story={story} />
          <Fine
            text="Illustrative example. LoRA fine-tuning on an open model from 5+ samples of your writing. Included in the 90-Day Career Switch: $99 once for 90 days."
            story={story}
          />
        </>
      }
    />
  );
};

const TEACHER_ROWS = ["Instructional Designer", "Customer Success Manager", "AI Trainer"] as const;

const teacherCareersAfter: AdRender = (format) => {
  const story = format === "story";
  const rows = TEACHER_ROWS.map((title) => ({ title, entry: countAtLeast(title, POSTED_AS_MIN_POSTINGS) }));
  if (rows.some((row) => !row.entry)) return null;
  const checkedAt = rows[0].entry!.checkedAt;
  return (
    <Frame
      story={story}
      top={
        <>
          <Brand />
          <Eyebrow text="Careers after teaching" />
          <Headline dark="Jobs that list teacher" green="as a background." size={story ? 100 : 92} />
        </>
      }
      card={
        <Card gap={0} padding={36}>
          <div style={{ display: "flex", marginBottom: 18 }}>
            <Chip text="From our job-title catalog" />
          </div>
          {rows.map((row, index) => (
            <div
              key={row.title}
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                gap: 20,
                padding: "22px 0",
                borderTop: index === 0 ? "none" : `2px solid ${BORDER}`,
              }}
            >
              <div style={{ display: "flex", flex: 1, fontFamily: "Outfit", fontSize: 38, fontWeight: 700, lineHeight: 1.15, color: INK }}>{row.title}</div>
              <div style={{ display: "flex", fontFamily: "Inter", fontSize: 27, fontWeight: 600, color: GREEN_DEEP, flexShrink: 0 }}>
                {`About ${fmt(row.entry!.count)} US postings`}
              </div>
            </div>
          ))}
          <div style={{ display: "flex", marginTop: 14, fontFamily: "Inter", fontSize: 23, fontWeight: 600, lineHeight: 1.4, color: MUTED }}>
            {`Each title lists teacher as a common background. Last 30 days, checked ${formatIsoDate(checkedAt)}.`}
          </div>
        </Card>
      }
      bottom={
        <>
          <CtaRow label="See all of them" beside="With job searches for each. Free." story={story} />
          <Fine text={countsFinePrint(checkedAt)} story={story} />
        </>
      }
    />
  );
};

const askYourAiConnector: AdRender = (format) => {
  const story = format === "story";
  const title = "Practice Manager";
  const entry = countAtLeast(title, POSTED_AS_MIN_POSTINGS);
  if (!entry) return null;
  return (
    <Frame
      story={story}
      top={
        <>
          <Brand />
          <Eyebrow text="Free connector for your AI assistant" />
          <Headline dark="Ask your AI" green="what your job is called now." size={story ? 92 : 84} />
        </>
      }
      card={
        <Card gap={22} padding={36}>
          <div
            style={{
              display: "flex",
              alignSelf: "flex-end",
              maxWidth: 760,
              fontFamily: "Inter",
              fontSize: 28,
              fontWeight: 600,
              lineHeight: 1.4,
              color: "#FFFFFF",
              background: INK,
              borderRadius: "26px 26px 6px 26px",
              padding: "20px 26px",
            }}
          >
            I ran a dental office for 9 years. What is that job called in postings now?
          </div>
          <div style={{ display: "flex", flexDirection: "column", gap: 12, border: `3px solid ${GREEN}`, background: GREEN_SOFT, borderRadius: 20, padding: 26 }}>
            <Chip text="Example answer" tone="green" />
            <div style={{ display: "flex", fontFamily: "Outfit", fontSize: 44, fontWeight: 700, color: INK }}>{title}</div>
            <div style={{ display: "flex", fontFamily: "Inter", fontSize: 26, fontWeight: 600, lineHeight: 1.4, color: GREEN_DEEP }}>
              {`About ${fmt(entry.count)} US postings, last 30 days (${formatIsoDate(entry.checkedAt)})`}
            </div>
          </div>
        </Card>
      }
      bottom={
        <>
          <CtaRow label="Add the connector" story={story} />
          <Fine text="Read-only. Titles and counts from our job-title catalog." story={story} />
        </>
      }
    />
  );
};

/** Ad id (brief section A) -> renderer. Ids are utm_content values and file names. */
export const AD_2026_12B_CREATIVES: Record<string, AdRender> = {
  "map-route-store-ops": mapRouteStoreOps,
  "map-route-csr-csm": mapRouteCsrCsm,
  "count-ops-manager": countOpsManager,
  "privacy-title-stays-yours": privacyTitleStaysYours,
  "offer-career-switch-99": offerCareerSwitch99,
  "voice-model-try-my-model": voiceModelTryMyModel,
  "model-lab-side-by-side": modelLabSideBySide,
  "teacher-careers-after": teacherCareersAfter,
  "ask-your-ai-connector": askYourAiConnector,
};

export const AD_2026_12B_IDS = Object.keys(AD_2026_12B_CREATIVES);

/** The image for one ad in one format, or null (unknown id, or a count under its floor). */
export function ad2026_12bElement(id: string, format: AdFormat): React.ReactElement | null {
  const render = AD_2026_12B_CREATIVES[id];
  return render ? render(format) : null;
}
