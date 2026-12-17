"use client";

import { useEffect, useRef, useState } from "react";
import styles from "@/app/auth-studio.module.css";

type AuthWidgetFallbackProps = { mode: "sign-in" | "sign-up" };

export function AuthWidgetFallback({ mode }: AuthWidgetFallbackProps) {
  const panel = useRef<HTMLDivElement>(null);
  const [state, setState] = useState<"loading" | "ready" | "retry">("loading");
  const [preview, setPreview] = useState(false);

  useEffect(() => {
    const host = panel.current?.parentElement;
    if (!host) return;
    setPreview(location.hostname.endsWith(".vercel.app"));
    let timer: number | undefined;
    // A provider script, hidden frame or empty root does not mean there is
    // a form. Also handle late mounts and transitions to verification screens.
    const check = () => {
      const ready = !!host.querySelector("form, input:not([type=hidden]), .cl-card button, .cl-card [role=alert]");
      if (ready) {
        window.clearTimeout(timer);
        timer = undefined;
        setState("ready");
      } else if (timer === undefined) {
        setState("loading");
        timer = window.setTimeout(() => setState("retry"), 5500);
      }
    };
    const observer = new MutationObserver(check);
    observer.observe(host, { childList: true, subtree: true });
    check();
    return () => {
      observer.disconnect();
      window.clearTimeout(timer);
    };
  }, []);

  const label = mode === "sign-in" ? "sign in" : "create your account";
  return (
    <div ref={panel} className={styles.pending} hidden={state === "ready"} role="status">
      {state === "loading" ? (
        <p>Loading the secure form to {label}…</p>
      ) : (
        <>
          <h2>We couldn’t load the form.</h2>
          <p>Try again in this tab to keep your place.</p>
          <button type="button" onClick={() => location.reload()}>Reload form</button>
          <a href="/">Back to the job search</a>
          {preview && (
            <p>This preview can’t share drafts with the live site. You can also{" "}
              <a href={"https://www.myaiskilltutor.com/" + mode} target="_blank" rel="noreferrer">{label} on the live site</a>.
            </p>
          )}
        </>
      )}
    </div>
  );
}
