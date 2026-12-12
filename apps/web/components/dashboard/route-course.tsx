import { StudioPrint } from "../studio-print";
import Link from "next/link";
import type { CurriculumModuleContent } from "@aitutor/shared";
import type { CourseLevelView, CourseModuleView, CourseView } from "@/lib/course-model";
import { CourseStartButton, CourseTrackSuggestion, CourseTrackSwitch } from "@/components/dashboard/route-course-actions";
import styles from "@/components/dashboard/route-dashboard.module.css";

/**
 * Course pages (rebuild 2026-12-08): the four-level course for the learner's
 * track (/dashboard/course) and one module's lesson (/dashboard/course/<id>).
 */

const STATUS_LABELS: Record<CourseModuleView["status"], string> = {
  done: "Done",
  started: "In progress",
  not_started: "Not started",
};

function statusChipClass(status: CourseModuleView["status"]) {
  return status === "done" ? styles.chipLive : status === "started" ? styles.chipDraft : "";
}

function moduleActionLabel(module: CourseModuleView) {
  if (module.kind === "tutor") return module.status === "not_started" ? "Open lesson" : "Open";
  if (module.kind === "lab") return "Open the Model Lab";
  return module.status === "done" ? "Open" : "Start";
}

function LevelSection({ level, current }: { level: CourseLevelView; current: boolean }) {
  return (
    <section className={`${styles.level} ${styles.section}`} aria-labelledby={`course-level-${level.id}`} data-course-level={level.id}>
      <div className={styles.pieceHead}>
        <p className={styles.stepLabel}>Level {level.number}</p>
        <span className={`rm-chip ${level.doneCount === level.modules.length ? styles.chipLive : current ? styles.chipDraft : ""}`}>
          {level.doneCount} of {level.modules.length} done
        </span>
      </div>
      <h2 id={`course-level-${level.id}`} className="rm-h2">
        {level.title}
      </h2>
      <p className="rm-p">{level.summary}</p>
      <ol className={styles.modules}>
        {level.modules.map((module) => (
          <li key={module.id} className={styles.module} data-course-module={module.id} data-course-status={module.status}>
            <div className={styles.pieceHead}>
              <p className={styles.stepLabel}>{module.kind === "tutor" ? (module.minutes ? `About ${module.minutes} min` : "Module") : module.kind === "lab" ? "Model Lab" : "Proof Studio"}</p>
              <span className={`rm-chip ${statusChipClass(module.status)}`}>{STATUS_LABELS[module.status]}</span>
            </div>
            <div className={styles.moduleInfo}>
            <h3 className="rm-h4">
              {module.title}
            </h3>
            <p className="rm-small">{module.summary}</p></div>
            <div>
              <a href={module.href} aria-label={`${moduleActionLabel(module)} · ${module.title}`} className="rm-btn rm-btn--secondary rm-btn--sm">
                {moduleActionLabel(module)}
              </a>
            </div>
          </li>
        ))}
      </ol>
    </section>
  );
}

export function CourseOverview({
  course,
  trackOptions,
  suggestion,
}: {
  course: CourseView;
  trackOptions: Array<{ id: string; name: string }>;
  suggestion: { trackId: string; trackName: string; titleName: string } | null;
}) {
  const next = course.nextModule;
  const complete = !next;
  return (
    <div className={styles.page} data-testid="course-overview">
      <section className={styles.section} aria-labelledby="course-title">
        <div className={styles.courseHead}>
          <h1 id="course-title" className="rm-h1">Your course</h1>
          <CourseTrackSwitch current={course.careerPathId} options={trackOptions} />
        </div>
        <div className={styles.progress} data-testid="course-progress">
          <span>{course.doneCount} of {course.totalCount} modules done</span>
          <progress value={course.doneCount} max={course.totalCount} aria-label="Course progress" />
        </div>
        {suggestion ? <CourseTrackSuggestion {...suggestion} /> : null}
      </section>

      <section className={`${styles.section} ${styles.next}`} aria-labelledby="course-next" data-testid="course-next">
        <StudioPrint kind="course" />
        <p className={styles.stepLabel}>{complete ? "Course complete" : `Level ${course.currentLevel} · Up next`}</p>
        <h2 id="course-next" className="rm-h2">
          {complete ? "You've finished every module" : next.title}
        </h2>
        <p className="rm-p">
          {complete
            ? "Every level is done. Keep your proof site and build log current, and retrain your model when your writing changes."
            : next.summary}
        </p>
        {!complete ? (
          <div className={styles.actions}>
            <a href={next.href} className="rm-btn rm-btn--primary rm-btn--sm" data-testid="course-next-open">
              {next.kind === "tutor" ? (next.status === "started" ? "Continue" : "Open lesson") : "Open"}
            </a>
          </div>
        ) : null}
      </section>

      <nav className={styles.levelRail} aria-label="Course levels">
        {course.levels.map((level) => (
          <a key={level.id} href={`#course-level-${level.id}`} aria-current={level.number === course.currentLevel && !complete ? "step" : undefined}>
            <span>{level.number}</span> {level.title}
          </a>
        ))}
      </nav>
      {course.levels.map((level) => (
        <LevelSection key={level.id} level={level} current={level.number === course.currentLevel} />
      ))}
    </div>
  );
}

