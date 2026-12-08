import "server-only";

import { after } from "next/server";

const pending = new Set<Promise<void>>();

/**
 * Runs `task` after the response is sent (`after()` from next/server, which
 * works in route handlers and server components). Outside a request scope
 * (tests, scripts) it runs detached instead. Never throws; failures are
 * logged without detail.
 */
export function runAfterResponse(task: () => Promise<unknown>): void {
  const safe = async () => {
    try {
      await task();
    } catch {
      console.warn("[enrichment] background task failed");
    }
  };
  try {
    after(safe);
    return;
  } catch {
    // Outside a request scope: run detached.
  }
  const promise = safe();
  pending.add(promise);
  void promise.finally(() => pending.delete(promise));
}

/** Test hook: waits for detached work started outside a request scope. */
export async function flushEnrichmentTasksForTests(): Promise<void> {
  while (pending.size) await Promise.all([...pending]);
}
