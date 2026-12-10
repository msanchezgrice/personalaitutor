import "server-only";

/**
 * Web-side entry point for the shared OpenAI Responses API plumbing.
 *
 * The implementation moved to `@aitutor/shared` (packages/shared/src/
 * openai-responses.ts) so the worker can run the exact same client for
 * artifact content generation. This module keeps the `server-only` guard for
 * Next.js and preserves the existing import path — all web LLM callers keep
 * importing from `@/lib/openai-responses`.
 *
 * Model ids come from the tier helpers only (writing, everyday, background).
 *
 * Failure contract:
 * - `OPENAI_API_KEY_MISSING` when the key is absent.
 * - `OPENAI_RESPONSE_FAILED:<status|timeout|network>:<detail>` on failures.
 * - `OPENAI_EMPTY_RESPONSE` when no output text is returned.
 */

export {
  AI_DEADLINE_MARGIN_MS,
  aiDeadlineFor,
  callOpenAiResponses,
  callOpenAiResponsesDetailed,
  extractOpenAiOutputText,
  parseOpenAiStreamBuffer,
  resolveOpenAiFastModel,
  resolveOpenAiModel,
  resolveOpenAiModelForTier,
  resolveOpenAiWritingModel,
  streamOpenAiResponses,
  type OpenAiCallInput,
  type OpenAiCallResult,
  type OpenAiModelTier,
  type OpenAiResponsesPayload,
  type OpenAiStreamEvent,
} from "@aitutor/shared";

/** The Images API client (packages/shared/src/openai-images.ts). */
export {
  OpenAiImageError,
  generateImage,
  resolveOpenAiImageModel,
  resolveOpenAiImageQuality,
  type GenerateImageInput,
  type GenerateImageResult,
  type OpenAiImageErrorKind,
  type OpenAiImageQuality,
  type OpenAiImageSize,
} from "@aitutor/shared";
