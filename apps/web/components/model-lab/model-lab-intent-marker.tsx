"use client";

import { useEffect } from "react";
import { setModelLabIntentCookie } from "@/lib/model-lab/intent";

/** Drops the Model Lab intent cookie once on mount. Renders nothing. */
export function ModelLabIntentMarker() {
  useEffect(() => {
    setModelLabIntentCookie();
  }, []);
  return null;
}
