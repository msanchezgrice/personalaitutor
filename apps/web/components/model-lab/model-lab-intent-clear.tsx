"use client";

import { useEffect } from "react";
import { clearModelLabIntentCookie } from "@/lib/model-lab/intent";

/** Clears the Model Lab intent cookie once on mount (career-map and offer ad pages). Renders nothing. */
export function ModelLabIntentClear() {
  useEffect(() => {
    clearModelLabIntentCookie();
  }, []);
  return null;
}
