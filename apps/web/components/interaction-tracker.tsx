"use client";

import { useEffect } from "react";
import { captureAnalyticsEvent } from "@/lib/analytics";
import { interactionSurface, safeControl } from "@/lib/interactions";

const controls = 'button,a[href],summary,[role="button"],[role="tab"],input[type="checkbox"],input[type="radio"],input[type="submit"]';
const fields = 'input:not([type]),input[type="text"],textarea,select';

// Count activations, including keyboard clicks. Use stable app-owned identifiers
// or a location in the UI. Never serialize a label, href, form value or DOM tree.
function record(event: Event) {
  if (!event.isTrusted || !(event.target instanceof Element)) return;
  const changed = event.type === "change";
  const control = event.target.closest<HTMLElement>(changed ? fields : controls);
  if (!control || control.closest('[data-no-track],.cl-rootBox,[contenteditable="true"]')) return;
  const surface = interactionSurface(location.pathname);
  if (!surface) return;
  const container = control.closest("dialog,nav,header,footer,aside,main,form") || document.body;
  const screen = control.closest<HTMLElement>("[data-ws-screen]")?.dataset.wsScreen;
  const slot = Array.from(container.querySelectorAll(changed ? fields : controls)).indexOf(control);
  const tag = control.tagName.toLowerCase();
  const name = safeControl(control.dataset.control || control.dataset.agentAction);
  captureAnalyticsEvent(changed ? "ui_field_changed" : "ui_clicked", {
    funnel: surface === "workspace" ? "free_workspace" : "site",
    step: safeControl(screen) || surface,
    region: container.tagName.toLowerCase(),
    control: name || tag + "_" + (slot + 1),
    element: tag,
    position: slot + 1,
    input_method: changed ? "change" : (event as MouseEvent).detail === 0 ? "keyboard_or_assistive" : "pointer",
  });
}

export function InteractionTracker() {
  useEffect(() => {
    document.addEventListener("click", record, true);
    document.addEventListener("change", record, true);
    return () => {
      document.removeEventListener("click", record, true);
      document.removeEventListener("change", record, true);
    };
  }, []);
  return null;
}
