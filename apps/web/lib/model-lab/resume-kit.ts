import { formatModelLabLoss, modelLabLossSummary } from "@/lib/model-lab/public";

/**
 * "Résumé line and talking points" for a finished Model Lab run. Pure and
 * deterministic: every number comes from the stored run (no LLM call), so
 * nothing in it can be invented. When a fact is missing (no reported loss, no
 * held-out test) the sentence that needs it is left out, not guessed.
 */

export type ModelLabResumeFacts = {
  baseModel: string;
  loraRank: number;
  /** The voice model's "what the samples are", e.g. "product briefs". */
  sampleType: string | null;
  /** Examples the adapter was trained on (the held-out sample is not counted). */
  trainingExamples: number;
  heldOutSample: boolean;
  steps: number;
  losses: Array<number | null>;
  /** The held-out test was run (both models answered the held-back request). */
  hasEval: boolean;
  /** Side-by-side compares the learner ran on this model. */
  compareCount: number;
};

export type ModelLabResumeKit = { resumeLine: string; talkingPoints: string[] };

function cleanSampleType(value: string | null): string {
  const cleaned = value?.trim().replace(/\s+/g, " ").replace(/[.;:,]+$/, "").slice(0, 60);
  return cleaned || "writing samples";
}

function plural(count: number, one: string, many: string): string {
  return `${count} ${count === 1 ? one : many}`;
}

export function buildModelLabResumeKit(facts: ModelLabResumeFacts): ModelLabResumeKit {
  const sampleType = cleanSampleType(facts.sampleType);
  const loss = modelLabLossSummary(facts.losses);
  const steps = plural(facts.steps, "step", "steps");
  const first = loss ? formatModelLabLoss(loss.first) : null;
  const final = loss ? formatModelLabLoss(loss.final) : null;

  const lossClause = loss
    ? `; training loss ${loss.fell ? "fell" : "went"} from ${first} to ${final} over ${steps}`
    : ` over ${facts.steps === 1 ? "1 training step" : `${facts.steps} training steps`}`;
  const evalSentence = facts.hasEval ? " Tested it against the base model on a held-out sample it never saw." : "";
  const resumeLine =
    `Fine-tuned a rank-${facts.loraRank} LoRA adapter on ${facts.baseModel} with ${facts.trainingExamples} of my own ${sampleType}${lossClause}.` +
    evalSentence;

  const data =
    `I turned ${facts.trainingExamples} ${sampleType} I wrote into training pairs: each pair is a request and one of my own pieces as the answer. ` +
    "A language model drafted the request for each piece (back-translation), and every pair is shown in the lab." +
    (facts.heldOutSample ? " I held one more piece back so I could test the model on writing it had never seen." : "");

  const training =
    `I trained a rank-${facts.loraRank} LoRA adapter on ${facts.baseModel} for ${steps}. ` +
    "LoRA trains a small set of extra weights instead of the whole model, so the run is cheap and the base model stays unchanged." +
    (loss
      ? loss.fell
        ? ` Training loss fell from ${first} to ${final}, which means the model fit my examples more closely. Loss only shows fit to the training examples, not quality, so the real test is reading its answers.`
        : ` Training loss went from ${first} to ${final} and did not fall, which I read as a sign it needed more examples or more steps.`
      : "");

  let evaluation: string;
  if (facts.hasEval) {
    evaluation =
      "To check it learned my style and not just my words, I asked the base model and my fine-tuned model for the held-out piece and read both beside what I actually wrote." +
      (facts.compareCount > 0
        ? ` I also compared the two models side by side on ${plural(facts.compareCount, "new request", "new requests")}.`
        : "");
  } else if (facts.compareCount > 0) {
    evaluation = `I compared the base model and my fine-tuned model side by side on ${plural(
      facts.compareCount,
      "new request",
      "new requests",
    )}, watching for answers that copy my samples word for word, which would mean it memorised them (overfitting).`;
  } else {
    evaluation =
      "The way I would judge it: ask the base model and the fine-tuned model for writing the training never saw, and compare both with my real text. A model that copies its training samples word for word has memorised them (overfitting).";
  }

  return { resumeLine, talkingPoints: [data, training, evaluation] };
}

/** Plain text for the copy button: the line, then the talking points as a list. */
export function modelLabResumeKitText(kit: ModelLabResumeKit): string {
  return [kit.resumeLine, "", "Talking points:", ...kit.talkingPoints.map((point) => `- ${point}`)].join("\n");
}
