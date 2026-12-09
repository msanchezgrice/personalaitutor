import { VOICE_MODEL_MAX_SAMPLES, VOICE_MODEL_SAMPLE_MAX_CHARS } from "@aitutor/shared";

/**
 * Splitting and validating pasted writing samples. Pure (no server-only) so
 * the dashboard can show the same count the server will store.
 *
 * Learners paste one sample, or many separated by a line that holds only
 * `---` (three or more dashes, surrounding spaces allowed).
 */

/** Below this a piece of writing shows too little of a voice to be useful. */
export const VOICE_MODEL_SAMPLE_MIN_CHARS = 40;

const SEPARATOR_LINE = /^[ \t]*-{3,}[ \t]*$/;

export function splitVoiceSamples(text: string): string[] {
  const pieces: string[] = [];
  let current: string[] = [];
  for (const line of text.replace(/\r\n?/g, "\n").split("\n")) {
    if (SEPARATOR_LINE.test(line)) {
      pieces.push(current.join("\n"));
      current = [];
    } else {
      current.push(line);
    }
  }
  pieces.push(current.join("\n"));
  return pieces.map((piece) => piece.trim()).filter((piece) => piece.length > 0);
}

export type VoiceSampleBatchResult =
  | { ok: true; samples: Array<{ title: string | null; content: string }> }
  | {
      ok: false;
      code: "VOICE_MODEL_SAMPLES_EMPTY" | "VOICE_MODEL_SAMPLE_TOO_SHORT" | "VOICE_MODEL_SAMPLE_TOO_LONG" | "VOICE_MODEL_SAMPLE_LIMIT";
      message: string;
      /** 1-based position of the offending sample in the paste, when there is one. */
      sampleNumber?: number;
    };

/**
 * Splits `text` and checks it against the shared limits, given how many
 * samples the model already has. All or nothing: one bad piece rejects the
 * batch, with a sentence that says which one.
 */
export function prepareVoiceSampleBatch(input: { text: string; title?: string | null; existingCount: number }): VoiceSampleBatchResult {
  const pieces = splitVoiceSamples(input.text);
  if (pieces.length === 0) {
    return { ok: false, code: "VOICE_MODEL_SAMPLES_EMPTY", message: "Paste at least one piece of your writing." };
  }
  const room = Math.max(0, VOICE_MODEL_MAX_SAMPLES - input.existingCount);
  if (pieces.length > room) {
    return {
      ok: false,
      code: "VOICE_MODEL_SAMPLE_LIMIT",
      message:
        room === 0
          ? `This model already has the maximum of ${VOICE_MODEL_MAX_SAMPLES} samples. Remove one to add another.`
          : `You can add ${room} more ${room === 1 ? "sample" : "samples"} (the limit is ${VOICE_MODEL_MAX_SAMPLES}). This paste has ${pieces.length}.`,
    };
  }
  for (const [index, piece] of pieces.entries()) {
    const label = pieces.length === 1 ? "This sample" : `Sample ${index + 1}`;
    if (piece.length < VOICE_MODEL_SAMPLE_MIN_CHARS) {
      return {
        ok: false,
        code: "VOICE_MODEL_SAMPLE_TOO_SHORT",
        message: `${label} is too short to show your voice. Use at least ${VOICE_MODEL_SAMPLE_MIN_CHARS} characters.`,
        sampleNumber: index + 1,
      };
    }
    if (piece.length > VOICE_MODEL_SAMPLE_MAX_CHARS) {
      return {
        ok: false,
        code: "VOICE_MODEL_SAMPLE_TOO_LONG",
        message: `${label} is ${piece.length.toLocaleString("en-US")} characters. Keep each sample under ${VOICE_MODEL_SAMPLE_MAX_CHARS.toLocaleString("en-US")}, or split it with a line of ---.`,
        sampleNumber: index + 1,
      };
    }
  }
  const title = pieces.length === 1 ? input.title?.trim().slice(0, 120) || null : null;
  return { ok: true, samples: pieces.map((content) => ({ title, content })) };
}

/** First line of a sample, shortened, for lists. */
export function voiceSamplePreview(content: string, max = 90): string {
  const firstLine = content.split("\n").find((line) => line.trim().length > 0)?.trim() ?? "";
  return firstLine.length > max ? `${firstLine.slice(0, max - 1).trimEnd()}…` : firstLine;
}

// --- samples from an uploaded file -------------------------------------------

/** Extensions the sample upload accepts (text is extracted server-side). */
export const VOICE_SAMPLE_FILE_EXTENSIONS = [".txt", ".md", ".docx", ".pdf"] as const;
/** Same cap as the career map's résumé upload, under the platform's request limit. */
export const VOICE_SAMPLE_FILE_MAX_BYTES = 4 * 1024 * 1024;

type Unit = { text: string; startsParagraph: boolean };

function hardSplit(text: string, max: number): string[] {
  const out: string[] = [];
  let current = "";
  for (const word of text.split(/\s+/).filter(Boolean)) {
    if (word.length > max) {
      if (current) out.push(current);
      current = "";
      for (let index = 0; index < word.length; index += max) out.push(word.slice(index, index + max));
      continue;
    }
    if (!current) current = word;
    else if (current.length + 1 + word.length <= max) current = `${current} ${word}`;
    else {
      out.push(current);
      current = word;
    }
  }
  if (current) out.push(current);
  return out;
}

