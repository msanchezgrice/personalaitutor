// Only product surfaces. Exclude authentication, checkout, private map URLs,
// admin, third-party embeds and learner-authored public pages.
export function interactionSurface(path: string) {
  if (path === "/") return "landing";
  if (/^\/dashboard\/(admin|billing)(\/|$)/.test(path)) return null;
  if (/^\/map\/?$/.test(path)) return "map";
  return /^\/(workspace|lp|practice|dashboard|tools|assessment|learn|learning|onboarding|pricing|gallery|training)(?:\/|$)/.exec(path)?.[1] ?? null;
}

export function safeControl(id?: string) {
  return id && /^[a-z][a-z_0-9-]{0,47}$/.test(id) ? id : undefined;
}

export function externalMetrics(event: string, props: Record<string, unknown>) {
  if (event !== "ui_clicked" && event !== "ui_field_changed" && !event.startsWith("workspace_")) return props;
  const safe: Record<string, unknown> = {};
  for (const key of [
    "app", "traffic_type", "event_id", "funnel", "step", "region", "control", "element", "position",
    "input_method", "question", "feature", "storage", "signed_in", "resumed_project", "email_campaign",
    "rank", "project_count", "index", "count", "mode", "plan", "source", "version", "visit_kind",
  ]) if (props[key] != null) safe[key] = props[key];
  if (["quiz_option", "select_goal", "compare_role"].includes(String(safe.control))) delete safe.position;
  return safe;
}
