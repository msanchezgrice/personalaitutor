// Service-role only. Store opaque account and job keys, never letters or profile text.
export function liveOrders(env, send = fetch) {
  const url = env.SUPABASE_URL || env.NEXT_PUBLIC_SUPABASE_URL;
  const key = env.SUPABASE_SERVICE_ROLE_KEY || env.SUPABASE_SERVICE_KEY;
  if (!url || !key || new URL(url).protocol !== "https:")
    throw Error("Job pass storage unavailable");
  const endpoint = new URL("/rest/v1/job_search_orders", url);
  async function query(match, method = "GET", values, extra = {}) {
    const params = new URLSearchParams(extra);
    for (const [k, v] of Object.entries(match)) params.set(k, "eq." + v);
    const response = await send(endpoint + "?" + params, {
      method,
      headers: {
        apikey: key,
        Authorization: "Bearer " + key,
        "Content-Type": "application/json",
        Prefer: "return=representation",
      },
      body: values ? JSON.stringify(values) : undefined,
      signal: AbortSignal.timeout(12000),
      cache: "no-store",
      redirect: "error",
    });
    if (!response.ok) throw Error("Could not sync the job search pass");
    const rows = await response.json();
    if (!Array.isArray(rows)) throw Error("Unexpected job pass record");
    return rows[0];
  }
  return {
    previous: (sid, job) =>
      query({ sid, job, paid: 0 }, "GET", undefined, {
        order: "created_at.desc",
        limit: "1",
      }),
    get: (id) => query({ id }),
    async save(row) {
      if (!(await query({}, "POST", row)))
        throw Error("Could not save checkout");
    },
    async activate(id, intent, expires) {
      const active =
        (await query({ id, paid: 0 }, "PATCH", { paid: 1, intent, expires })) ||
        (await query({ id }));
      if (active?.paid !== 1 || active.intent !== intent)
        throw Error("This pass is unavailable");
    },
    revoke: (intent) =>
      query({ intent, paid: 1 }, "PATCH", { paid: -1, expires: 0 }),
    async expiry(sid) {
      const row = await query({ sid, paid: 1 }, "GET", undefined, {
        select: "expires",
        expires: "gt." + Date.now(),
        order: "expires.desc",
        limit: "1",
      });
      return row?.expires || null;
    },
  };
}
