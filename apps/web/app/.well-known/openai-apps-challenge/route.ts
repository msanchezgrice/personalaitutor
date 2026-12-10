/**
 * Domain check for the ChatGPT plugin directory. OpenAI's portal shows a
 * token and reads it back from this address as plain text to confirm the
 * domain is ours. The token is public (anyone can read this address) and
 * comes from the OPENAI_APPS_CHALLENGE setting; without it the address is a
 * 404, as if it did not exist.
 */
export const dynamic = "force-dynamic";

const TOKEN_SHAPE = /^[A-Za-z0-9._~+/=-]{8,512}$/;

export function GET() {
  const token = process.env.OPENAI_APPS_CHALLENGE?.trim() ?? "";
  if (!TOKEN_SHAPE.test(token)) {
    return new Response("Not found", { status: 404, headers: { "content-type": "text/plain; charset=utf-8", "cache-control": "no-store" } });
  }
  return new Response(token, {
    status: 200,
    headers: { "content-type": "text/plain; charset=utf-8", "cache-control": "no-store", "x-content-type-options": "nosniff" },
  });
}
