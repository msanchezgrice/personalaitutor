import React, { type CSSProperties, type ReactNode } from "react";
import { SiteCopyButton } from "@/components/proof/site-copy-button";
import { ProofThemeRoot } from "@/components/proof/proof-theme-root";
import { BRAND_NAME } from "@/lib/site";
import { dedupeToolNames } from "@/lib/proof/tool-names";
import type { ProofWebsiteCaseStudy, ProofWebsiteTheme } from "@/lib/proof/website-config";
import { SITE_IMAGE_HEIGHT, SITE_IMAGE_WIDTH, type SiteImage } from "@/lib/proof/site-image";
import {
  DEFAULT_SITE_ACCENT,
  DEFAULT_SITE_STYLE,
  isSiteAccent,
  isSiteStyle,
  siteStyleFromLegacyTheme,
  siteStyleVars,
  type SiteAccent,
  type SiteStyle,
} from "@/lib/proof/site-style";
import styles from "./site-page.module.css";

/**
 * The public proof page at /u/{handle}: one component tree for real learners
 * (with or without a proof site), the example profiles and the /u/demo
 * showcase. The look comes from the person's site style and accent
 * (lib/proof/site-style.ts); the content structure is the same for all six.
 *
 * Content, in order: name and the posted title they are going for, a lede in
 * their own words, a facts strip, things they built, checked skills, the
 * sections other workstreams own (live tool, sandbox app, badges, voice
 * model, Model Lab), the build log, a plain "working on next" and tools line,
 * then contact, the checking statement and one small credit line.
 *
 * Every section with nothing in it is left out, and no stat is ever shown as
 * zero. The before -> now mapping from the Career Map (`translations`) is the
 * learner's private cheat sheet: it is carried in the data for the editor but
 * never rendered here.
 */

export type ProofSiteBuiltStep = { label: string; href?: string | null; highlight?: boolean };

export type ProofSiteBuiltItem = {
  title: string;
  description: string;
  /** Where a stranger opens the work. Null: no "Open it" button. */
  href: string | null;
  steps: ProofSiteBuiltStep[];
  /** The steps are a sequence ("Brief, then drafts, then review") rather than files. */
  flow?: boolean;
  /** Small line under the description, e.g. "Checked Dec 2". */
  meta?: string;
};

export type ProofPageFact = { label: string; value: string };
export type ProofPageSkill = { name: string; status: "checked" | "built" };
export type ProofPageLogEntry = { date: string; title: string; href?: string | null };
export type ProofPageLink = { label: string; href: string };

export type ProofSitePageData = {
  handle: string;
  name: string;
  /** The posted job title they are going for. */
  newTitle: string;
  /** Their own words, e.g. "QA Lead at a mobile studio, 2017 to 2025". Shown as plain history. */
  previousRole: string | null;
  tagline: string;
  bio: string;
  /** Private cheat sheet (stored on the proof site). Never rendered on the public page. */
  translations: Array<{ before: string; now: string }>;
  contactEmail: string | null;
  linkedinUrl: string | null;
  built: ProofSiteBuiltItem[];
  facts?: ProofPageFact[];
  skills?: ProofPageSkill[];
  buildLog?: ProofPageLogEntry[];
  /** Other links (website, GitHub, X) as secondary buttons. */
  links?: ProofPageLink[];
  /** Tool names, already cleaned (see cleanToolNames). */
  tools?: string[];
  /** Planned or unfinished projects: one plain line, never portfolio. */
  workingOnNext?: string[];
};

export type ProofSitePageVariant = "public" | "preview" | "example";

/** Website Builder design layered on top of the page data (see lib/proof/website-config.ts). */
export type ProofSitePageWebsite = {
  /** Older theme field: only used to pick a style when none was saved. */
  theme?: ProofWebsiteTheme;
  style?: SiteStyle;
  accent?: SiteAccent;
  /** Big positioning line in the hero. Empty = not shown. */
  heroHeadline?: string;
  /** Generated cover picture shown at the top of the hero. Already checked by the config normalizer. */
  coverImage?: SiteImage | null;
  caseStudies?: ProofWebsiteCaseStudy[];
  /** Kept for older callers; the mapping is never shown publicly. */
  showTranslations?: boolean;
};

