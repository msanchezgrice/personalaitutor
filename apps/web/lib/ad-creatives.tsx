import React from "react";
import type { AdLanding } from "./ad-landings";

/**
 * Ad images for the Model Lab launch campaign, rendered by /api/og/ad/[id]
 * with next/og so Meta can fetch them by URL. Feed ads are 1080x1350 (4:5),
 * story ads 1080x1920 (9:16). Copy matches lib/ad-landings.ts and makes no
 * claim the product can't back: lab models are tested against the base
 * model; Model Lab models are not published, and a results card (stored
 * side-by-sides) is shown only if the learner opts in. The separate voice
 * model, tuned in context, is shown publicly as "Try my model".
 */

export const AD_CREATIVE_SIZE = {
  feed: { width: 1080, height: 1350 },
  story: { width: 1080, height: 1920 },
} as const;

const INK = "#0F172A";
const MUTED = "#475569";
const GREEN = "#047857";
const GREEN_SOFT = "#ECFDF5";
const BORDER = "#E2E8F0";

function Brand() {
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 18 }}>
      <div
        style={{
          display: "flex",
          width: 48,
          height: 48,
          borderRadius: 12,
          background: "linear-gradient(135deg, #14B8A6, #10B981)",
        }}
      />
      <div style={{ display: "flex", fontSize: 34, fontWeight: 700, color: INK }}>My AI Skill Tutor</div>
    </div>
  );
}

function Eyebrow({ text }: { text: string }) {
  return (
    <div style={{ display: "flex", fontSize: 24, fontWeight: 700, letterSpacing: 2, color: GREEN, textTransform: "uppercase" }}>
      {text}
    </div>
  );
}

function Headline({ dark, green, size = 76 }: { dark: string; green?: string; size?: number }) {
  return (
    <div style={{ display: "flex", flexDirection: "column", fontSize: size, fontWeight: 800, lineHeight: 1.04, letterSpacing: -2 }}>
      <div style={{ display: "flex", color: INK }}>{dark}</div>
      {green ? <div style={{ display: "flex", color: GREEN }}>{green}</div> : null}
    </div>
  );
}

function Button({ label, wide }: { label: string; wide?: boolean }) {
  return (
    <div
      style={{
        display: "flex",
        justifyContent: "center",
        alignSelf: wide ? "stretch" : "flex-start",
        background: GREEN,
        color: "#FFFFFF",
        fontSize: 38,
        fontWeight: 700,
        padding: "26px 44px",
        borderRadius: 18,
      }}
    >
      {label}
    </div>
  );
}

function Fine({ text, center }: { text: string; center?: boolean }) {
  return (
    <div style={{ display: "flex", fontSize: 22, lineHeight: 1.4, color: MUTED, justifyContent: center ? "center" : "flex-start", textAlign: center ? "center" : "left" }}>
      {text}
    </div>
  );
}

function Card({ children, gap = 20 }: { children: React.ReactNode; gap?: number }) {
  return (
    <div
      style={{
        display: "flex",
        flexDirection: "column",
        gap,
        background: "#FFFFFF",
        border: `2px solid ${BORDER}`,
        borderRadius: 28,
        padding: 36,
      }}
    >
      {children}
    </div>
  );
}

function Compare({ prompt, base, tuned }: { prompt: string; base: string; tuned: string }) {
  return (
    <Card gap={22}>
      <div style={{ display: "flex", gap: 14, fontSize: 26, color: INK, background: "#F8FAFC", border: `2px solid ${BORDER}`, borderRadius: 14, padding: "18px 22px" }}>
        <div style={{ display: "flex", color: MUTED, fontWeight: 700, letterSpacing: 1 }}>PROMPT</div>
        <div style={{ display: "flex", fontWeight: 600 }}>{prompt}</div>
      </div>
      <div style={{ display: "flex", gap: 20 }}>
        <div style={{ display: "flex", flexDirection: "column", gap: 12, flex: 1, border: `2px solid ${BORDER}`, background: "#F8FAFC", borderRadius: 18, padding: 22 }}>
          <div style={{ display: "flex", fontSize: 20, fontWeight: 700, color: MUTED, letterSpacing: 1 }}>BASE MODEL</div>
          <div style={{ display: "flex", fontSize: 25, lineHeight: 1.4, color: MUTED }}>{base}</div>
        </div>
        <div style={{ display: "flex", flexDirection: "column", gap: 12, flex: 1, border: `3px solid #10B981`, background: GREEN_SOFT, borderRadius: 18, padding: 22 }}>
          <div style={{ display: "flex", fontSize: 20, fontWeight: 700, color: GREEN, letterSpacing: 1 }}>YOUR FINE-TUNED MODEL</div>
          <div style={{ display: "flex", fontSize: 25, lineHeight: 1.4, color: INK, fontWeight: 600 }}>{tuned}</div>
        </div>
      </div>
    </Card>
  );
}

function Steps({ items, highlight }: { items: string[]; highlight?: number }) {
  return (
    <Card gap={18}>
      {items.map((item, i) => (
        <div
          key={item}
          style={{
            display: "flex",
            alignItems: "center",
            gap: 22,
            fontSize: 32,
            fontWeight: 600,
            color: i === highlight ? GREEN : INK,
            background: i === highlight ? GREEN_SOFT : "#F8FAFC",
            border: `2px solid ${i === highlight ? "#10B981" : BORDER}`,
            borderRadius: 16,
            padding: "22px 26px",
          }}
        >
          <div style={{ display: "flex", fontSize: 40, fontWeight: 800, color: GREEN }}>{i + 1}</div>
          <div style={{ display: "flex" }}>{item}</div>
        </div>
      ))}
    </Card>
  );
}

