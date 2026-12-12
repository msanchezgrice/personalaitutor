import React from "react";
import styles from "./example-portrait.module.css";

/** Editorial portraits are illustrations of the four named fictional examples only. */
export function ExamplePortrait({ handle }: { handle: string }) {
  if (!["maya-ortiz", "renee-alvarez", "marcus-bell", "dana-kowalski"].includes(handle)) return null;
  return (
    <div className={styles.portrait} aria-hidden="true" data-portrait={handle}>
      <span />
    </div>
  );
}
