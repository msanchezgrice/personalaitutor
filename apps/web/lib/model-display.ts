/**
 * What a reader sees in place of an internal model id.
 *
 * Model ids ("gpt-4.1-mini", "Qwen/Qwen3.5-9B") are settings that change
 * without notice, and saved records keep the id from when they were made.
 * Pages show a plain label that stays true whichever model runs. Internal
 * ids stay in logs, admin views and stored records.
 *
 * Pure, safe in client components.
 */

/** Open-weight model families we train or sample, and the Hugging Face "org/name" form. */
const OPEN_MODEL_PATTERN = /(^|[/\s-])(qwen|llama|mistral|mixtral|gemma|phi|deepseek|olmo|smollm)/i;

export type ModelDisplayKind = "open" | "standard";

export function modelDisplayKind(modelId: string | null | undefined): ModelDisplayKind {
  const id = modelId?.trim() ?? "";
  if (id && (id.includes("/") || OPEN_MODEL_PATTERN.test(id))) return "open";
  return "standard";
}

/**
 * "A standard AI model" for a hosted model (or when none was recorded),
 * "A small open model" for an open-weight one. `inSentence` lowercases the
 * article for use mid-sentence.
 */
export function modelDisplayLabel(modelId: string | null | undefined, options: { inSentence?: boolean } = {}): string {
  const label = modelDisplayKind(modelId) === "open" ? "A small open model" : "A standard AI model";
  return options.inSentence ? `a${label.slice(1)}` : label;
}
