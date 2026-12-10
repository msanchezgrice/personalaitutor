import React from "react";
import { modelDisplayLabel } from "@/lib/model-display";
import { lossCurvePoints } from "@/lib/model-lab/modules";
import { formatModelLabLoss, toModelLabPublicCard, type ModelLabPublicCard } from "@/lib/model-lab/public";
import { listPublicModelLabRuns } from "@/lib/model-lab/store";
import { getVoiceModelForOwner } from "@/lib/voice-model/store";
import styles from "./model-lab-card.module.css";

/**
 * "Model I fine-tuned" on the public proof page (/u/{handle}). Server
 * component: loads the finished Model Lab runs the learner chose to show
 * (opt-in per run, off by default) with the compares they pinned, and renders
 * one card per run from stored numbers only. Returns null when nothing is
 * shown or the store is unavailable, so the page leaves the section out.
 */
export async function ProfileModelLabSection(props: { learnerProfileId: string; handle: string; displayName: string }) {
  let cards: ModelLabPublicCard[] = [];
  try {
    const shown = await listPublicModelLabRuns(props.learnerProfileId);
    const built = await Promise.all(
      shown.map(async ({ run, pinnedCompares }) => {
        const model = await getVoiceModelForOwner({ id: run.voiceModelId, learnerProfileId: props.learnerProfileId }).catch(
          () => null,
        );
        return toModelLabPublicCard({ run, sampleType: model?.sampleType ?? null, pinnedCompares });
      }),
    );
    cards = built.filter((card): card is ModelLabPublicCard => card !== null);
  } catch {
    return null;
  }
  if (cards.length === 0) return null;
  return <ModelLabPublicSectionView cards={cards} displayName={props.displayName} />;
}

function LossCurveSmall({ card }: { card: ModelLabPublicCard }) {
  const width = 320;
  const height = 110;
  const points = lossCurvePoints(card.losses, width, height);
  if (!points || !card.loss) return null;
  const first = formatModelLabLoss(card.loss.first);
  const final = formatModelLabLoss(card.loss.final);
  return (
    <figure className={styles.chart}>
      <svg viewBox={`0 0 ${width} ${height}`} role="img" aria-label={`Training loss went from ${first} to ${final}`}>
        <line x1="8" y1={height - 8} x2={width - 8} y2={height - 8} className={styles.axis} />
        <polyline points={points} className={styles.curve} />
      </svg>
      <figcaption className="rm-small">
        Training loss, first reported step to last: {first} to {final}.
      </figcaption>
    </figure>
  );
}

/** Pure view, exported for tests. */
export function ModelLabPublicSectionView({ cards, displayName }: { cards: ModelLabPublicCard[]; displayName: string }) {
  if (cards.length === 0) return null;
  return (
    <section className="rm-container rm-container--narrow" aria-labelledby="model-lab-heading" data-testid="profile-model-lab">
      <div className={styles.section}>
        <h2 id="model-lab-heading" className={styles.title}>
          {cards.length === 1 ? "A model I fine-tuned" : "Models I fine-tuned"}
          <span className="rm-sr-only"> by {displayName}</span>
        </h2>
        <p className={styles.intro}>
          Real fine-tuning: a LoRA adapter trained on my own writing, run on River. The numbers below are the ones the
          training run reported. My samples stay private.
        </p>
        {cards.map((card) => (
          <ModelLabPublicCardView key={card.runId} card={card} />
        ))}
      </div>
    </section>
  );
}

function ModelLabPublicCardView({ card }: { card: ModelLabPublicCard }) {
  const samples = card.sampleType ? `${card.trainingExamples} of my ${card.sampleType}` : `${card.trainingExamples} of my writing samples`;
  return (
    <article className={`rm-card ${styles.card}`} data-testid="profile-model-lab-card">
      <dl className={styles.facts} aria-label="Model card">
        <div>
          <dt>Base model</dt>
          <dd>{modelDisplayLabel(card.baseModel)}</dd>
        </div>
        <div>
          <dt>Method</dt>
          <dd>LoRA fine-tuning, rank {card.loraRank}</dd>
        </div>
        <div>
          <dt>Trained on</dt>
          <dd>{samples}</dd>
        </div>
        <div>
          <dt>Training steps</dt>
          <dd>{card.steps}</dd>
        </div>
        {card.loss ? (
          <div>
            <dt>Training loss</dt>
            <dd>
              {formatModelLabLoss(card.loss.first)} → {formatModelLabLoss(card.loss.final)}
            </dd>
          </div>
        ) : null}
      </dl>
      <LossCurveSmall card={card} />

      {card.heldOutTest ? (
        <div className={styles.block}>
          <h3 className="rm-h4">Held-out test</h3>
          <p className="rm-small">
            One sample was held back from training. Both models were asked for it; the real text is not shown here.
          </p>
          <p className="rm-small">
            <strong>Request:</strong> {card.heldOutTest.task}
          </p>
          <div className={styles.columns}>
            <div>
              <p className="rm-label">Base model</p>
              <p className={styles.output}>{card.heldOutTest.base}</p>
            </div>
            <div>
              <p className="rm-label">Fine-tuned model</p>
              <p className={styles.output}>{card.heldOutTest.tuned}</p>
            </div>
          </div>
        </div>
      ) : null}

      {card.compares.map((compare) => (
        <div key={compare.id} className={styles.block}>
          <h3 className="rm-h4">Side by side</h3>
          <p className="rm-small">
            <strong>Request:</strong> {compare.prompt}
          </p>
          <div className={styles.columns}>
            <div>
              <p className="rm-label">Base model</p>
              <p className={styles.output}>{compare.base}</p>
            </div>
            <div>
              <p className="rm-label">Fine-tuned model</p>
              <p className={styles.output}>{compare.tuned}</p>
            </div>
          </div>
        </div>
      ))}

      <p className={styles.note}>Answers are written by AI models. Visitors cannot run this model from this page.</p>
    </article>
  );
}
