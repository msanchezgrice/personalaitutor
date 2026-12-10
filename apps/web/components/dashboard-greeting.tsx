"use client";

import { useSyncExternalStore } from "react";

/**
 * The dashboard greeting, by the reader's own clock.
 *
 * The server does not know the reader's time zone (it runs on UTC), so a
 * greeting chosen there said "Good evening" in the American afternoon until
 * the page script corrected it, and said it again whenever React redrew the
 * header (live 2026-12-10). The server now sends a greeting that is right at
 * any hour, and the browser swaps in the time-of-day one.
 */

const SERVER_SALUTATION = /^Good (morning|afternoon|evening)\b/;

/** Same hours as `salutationForHour` in public/gemini-runtime.js, which writes to the same node. */
export function salutationForHour(hour: number): string {
  if (hour >= 5 && hour < 12) return "Good morning";
  if (hour >= 12 && hour < 18) return "Good afternoon";
  return "Good evening";
}

/** Replaces the server's time-of-day words at the start of a greeting. */
export function withSalutation(greeting: string, salutation: string): string {
  return SERVER_SALUTATION.test(greeting) ? greeting.replace(SERVER_SALUTATION, salutation) : greeting;
}

const subscribe = () => () => {};
const localSalutation = () => salutationForHour(new Date().getHours());
const serverSalutation = () => "Welcome back";

export function DashboardGreeting({ greeting }: { greeting: string }) {
  const salutation = useSyncExternalStore(subscribe, localSalutation, serverSalutation);
  return <span data-dashboard-greeting="1">{withSalutation(greeting, salutation)}</span>;
}
