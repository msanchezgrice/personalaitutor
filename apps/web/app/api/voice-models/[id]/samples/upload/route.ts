import type { NextRequest } from "next/server";
import { jsonError, jsonOk, VOICE_MODEL_MAX_SAMPLES, VOICE_MODEL_SAMPLE_MAX_CHARS } from "@aitutor/shared";
import { checkResumeExtractRateLimit } from "@/lib/career-map/extract-rate-limit";
import { ResumeExtractError, extractResumeText } from "@/lib/career-map/resume-extract";
import { resolveOwnedVoiceModel } from "@/lib/voice-model/access";
import { prepareVoiceSampleFile, VOICE_SAMPLE_FILE_MAX_BYTES } from "@/lib/voice-model/samples";
import { addVoiceModelSamples } from "@/lib/voice-model/store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

type Context = { params: Promise<{ id: string }> };

/** Most text one file can bring: every sample slot at full length. */
const FILE_TEXT_MAX_CHARS = VOICE_MODEL_MAX_SAMPLES * VOICE_MODEL_SAMPLE_MAX_CHARS;

const FILE_ERRORS = {
  RESUME_FILE_TOO_LARGE: { code: "VOICE_MODEL_FILE_TOO_LARGE", status: 413 },
  RESUME_FILE_UNSUPPORTED: { code: "VOICE_MODEL_FILE_UNSUPPORTED", status: 415 },
  RESUME_TEXT_NOT_FOUND: { code: "VOICE_MODEL_FILE_NO_TEXT", status: 422 },
} as const;

/**
 * Adds samples from one uploaded file (multipart field `file`): .txt, .md,
 * .docx or .pdf up to 4 MB. The text is extracted with the career map's
 * extractor, then split and checked like a paste (lib/voice-model/samples.ts):
 * a line of --- separates samples, a piece over the sample limit is split
 * between paragraphs, and the batch must fit the model. All or nothing. The
 * file itself is not stored.
 */
export async function POST(req: NextRequest, context: Context) {
  try {
    const { id } = await context.params;
    const access = await resolveOwnedVoiceModel(req, id);
    if (!access.ok) return access.response;

    // Per server instance only (in-process window): a speed bump against hammering the parsers.
    const limit = checkResumeExtractRateLimit(`voice-sample:${access.owner.learnerProfileId}`);
    if (!limit.ok) {
      const minutes = Math.max(1, Math.ceil(limit.retryAfterSeconds / 60));
      const response = jsonError(
        "VOICE_MODEL_FILE_RATE_LIMITED",
        `You have uploaded ${limit.limit} files in the last few minutes. Wait about ${minutes} ${minutes === 1 ? "minute" : "minutes"} and try again, or paste the text.`,
        429,
        { retryAfterSeconds: limit.retryAfterSeconds },
      );
      response.headers.set("retry-after", String(limit.retryAfterSeconds));
      return response;
    }

    const tooLarge = () =>
      jsonError("VOICE_MODEL_FILE_TOO_LARGE", "That file is over 4 MB. Upload a smaller file, or paste the text.", 413, {
        maxBytes: VOICE_SAMPLE_FILE_MAX_BYTES,
      });
    const declaredLength = Number(req.headers.get("content-length") ?? "0");
    if (Number.isFinite(declaredLength) && declaredLength > VOICE_SAMPLE_FILE_MAX_BYTES + 64 * 1024) return tooLarge();

    const form = await req.formData().catch(() => null);
    const file = form?.get("file");
    if (!file || typeof file === "string") return jsonError("INVALID_BODY", "Choose a file to upload.", 400);
    if (file.size > VOICE_SAMPLE_FILE_MAX_BYTES) return tooLarge();

    const fileName = "name" in file && typeof file.name === "string" ? file.name : "";
    let extracted: Awaited<ReturnType<typeof extractResumeText>>;
    try {
      extracted = await extractResumeText({
        fileName,
        mimeType: file.type || "",
        bytes: new Uint8Array(await file.arrayBuffer()),
        maxChars: FILE_TEXT_MAX_CHARS,
      });
    } catch (error) {
      if (error instanceof ResumeExtractError) {
        const mapped = FILE_ERRORS[error.code];
        return jsonError(mapped.code, error.message, mapped.status);
      }
      throw error;
    }
    if (extracted.truncated) {
      return jsonError(
        "VOICE_MODEL_SAMPLE_LIMIT",
        `This file has more text than a voice model can hold (${VOICE_MODEL_MAX_SAMPLES} samples of up to ${VOICE_MODEL_SAMPLE_MAX_CHARS.toLocaleString("en-US")} characters). Upload a shorter file, or paste the parts you want.`,
        409,
      );
    }

    const batch = prepareVoiceSampleFile({ text: extracted.text, fileName, existingCount: access.model.sampleCount });
    if (!batch.ok) {
      return jsonError(batch.code, batch.message, batch.code === "VOICE_MODEL_SAMPLE_LIMIT" ? 409 : 400, {
        ...(batch.sampleNumber ? { sampleNumber: batch.sampleNumber } : {}),
      });
    }
    try {
      const { model, samples } = await addVoiceModelSamples({
        voiceModelId: access.model.id,
        learnerProfileId: access.owner.learnerProfileId,
        samples: batch.samples,
      });
      return jsonOk({ model, samples });
    } catch (error) {
      if (error instanceof Error && error.message === "VOICE_MODEL_SAMPLE_LIMIT") {
        return jsonError("VOICE_MODEL_SAMPLE_LIMIT", "This file would take the model past its sample limit.", 409);
      }
      throw error;
    }
  } catch (error) {
    return jsonError("VOICE_MODEL_FAILED", "Could not add samples from this file.", 500, {
      reason: error instanceof Error ? error.message.slice(0, 300) : "UNKNOWN",
    });
  }
}