/**
 * Splits text longer than `max` into pieces of at most `max` characters,
 * breaking between paragraphs where it can, then between sentences, then
 * between words. Text that fits is returned as one piece. Nothing is dropped
 * or reworded: joining the pieces gives the same words in the same order.
 * When `min` is set, a last piece shorter than that borrows words from the
 * piece before it, so a split never leaves a scrap that is too short to use.
 */
export function chunkSampleText(text: string, max: number, min = 0): string[] {
  const trimmed = text.trim();
  if (!trimmed) return [];
  if (trimmed.length <= max) return [trimmed];

  const units: Unit[] = [];
  for (const paragraph of trimmed.split(/\n[ \t]*\n+/).map((part) => part.trim()).filter(Boolean)) {
    if (paragraph.length <= max) {
      units.push({ text: paragraph, startsParagraph: true });
      continue;
    }
    let first = true;
    for (const sentence of paragraph.split(/(?<=[.!?])\s+/).filter(Boolean)) {
      for (const piece of sentence.length <= max ? [sentence] : hardSplit(sentence, max)) {
        units.push({ text: piece, startsParagraph: first });
        first = false;
      }
    }
  }

  const chunks: Array<{ text: string; joiner: string }> = [];
  for (const unit of units) {
    const joiner = unit.startsParagraph ? "\n\n" : " ";
    const current = chunks[chunks.length - 1];
    if (current && current.text.length + joiner.length + unit.text.length <= max) current.text = `${current.text}${joiner}${unit.text}`;
    else chunks.push({ text: unit.text, joiner });
  }

  const last = chunks[chunks.length - 1];
  const previous = chunks[chunks.length - 2];
  if (min > 0 && last && previous && last.text.length < min) {
    const combined = `${previous.text}${last.joiner}${last.text}`;
    if (combined.length <= max) {
      chunks.splice(chunks.length - 2, 2, { text: combined, joiner: previous.joiner });
    } else {
      // Move the cut back to a space so the last piece keeps at least `min`
      // characters once the space at the cut is dropped.
      const latest = combined.length - min - 1;
      const earliest = combined.length - max;
      const space = combined.lastIndexOf(" ", latest);
      const cut = space >= earliest && space > 0 ? space : latest;
      previous.text = combined.slice(0, cut).trimEnd();
      last.text = combined.slice(cut).trimStart();
    }
  }
  return chunks.map((chunk) => chunk.text);
}

/**
 * Turns the text extracted from an uploaded file into samples, with the same
 * limits as a paste: a line of `---` separates samples, a piece over
 * VOICE_MODEL_SAMPLE_MAX_CHARS is split (between paragraphs, then sentences),
 * every piece needs VOICE_MODEL_SAMPLE_MIN_CHARS, and the batch must fit the
 * room left on the model. All or nothing, with a sentence that says why.
 */
export function prepareVoiceSampleFile(input: { text: string; fileName: string; existingCount: number }): VoiceSampleBatchResult {
  const pieces = splitVoiceSamples(input.text).flatMap((piece) =>
    chunkSampleText(piece, VOICE_MODEL_SAMPLE_MAX_CHARS, VOICE_MODEL_SAMPLE_MIN_CHARS),
  );
  if (pieces.length === 0) {
    return { ok: false, code: "VOICE_MODEL_SAMPLES_EMPTY", message: "We could not find any text in this file." };
  }
  const room = Math.max(0, VOICE_MODEL_MAX_SAMPLES - input.existingCount);
  if (pieces.length > room) {
    return {
      ok: false,
      code: "VOICE_MODEL_SAMPLE_LIMIT",
      message:
        room === 0
          ? `This model already has the maximum of ${VOICE_MODEL_MAX_SAMPLES} samples. Remove one to add another.`
          : `This file makes ${pieces.length} samples (each holds up to ${VOICE_MODEL_SAMPLE_MAX_CHARS.toLocaleString("en-US")} characters), but there is room for ${room}. Upload a shorter file, or remove some samples first.`,
    };
  }
  for (const [index, piece] of pieces.entries()) {
    if (piece.length < VOICE_MODEL_SAMPLE_MIN_CHARS) {
      return {
        ok: false,
        code: "VOICE_MODEL_SAMPLE_TOO_SHORT",
        message:
          pieces.length === 1
            ? `This file has too little text to show your voice. Use at least ${VOICE_MODEL_SAMPLE_MIN_CHARS} characters.`
            : `Part ${index + 1} of this file (between lines of ---) is under ${VOICE_MODEL_SAMPLE_MIN_CHARS} characters. Remove that line of --- or add to the part, then upload it again.`,
        sampleNumber: index + 1,
      };
    }
  }
  const base = input.fileName.trim().replace(/^.*[\\/]/, "").slice(0, 100) || "Uploaded file";
  return {
    ok: true,
    samples: pieces.map((content, index) => ({
      title: pieces.length === 1 ? base : `${base} (part ${index + 1} of ${pieces.length})`.slice(0, 120),
      content,
    })),
  };
}