export function initialsFor(name: string): string {
  const parts = name
    .trim()
    .split(/\s+/)
    .filter((part) => /[\p{L}\p{N}]/u.test(part));
  if (!parts.length) return "?";
  const first = Array.from(parts[0])[0] ?? "";
  const last = parts.length > 1 ? (Array.from(parts[parts.length - 1])[0] ?? "") : "";
  return `${first}${last}`.toUpperCase();
}

export function firstNameOf(name: string): string {
  return name.trim().split(/\s+/)[0] || name.trim();
}

/** "Senior Marketing Manager at Kiteborne Games, 2018 to 2025" -> "Senior Marketing Manager". */
export function routeFromTitle(previousRole: string | null): string | null {
  const value = previousRole?.trim();
  if (!value) return null;
  const head = value.split(/\s+(?:at|@)\s+|,\s+|\s+[|·–—]\s+/i)[0]?.trim();
  return head || value;
}

/**
 * Tool names typed by the learner, as a clean list: trimmed, without junk
 * entries (no run of 2+ letters or digits, or 3+ punctuation characters,
 * like "l;asdkas;l;lqs"), and de-duplicated by dedupeToolNames ("OpenAI API,
 * OpenAI, LLMs" reads "OpenAI API").
 */
export function cleanToolNames(tools: ReadonlyArray<unknown> | null | undefined): string[] {
  const out: string[] = [];
  const seen = new Set<string>();
  for (const raw of tools ?? []) {
    if (typeof raw !== "string") continue;
    const value = raw.replace(/\s+/g, " ").trim();
    if (!value || value.length > 60) continue;
    if (!/[\p{L}\p{N}]{2,}/u.test(value)) continue;
    const punctuation = value.match(/[\p{P}\p{S}]/gu)?.length ?? 0;
    if (punctuation >= 3) continue;
    const key = value.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(value);
  }
  return dedupeToolNames(out);
}

function endWithPeriod(text: string) {
  const value = text.trim();
  return /[.!?]$/.test(value) ? value : `${value}.`;
}

/** Resolves the style and accent: explicit props, then the saved design, then an older theme, then the defaults. */
export function resolveSiteLook(input: { style?: unknown; accent?: unknown; website?: ProofSitePageWebsite }): { style: SiteStyle; accent: SiteAccent } {
  const legacy = siteStyleFromLegacyTheme(input.website?.theme);
  const style = isSiteStyle(input.style)
    ? input.style
    : isSiteStyle(input.website?.style)
      ? input.website.style
      : (legacy?.style ?? DEFAULT_SITE_STYLE);
  const accent = isSiteAccent(input.accent)
    ? input.accent
    : isSiteAccent(input.website?.accent)
      ? input.website.accent
      : isSiteStyle(input.website?.style)
        ? DEFAULT_SITE_ACCENT
        : (legacy?.accent ?? DEFAULT_SITE_ACCENT);
  return { style, accent };
}

function Section({ id, title, children, testId }: { id: string; title: string; children: ReactNode; testId?: string }) {
  return (
    <section className={styles.section} aria-labelledby={id} data-testid={testId}>
      <div className={styles.wrap}>
        <h2 id={id} className={styles.h2}>
          {title}
        </h2>
        {children}
      </div>
    </section>
  );
}

function BuiltMeta({ item }: { item: ProofSiteBuiltItem }) {
  const linked = item.steps.filter((step) => step.href);
  if (item.meta || (!item.flow && linked.length)) {
    return (
      <p className={styles.rowMeta}>
        {item.meta ? <span>{item.meta}</span> : null}
        {item.meta && !item.flow && linked.length ? <span aria-hidden="true"> · </span> : null}
        {!item.flow && linked.length ? (
          <span>
            {linked.map((step, index) => (
              <React.Fragment key={`${step.label}-${index}`}>
                {index > 0 ? ", " : ""}
                <a href={step.href ?? undefined} target="_blank" rel="noreferrer">
                  {step.label}
                </a>
              </React.Fragment>
            ))}
          </span>
        ) : null}
      </p>
    );
  }
  if (item.flow && item.steps.length) {
    return <p className={styles.rowMeta}>How it works: {item.steps.map((step) => step.label).join(", then ")}.</p>;
  }
  return null;
}