export function CourseModuleLesson({
  module,
  levelLabel,
  status,
  trackNote,
  nextHref,
}: {
  module: CurriculumModuleContent;
  levelLabel: string;
  status: CourseModuleView["status"];
  /** Shown when the module belongs to a different track than the learner's. */
  trackNote: string | null;
  nextHref: string | null;
}) {
  const startLabel = status === "done" ? "Open it again" : status === "started" ? "Continue in your workbench" : "Start this module";
  return (
    <div className={`${styles.page} ${styles.lesson}`} data-testid="course-module" data-course-module={module.id}>
      <section className={styles.section} aria-labelledby="course-module-title">
        <p className="rm-small">
          <Link href="/dashboard/course" prefetch={false}>Your course</Link> / {levelLabel}
        </p>
        <h1 id="course-module-title" className="rm-h1" style={{ fontSize: "clamp(1.8rem, 4vw, 2.8rem)" }}>
          {module.title}
        </h1>
        <p className="rm-lede">{module.summary}</p>
        <div className={styles.chips}>
          <span className={`rm-chip ${statusChipClass(status)}`}>{STATUS_LABELS[status]}</span>
          <span className="rm-chip">About {module.minutes} min</span>
          {module.skills.map((skill) => (
            <span key={skill} className="rm-chip">
              {skill}
            </span>
          ))}
        </div>
        <nav className={styles.lessonLinks} aria-label="Lesson sections">
          <a href="#course-lesson">Read the lesson</a>
          <a href="#course-example">See an example</a>
          <a href="#course-playbook">Build the project →</a>
        </nav>
        {trackNote ? <p className="rm-small">{trackNote}</p> : null}
      </section>

      <section className={`rm-card ${styles.section}`} aria-labelledby="course-lesson">
        <p className={styles.stepLabel}>Read first, about 5 min</p>
        <h2 id="course-lesson" className="rm-h2">
          The idea
        </h2>
        {module.lesson.idea.map((paragraph, index) => (
          <p key={index} className="rm-p">
            {paragraph}
          </p>
        ))}
        <h3 className="rm-h4" style={{ fontSize: "1.05rem" }}>
          Terms
        </h3>
        <dl style={{ margin: 0, display: "grid", gap: 8 }}>
          {module.lesson.terms.map((entry) => (
            <div key={entry.term}>
              <dt style={{ fontWeight: 600 }}>{entry.term}</dt>
              <dd className="rm-small" style={{ margin: 0 }}>
                {entry.meaning}
              </dd>
            </div>
          ))}
        </dl>
        <aside className={styles.workedExample}>
          <h3 id="course-example" className="rm-h3">A worked example</h3>
          <p className="rm-p">{module.lesson.example}</p>
        </aside>
        <h3 className="rm-h4" style={{ fontSize: "1.05rem" }}>
          Mistakes to avoid
        </h3>
        <ul className={styles.list}>
          {module.lesson.mistakes.map((mistake) => (
            <li key={mistake} className="rm-small">
              {mistake}
            </li>
          ))}
        </ul>
      </section>

      <section className={`rm-card rm-card--accent ${styles.section}`} aria-labelledby="course-playbook">
        <p className={styles.stepLabel}>Then do it, with your tutor</p>
        <h2 id="course-playbook" className="rm-h2">
          What you'll build
        </h2>
        <p className="rm-p">{module.playbook.why}</p>
        <p className="rm-p">
          <strong>By the end of this lesson</strong><br /> {module.playbook.expectedOutput}
        </p>
        <h3 className="rm-h4" style={{ fontSize: "1.05rem" }}>
          The steps
        </h3>
        <ol className={styles.playbookSteps}>
          {module.playbook.steps.map((step, index) => (
            <li key={index} className="rm-small">
              {step}
            </li>
          ))}
        </ol>
        <h3 className="rm-h4" style={{ fontSize: "1.05rem" }}>
          Your proof
        </h3>
        <ul className={styles.list}>
          {module.playbook.proofChecklist.map((item) => (
            <li key={item} className="rm-small">
              {item}
            </li>
          ))}
        </ul>
        <p className="rm-small">
          Your tutor will walk you through these steps in your workbench. Use a fictional example if your work is confidential.
        </p>
        <div className={styles.actions}>
          <CourseStartButton moduleId={module.id} label={startLabel} testId="course-module-start" />
          <a
            href={`/dashboard/chat?module=${encodeURIComponent(module.id)}`}
            className="rm-btn rm-btn--secondary rm-btn--sm"
            data-testid="course-module-ask-tutor"
          >
            Ask your tutor about this lesson
          </a>
          {nextHref ? (
            <a href={nextHref} className="rm-btn rm-btn--secondary rm-btn--sm">
              Next module
            </a>
          ) : null}
        </div>
      </section>
    </div>
  );
}
