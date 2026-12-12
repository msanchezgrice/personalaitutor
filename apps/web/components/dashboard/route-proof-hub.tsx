import { StudioPrint } from "../studio-print";
import { VOICE_MODEL_METHOD_LABEL } from "@aitutor/shared";
import Link from "next/link";
import type { Route } from "next";
import { RouteCopyLink } from "@/components/dashboard/route-copy-link";
import {
  PROOF_PIECES,
  PROOF_PIECE_STATE_LABELS,
  proofPieceButtonLabel,
  type ProofStatuses,
} from "@/components/dashboard/route-pieces";
import styles from "@/components/dashboard/route-dashboard.module.css";

/**
 * Proof Studio hub (/dashboard/proof): one card per proof piece with its live
 * status, the learner's public page and, when no career map is linked yet, a
 * nudge to draw one first. A piece whose status failed to load shows
 * "Status unavailable" and still links into its editor.
 */

export type ProofStudioHubProps = {
  statuses: ProofStatuses;
  /** Absolute public page URL when the profile is published, otherwise null. */
  publicUrl: string | null;
  /** "none" shows the career map nudge; "error" hides it (we do not know). */
  mapState: "ok" | "none" | "error";
  /** New title from the map, when there is one. */
  newTitle?: string | null;
  /** Model lab card: latest run state, or null to hide the card (lab off or not loaded). */
  lab?: ProofStudioLabSummary | null;
};

export type ProofStudioLabSummary = {
  /** "none" = no run yet. */
  state: "none" | "running" | "ready" | "failed";
  runCount: number;
};

const LAB_STATE_LABELS: Record<ProofStudioLabSummary["state"], string> = {
  none: "Not started",
  running: "Training",
  ready: "Model ready",
  failed: "Last run failed",
};

export function ProofStudioHub({ statuses, publicUrl, mapState, newTitle = null, lab = null }: ProofStudioHubProps) {
  return (
    <div className={styles.page} data-testid="proof-studio-hub">
      <section className={styles.section} aria-labelledby="proof-studio-title">
        <h1 id="proof-studio-title" className="rm-h1" style={{ fontSize: "clamp(2rem, 4.4vw, 3.25rem)" }}>
          Proof Studio
        </h1>
        <p className="rm-lede">
          Build a portfolio for {newTitle ? <strong>{newTitle}</strong> : "your next role"}. Start with a website and add samples of your work when you’re ready.
        </p>
      </section>

      {mapState === "none" ? (
        <section className={`rm-card rm-card--accent ${styles.section}`} data-testid="proof-studio-map-nudge" aria-labelledby="proof-studio-nudge">
          <h2 id="proof-studio-nudge" className="rm-h4">
            Start with your career map
          </h2>
          <p className="rm-p">
            Your map picks the title your site leads with, the writing your model learns from and the first post for your log. Draw it first and every piece starts from it.
          </p>
          <div className={styles.actions}>
            <a href="/map" className="rm-btn rm-btn--primary rm-btn--sm">
              Draw your career map
            </a>
          </div>
        </section>
      ) : null}

      <section aria-label="Proof pieces">
        <ol className={styles.cards} style={{ listStyle: "none", margin: 0, padding: 0 }}>
          {PROOF_PIECES.map((piece) => {
            const status = statuses[piece.key];
            const chipClass = !status
              ? styles.chipUnavailable
              : status.state === "live"
                ? styles.chipLive
                : status.state === "draft"
                  ? styles.chipDraft
                  : "";
            return (
              <li key={piece.key} className={`rm-card ${styles.pieceCard}`} data-proof-piece={piece.key} data-proof-state={status?.state ?? "unavailable"}>
                <div className={styles.pieceHead}>
                  <p className={styles.stepLabel}>Step {piece.step}</p>
                  <span className={`rm-chip ${chipClass}`}>{status ? PROOF_PIECE_STATE_LABELS[status.state] : "Status unavailable"}</span>
                </div>
                <StudioPrint kind={piece.key} />
                <h2 className="rm-h3">{piece.label}</h2>
                <p className="rm-p">{piece.description}</p>
                {piece.key === "model" ? <p className="rm-small">Method: {VOICE_MODEL_METHOD_LABEL}. It is not a fine-tuned model.</p> : null}
                <p className="rm-small" style={{ color: "var(--rm-ink)" }}>
                  {status ? status.summary : "We couldn't load this right now. You can still open it."}
                </p>
                <div>
                  <Link href={piece.href as Route} prefetch={false} className="rm-btn rm-btn--primary rm-btn--sm" data-testid={`proof-studio-open-${piece.key}`}>
                    {proofPieceButtonLabel(piece, status)}
                  </Link>
                </div>
              </li>
            );
          })}
        </ol>
      </section>

      {lab ? (
        <section className={`rm-card ${styles.section}`} data-testid="proof-studio-lab" aria-labelledby="proof-studio-lab-title">
          <div className={styles.pieceHead}>
            <p className={styles.stepLabel}>Go further</p>
            <span className={`rm-chip ${lab.state === "ready" ? styles.chipLive : lab.state === "running" ? styles.chipDraft : ""}`}>
              {LAB_STATE_LABELS[lab.state]}
            </span>
          </div>
          <h2 id="proof-studio-lab-title" className="rm-h4">
            Model lab: fine-tune a real model
          </h2>
          <p className="rm-p">
            Your voice model is tuned in context. In the lab you train a small open model on the same samples with LoRA, watch its loss fall, then test it against the untouched base model. Five short modules explain each step.
          </p>
          <div className={styles.actions}>
            <Link href="/dashboard/proof/lab" prefetch={false} className="rm-btn rm-btn--primary rm-btn--sm" data-testid="proof-studio-open-lab">
              {lab.state === "none" ? "Open the model lab" : lab.state === "ready" ? "Test your model" : "Open the model lab"}
            </Link>
          </div>
        </section>
      ) : null}

      <section className={`rm-card ${styles.section}`} aria-labelledby="proof-studio-public">
        <h2 id="proof-studio-public" className="rm-h4">
          Your public page
        </h2>
        {publicUrl ? (
          <div className={styles.urlBox}>
            <span className="rm-chip rm-chip--green">Published</span>
            <a href={publicUrl} className={styles.url} data-testid="proof-studio-public-url">
              {publicUrl}
            </a>
            <RouteCopyLink value={publicUrl} testId="proof-studio-copy-url" />
          </div>
        ) : (
          <>
            <p className="rm-p">
              <span className="rm-chip" style={{ marginRight: 10 }}>Not published</span>
              Your page is private until you publish it. Publish it from your site once it says what you want a stranger to read.
            </p>
            <div>
              <Link href="/dashboard/proof/site" prefetch={false} className="rm-btn rm-btn--secondary rm-btn--sm">
                Go to your site
              </Link>
            </div>
          </>
        )}
      </section>
    </div>
  );
}