function BuiltSection({ items }: { items: ProofSiteBuiltItem[] }) {
  return (
    <Section id="proof-site-built" title="Things I built" testId="proof-site-built">
      <ul className={styles.rows}>
        {items.map((item, index) => (
          <li key={`${item.title}-${index}`} className={styles.row}>
            <div className={styles.rowText}>
              <h3 className={styles.rowTitle}>{item.title}</h3>
              {item.description ? <p className={styles.rowDesc}>{item.description}</p> : null}
              <BuiltMeta item={item} />
            </div>
            {item.href ? (
              <a className={`${styles.buttonSecondary} ${styles.rowAction}`} href={item.href} aria-label={`Open ${item.title}`}>
                Open it
              </a>
            ) : null}
          </li>
        ))}
      </ul>
    </Section>
  );
}

function CaseStudies({ studies }: { studies: ProofWebsiteCaseStudy[] }) {
  return (
    <Section id="proof-site-case-studies" title="Case studies" testId="proof-site-case-studies">
      <ul className={styles.rows}>
        {studies.map((study) => (
          <li key={study.id} className={study.image ? `${styles.row} ${styles.caseRow}` : styles.row}>
            {study.image ? (
              <img
                className={styles.caseImage}
                src={study.image.url}
                alt={study.image.alt}
                width={SITE_IMAGE_WIDTH}
                height={SITE_IMAGE_HEIGHT}
                loading="lazy"
                decoding="async"
                data-testid="proof-site-case-image"
              />
            ) : null}
            <div className={styles.rowText}>
              <h3 className={styles.rowTitle}>{study.title}</h3>
              {study.context ? <p className={styles.rowDesc}>{study.context}</p> : null}
              {study.approach ? <p className={styles.rowDesc}>{study.approach}</p> : null}
              {study.outcome ? <p className={styles.rowDesc}>{study.outcome}</p> : null}
              {study.metric ? <p className={styles.rowMeta}>{study.metric}</p> : null}
            </div>
          </li>
        ))}
      </ul>
    </Section>
  );
}

function SkillsSection({ skills }: { skills: ProofPageSkill[] }) {
  return (
    <Section id="proof-site-skills" title="Skills" testId="proof-site-skills">
      <ul className={styles.rows}>
        {skills.map((skill) => (
          <li key={skill.name} className={styles.row}>
            <span className={styles.rowTitle}>{skill.name}</span>
            <span className={styles.skillStatus}>{skill.status === "checked" ? "Checked in a tutor session" : "Built"}</span>
          </li>
        ))}
      </ul>
    </Section>
  );
}

