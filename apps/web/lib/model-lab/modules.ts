/**
 * The model lab's training modules: five short lessons, each tied to one thing
 * the learner does in the lab. Progress is read from what they have actually
 * done (their samples, runs and comparisons), so nothing extra is stored.
 * Pure, unit tested.
 */

export type ModelLabModuleId = "in-context" | "training-data" | "lora-run" | "loss-overfitting" | "side-by-side";

export type ModelLabModule = {
  id: ModelLabModuleId;
  number: number;
  title: string;
  /** The idea, in plain words. */
  idea: string[];
  /** Terms the module introduces. */
  terms: Array<{ term: string; meaning: string }>;
  /** What to do in the lab to finish the module. */
  doIt: string;
};

export type ModelLabProgressInput = {
  /** Largest sample count among the learner's voice models. */
  maxSampleCount: number;
  /** Any run that got as far as building training pairs. */
  hasTrainingPairs: boolean;
  /** Any run that finished training. */
  hasReadyRun: boolean;
  /** Any run whose held-out test has run. */
  hasEval: boolean;
  /** Any side-by-side comparison run. */
  hasCompare: boolean;
};

export const MODEL_LAB_MODULES: ModelLabModule[] = [
  {
    id: "in-context",
    number: 1,
    title: "Prompting with examples vs fine-tuning",
    idea: [
      "Your voice model works by putting a style profile and a few of your samples into the prompt every time it runs. The model itself never changes; it reads your examples and imitates them. That is called in-context learning.",
      "Fine-tuning changes the model. You show it many examples during a training run and it adjusts some of its weights, so the style is built in. The prompt can then stay short, and the model keeps the style even when your examples are not in the prompt.",
      "In this lab you fine-tune a small open model on the same samples your voice model uses, then compare it with the untouched base model.",
    ],
    terms: [
      { term: "Base model", meaning: "The open model before any training on your writing." },
      { term: "Weights", meaning: "The numbers inside a model that decide what it writes. Training nudges them." },
      { term: "In-context learning", meaning: "Steering a model with examples in the prompt, without changing it." },
    ],
    doIt: "Have a voice model with at least 5 writing samples. They become your training data.",
  },
  {
    id: "training-data",
    number: 2,
    title: "Turning your writing into training data",
    idea: [
      "A chat model learns from conversations: a request and the answer it should give. You only have answers, your own writing. So the lab writes, for each sample, the request it answers. This trick is called back-translation.",
      "The model is only trained to produce your text (the answer). The request is there so it learns when to write that way. You can read every pair the lab built after you start a run.",
      "When you have 6 samples or more, the lab holds one back. The model never sees it in training, so later it is a fair test of whether the model learned your style or just memorised your text.",
    ],
    terms: [
      { term: "Training pair", meaning: "One request plus the answer the model should learn to give." },
      { term: "Back-translation", meaning: "Writing the request that a finished text answers, to make a training pair." },
      { term: "Held-out sample", meaning: "An example kept out of training and used only to test the model." },
    ],
    doIt: "Start a training run, then read the training pairs the lab built from your samples.",
  },
  {
    id: "lora-run",
    number: 3,
    title: "LoRA and the training run",
    idea: [
      "Retraining every weight of a model is slow and costly. LoRA (low-rank adaptation) freezes the model and trains a small add-on next to it, often well under 1% of the model's size. The add-on is what you save and load later.",
      "The rank sets how big the add-on is: a higher rank can learn more, and can also memorise more. The learning rate sets how big each adjustment is. Each step, the model reads every training pair, measures how far it was from your text, and moves a little closer.",
      "Your run uses a small number of steps on purpose. A few passes over a handful of samples is enough to shift style, and it keeps the cost small.",
    ],
    terms: [
      { term: "LoRA", meaning: "Training a small add-on (adapter) instead of the whole model." },
      { term: "Rank", meaning: "The size of the LoRA add-on. Bigger means more capacity." },
      { term: "Learning rate", meaning: "How big each training adjustment is." },
      { term: "Step", meaning: "One round of reading the training pairs and adjusting the weights." },
      { term: "Tokens", meaning: "The word pieces models read. Training cost is counted in tokens." },
    ],
    doIt: "Let a training run finish. The lab shows the base model, rank, steps and tokens it used.",
  },
  {
    id: "loss-overfitting",
    number: 4,
    title: "Reading the loss curve, and overfitting",
    idea: [
      "Loss measures how surprised the model was by your text: lower means it expected your words more. A falling loss curve means the model is learning your training pairs.",
      "Falling loss does not prove the model got better at new writing. With few samples, a model can memorise them: that is overfitting. It then repeats your sentences instead of writing new ones in your style.",
      "That is why the held-out test matters. It asks both models for the sample you kept back and shows your real text beside them. A good result sounds like you without copying you.",
    ],
    terms: [
      { term: "Loss", meaning: "How far the model's guesses were from your text. Lower is a closer fit." },
      { term: "Overfitting", meaning: "Memorising the training examples instead of learning the pattern." },
      { term: "Generalisation", meaning: "Doing well on examples the model never saw in training." },
    ],
    doIt: "Read the loss curve of a finished run and run the held-out test.",
  },
  {
    id: "side-by-side",
    number: 5,
    title: "Testing it side by side, and when to fine-tune",
    idea: [
      "The honest test of a fine-tune is a fair comparison: the same request, the same instructions, the base model on one side and yours on the other. Judge the writing, not which side is labelled tuned.",
      "Try requests your samples never covered. If the tuned model keeps your tone on new topics, it learned a style. If it repeats your samples word for word, the lab flags it: that is overfitting showing up.",
      "Fine-tune when you need a consistent style or format many times over, want shorter prompts, or want a small model to do a narrow job well. Stay with prompting when you have few examples or the task changes often.",
    ],
    terms: [
      { term: "Side-by-side evaluation", meaning: "Comparing two models on the same request." },
      { term: "Adapter", meaning: "The saved LoRA add-on that turns the base model into your model." },
    ],
    doIt: "Run at least one side-by-side comparison on a request of your own.",
  },
];

export function modelLabModuleDone(id: ModelLabModuleId, progress: ModelLabProgressInput): boolean {
  switch (id) {
    case "in-context":
      return progress.maxSampleCount >= 5;
    case "training-data":
      return progress.hasTrainingPairs;
    case "lora-run":
      return progress.hasReadyRun;
    case "loss-overfitting":
      return progress.hasEval;
    case "side-by-side":
      return progress.hasCompare;
  }
}

/** Points the learner at the first unfinished module. */
export function nextModelLabModule(progress: ModelLabProgressInput): ModelLabModuleId | null {
  return MODEL_LAB_MODULES.find((module) => !modelLabModuleDone(module.id, progress))?.id ?? null;
}

/** SVG polyline points for a loss curve inside a width x height box (with padding). */
export function lossCurvePoints(losses: Array<number | null>, width: number, height: number, pad = 8): string {
  const values = losses.map((value, index) => ({ value, index })).filter((p): p is { value: number; index: number } => typeof p.value === "number" && Number.isFinite(p.value));
  if (values.length === 0) return "";
  const max = Math.max(...values.map((p) => p.value));
  const min = Math.min(...values.map((p) => p.value));
  const span = max - min || 1;
  const lastIndex = Math.max(losses.length - 1, 1);
  return values
    .map((p) => {
      const x = pad + (p.index / lastIndex) * (width - pad * 2);
      const y = pad + (1 - (p.value - min) / span) * (height - pad * 2);
      return `${Math.round(x * 10) / 10},${Math.round(y * 10) / 10}`;
    })
    .join(" ");
}