const PRICE_LINE = "Included in the 90-Day Career Switch: $99 once for 90 days. No subscription.";

function Frame({ children, story }: { children: React.ReactNode; story?: boolean }) {
  return (
    <div
      style={{
        width: "100%",
        height: "100%",
        display: "flex",
        flexDirection: "column",
        justifyContent: "space-between",
        background: "linear-gradient(160deg, #F8FAFC 0%, #ECFDF5 100%)",
        padding: story ? "200px 72px 240px" : "72px",
        fontFamily: "sans-serif",
      }}
    >
      {children}
    </div>
  );
}

function Interview() {
  return (
    <Frame>
      <div style={{ display: "flex", flexDirection: "column", gap: 40 }}>
        <Brand />
        <div style={{ display: "flex", alignSelf: "flex-start", fontSize: 36, color: INK, background: "#FFFFFF", border: `2px solid ${BORDER}`, borderRadius: "28px 28px 28px 6px", padding: "24px 32px" }}>
          “Have you ever fine-tuned a model?”
        </div>
        <Headline dark="Next time, say yes." green="And show it." size={92} />
        <div style={{ display: "flex", fontSize: 34, lineHeight: 1.4, color: MUTED }}>
          Train a small open AI model on your own past work. Test it against the untuned base model. Keep the results to walk an interviewer through. No code.
        </div>
      </div>
      <div style={{ display: "flex", flexDirection: "column", gap: 24 }}>
        <Button label="Map my career free" />
        <Fine text={`Real LoRA fine-tuning. ${PRICE_LINE}`} />
      </div>
    </Frame>
  );
}

function BaseVsYours() {
  return (
    <Frame>
      <div style={{ display: "flex", flexDirection: "column", gap: 34 }}>
        <Brand />
        <Eyebrow text="Real fine-tuning · no code" />
        <Headline dark="Same prompt." green="One model learned from your work." size={70} />
        <Compare
          prompt="“Announce the new team calendar.”"
          base="“We are excited to announce an innovative new feature that will revolutionize…”"
          tuned="“Your team's calendars now live in one place. Open Schedule, click Team, done.”"
        />
      </div>
      <div style={{ display: "flex", flexDirection: "column", gap: 24 }}>
        <Button label="Get the 90-Day Career Switch" />
        <Fine text={`Illustrative example. ${PRICE_LINE}`} />
      </div>
    </Frame>
  );
}

function Marketers() {
  return (
    <Frame>
      <div style={{ display: "flex", flexDirection: "column", gap: 36 }}>
        <Brand />
        <Eyebrow text="For marketers" />
        <Headline dark="Your old campaign briefs" green="can train an AI model." size={78} />
        <div style={{ display: "flex", fontSize: 34, lineHeight: 1.4, color: MUTED }}>
          Turn them into a brief writer that sounds like you, and a résumé line you can explain in any interview.
        </div>
        <Steps items={["Upload past briefs", "Train an open model on them", "Compare it with the base model"]} highlight={1} />
      </div>
      <div style={{ display: "flex", flexDirection: "column", gap: 24 }}>
        <Button label="Map my career free" />
        <Fine text={PRICE_LINE} />
      </div>
    </Frame>
  );
}

function NotObsolete() {
  return (
    <Frame story>
      <div style={{ display: "flex", flexDirection: "column", gap: 44 }}>
        <Brand />
        <Eyebrow text="Unmapped, not obsolete" />
        <Headline dark="Your experience isn't obsolete." green="Train it into a model." size={96} />
        <div style={{ display: "flex", fontSize: 38, lineHeight: 1.4, color: MUTED }}>
          Fine-tune a small open model on your own past work. No code. Start with a free Career Map: it shows the job titles employers post for your work.
        </div>
      </div>
      <div style={{ display: "flex", flexDirection: "column", gap: 26 }}>
        <Button label="Map my career free" wide />
        <Fine text={PRICE_LINE} center />
      </div>
    </Frame>
  );
}

function ThreeSteps() {
  return (
    <Frame story>
      <div style={{ display: "flex", flexDirection: "column", gap: 44 }}>
        <Brand />
        <Eyebrow text="Model Lab" />
        <Headline dark="Fine-tune your first" green="AI model. No code." size={90} />
        <Steps items={["Upload samples of your past work", "Train an open model on them", "Compare it with the base model"]} highlight={1} />
      </div>
      <div style={{ display: "flex", flexDirection: "column", gap: 26 }}>
        <Button label="Get the 90-Day Career Switch" wide />
        <Fine text={PRICE_LINE} center />
      </div>
    </Frame>
  );
}

const CREATIVES: Record<string, () => React.ReactElement> = {
  interview: Interview,
  base_vs_yours: BaseVsYours,
  marketers: Marketers,
  not_obsolete: NotObsolete,
  three_steps: ThreeSteps,
};

export function adCreativeElement(landing: AdLanding): React.ReactElement | null {
  const render = CREATIVES[landing.id];
  return render ? render() : null;
}

export function adCreativeSize(landing: AdLanding) {
  return AD_CREATIVE_SIZE[landing.adFormat];
}

/** Public URL Meta fetches the image from. */
export function adCreativeUrl(siteUrl: string, landing: AdLanding) {
  return `${siteUrl.replace(/\/$/, "")}/api/og/ad/${landing.id}`;
}