/** The build log list: date column and title, newest first. Used for real posts and the static examples. */
export function ProofBuildLog({ entries, displayName, headingId = "build-log" }: { entries: ProofPageLogEntry[]; displayName: string; headingId?: string }) {
  if (!entries.length) return null;
  return (
    <section className={styles.section} aria-labelledby={headingId} data-testid="profile-build-log">
      <div className={styles.wrap}>
        <h2 id={headingId} className={styles.h2}>
          Build log
          <span className="rm-sr-only"> by {displayName}</span>
        </h2>
        <ul className={styles.rows}>
          {entries.map((entry, index) => (
            <li key={`${entry.title}-${index}`} className={styles.logItem}>
              {entry.href ? (
                <a className={styles.logRow} href={entry.href}>
                  <span className={styles.logDate}>{entry.date}</span>
                  <span className={styles.logTitle}>{entry.title}</span>
                </a>
              ) : (
                <div className={styles.logRow}>
                  <span className={styles.logDate}>{entry.date}</span>
                  <span className={styles.logTitle}>{entry.title}</span>
                </div>
              )}
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

export function checkingStatement(firstName: string, variant: ProofSitePageVariant): string {
  return variant === "example"
    ? `On a real page, skills and projects are checked by ${BRAND_NAME} against work the person submitted, not self-reported.`
    : `Skills and projects on this page are checked by ${BRAND_NAME} against work ${firstName} submitted, not self-reported.`;
}

export function ProofSitePage({
  data,
  variant,
  style,
  accent,
  interactiveToolSection,
  sandboxSection,
  verifiedBadgesSection,
  voiceSection,
  modelLabSection,
  buildLogSection,
  footerNote,
  website,
  themeSwitcher = false,
  hideTopbar = false,
  fontClassName,
  previewEditHref = "/dashboard/proof/site",
  mapCtaTestId = "cta-map-career-proof-footer",
}: {
  data: ProofSitePageData;
  variant: ProofSitePageVariant;
  /** Site style; falls back to the saved design, then Plain. */
  style?: SiteStyle;
  accent?: SiteAccent;
  /** Optional Website Builder design: hero headline, case studies, style. */
  website?: ProofSitePageWebsite;
  /** Let visitors flip between the six styles (public demo showcase). */
  themeSwitcher?: boolean;
  /** Builder preview only: skip the private-preview notice. */
  hideTopbar?: boolean;
  /** next/font variable classes (public route only). */
  fontClassName?: string;
  /** Where the private-preview notice sends the owner. */
  previewEditHref?: string;
  /** Analytics test id on the footer "Map your own career" link. */
  mapCtaTestId?: string;
  interactiveToolSection?: ReactNode;
  sandboxSection?: ReactNode;
  verifiedBadgesSection?: ReactNode;
  voiceSection?: ReactNode;
  /** Opt-in Model Lab card(s); rendered after the voice model. */
  modelLabSection?: ReactNode;
  /** Real build log (server component). Falls back to `data.buildLog`. */
  buildLogSection?: ReactNode;
  footerNote: string;
}) {
  const look = resolveSiteLook({ style, accent, website });
  const firstName = firstNameOf(data.name);
  const lede = [data.tagline.trim(), data.previousRole?.trim() ? `Previously ${endWithPeriod(data.previousRole)}` : ""].filter(Boolean).join(" ");
  const heroHeadline = website?.heroHeadline?.trim() ?? "";
  const coverImage = website?.coverImage?.url ? website.coverImage : null;
  const caseStudies = website?.caseStudies ?? [];
  const facts = (data.facts ?? []).filter((fact) => fact.label.trim() && fact.value.trim() && !/^0\b/.test(fact.value.trim()));
  const skills = data.skills ?? [];
  const tools = cleanToolNames(data.tools);
  const workingOnNext = (data.workingOnNext ?? []).map((entry) => entry.trim()).filter(Boolean);
  const links = data.links ?? [];

  const content = (
    <>
      {variant === "preview" && !hideTopbar ? (
        <div className={styles.notice}>
          <div className={styles.wrap}>
            <p className={styles.noticeText}>
              Private preview. Only you can see this page until you publish it. <a href={previewEditHref}>Edit and publish</a>
            </p>
          </div>
        </div>
      ) : null}

      <main>
        <header className={styles.hero} aria-labelledby="proof-site-name">
          <div className={styles.wrap}>
            {variant === "example" ? (
              <p className={styles.exampleLabel} data-testid="example-profile-label">
                Example profile. {data.name} is a fictional person.
              </p>
            ) : null}
            {coverImage ? (
              <img
                className={styles.cover}
                src={coverImage.url}
                alt={coverImage.alt}
                width={SITE_IMAGE_WIDTH}
                height={SITE_IMAGE_HEIGHT}
                decoding="async"
                fetchPriority="high"
                data-testid="proof-site-cover-image"
              />
            ) : null}
            <div className={styles.identity}>
              <div className={styles.avatar} aria-hidden="true">
                {initialsFor(data.name)}
              </div>
              <div className={styles.names}>
                <h1 id="proof-site-name" className={styles.name}>
                  {data.name}
                </h1>
                <p className={styles.title} data-testid="proof-site-title">
                  {data.newTitle}
                </p>
              </div>
            </div>
            {heroHeadline ? (
              <p className={styles.headline} data-testid="proof-site-hero-headline">
                {heroHeadline}
              </p>
            ) : null}
            {lede ? <p className={styles.lede}>{lede}</p> : null}
            {data.bio.trim() ? <p className={styles.bio}>{data.bio}</p> : null}
            {data.contactEmail || data.linkedinUrl || links.length ? (
              <div className={styles.actions}>
                {data.contactEmail ? (
                  <a href="#contact" className={styles.button} data-testid="proof-site-contact">
                    Contact {firstName}
                  </a>
                ) : null}
                {data.linkedinUrl ? (
                  <a href={data.linkedinUrl} target="_blank" rel="noreferrer me" className={styles.buttonSecondary}>
                    LinkedIn
                  </a>
                ) : null}
                {links.map((link) => (
                  <a key={link.href} href={link.href} target="_blank" rel="noreferrer me" className={styles.buttonSecondary}>
                    {link.label}
                  </a>
                ))}
              </div>
            ) : null}
          </div>
        </header>

        {facts.length ? (
          <div className={styles.wrap}>
            <dl className={styles.facts} data-testid="proof-site-facts">
              {facts.map((fact) => (
                <div key={fact.label}>
                  <dt>{fact.label}</dt>
                  <dd>{fact.value}</dd>
                </div>
              ))}
            </dl>
          </div>
        ) : null}

        {data.built.length ? <BuiltSection items={data.built} /> : null}
        {caseStudies.length ? <CaseStudies studies={caseStudies} /> : null}
        {skills.length ? <SkillsSection skills={skills} /> : null}

        {interactiveToolSection}
        {sandboxSection}
        {verifiedBadgesSection}
        {voiceSection}
        {modelLabSection}
        {buildLogSection ?? (data.buildLog?.length ? <ProofBuildLog entries={data.buildLog} displayName={data.name} /> : null)}

        {workingOnNext.length || tools.length ? (
          <section className={styles.notes} aria-label={`More about ${firstName}`}>
            <div className={styles.wrap}>
              {workingOnNext.length ? (
                <p className={styles.noteLine} data-testid="proof-site-next">
                  <span className={styles.noteLabel}>Working on next:</span> {workingOnNext.join(", ")}.
                </p>
              ) : null}
              {tools.length ? (
                <p className={styles.noteLine} data-testid="proof-site-tools">
                  <span className={styles.noteLabel}>Tools I use:</span> {tools.join(", ")}.
                </p>
              ) : null}
            </div>
          </section>
        ) : null}
      </main>

      <footer id="contact" className={styles.footer}>
        <div className={styles.wrap}>
          {data.contactEmail ? (
            <div className={styles.contact} data-testid="proof-site-contact-email">
              <span className={styles.contactLabel}>Email {firstName}</span>
              <a href={`mailto:${data.contactEmail}`} className={styles.contactAddress}>
                {data.contactEmail}
              </a>
              <SiteCopyButton value={data.contactEmail} label="Copy address" testId="proof-site-copy-email" className={styles.buttonSecondary} />
            </div>
          ) : null}
          <p className={styles.statement} data-testid="proof-site-checking">
            {checkingStatement(firstName, variant)}
          </p>
          {footerNote.trim() ? <p className={styles.footerNote}>{footerNote}</p> : null}
          <p className={styles.credit}>
            <a href="/" data-testid="proof-site-credit">
              Made with {BRAND_NAME}
            </a>
            <a href="/map" data-testid={mapCtaTestId} data-agent-action="start-career-map">
              Map your own career
            </a>
          </p>
        </div>
      </footer>
    </>
  );

  const className = [`rm ${styles.page}`, fontClassName].filter(Boolean).join(" ");
  if (themeSwitcher) {
    return (
      <ProofThemeRoot initialStyle={look.style} accent={look.accent} className={className} variant={variant}>
        {content}
      </ProofThemeRoot>
    );
  }
  return (
    <div
      className={className}
      style={siteStyleVars(look.style, look.accent) as CSSProperties}
      data-testid="proof-site-page"
      data-variant={variant}
      data-site-style={look.style}
      data-site-accent={look.accent}
    >
      {content}
    </div>
  );
}
