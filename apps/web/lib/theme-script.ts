// Runs blocking in <head> on every page (app/layout.tsx), so it stays small and
// its notes live here rather than in the shipped string:
//
// - Admin pages (/dashboard/admin/*) are fully server-rendered; the Gemini
//   runtime has nothing to hydrate there, so their visibility must never depend
//   on it executing (live bug 2026-07-09: /dashboard/admin/signups stayed on
//   the first-paint hold forever when the runtime never flipped
//   data-runtime-ready).
// - Dashboard Home, Career Map, Proof Studio and Course are server-rendered
//   React (Home from the same summary the runtime reads), so their first paint
//   never waits for the runtime script. Holding Home behind the runtime cost
//   seconds of LCP (2026-12-09). The runtime-built tabs still hold.
// - Tailwind is compiled at build time (app/tailwind.css), so styles are ready
//   at first paint and no page is held back for them (data-style-ready is 1).
// - A held dashboard page is shown after 4 s even if the runtime script is slow
//   or fails, so nobody is left behind the loader.
export const themeBootScript = `
(function () {
  try {
    var p = (window.location && window.location.pathname ? window.location.pathname : "/").replace(/\\/+$/, "") || "/";
    var isDashboardPath = p === "/dashboard" || p.indexOf("/dashboard/") === 0;
    var isAdminDashboardPath = p === "/dashboard/admin" || p.indexOf("/dashboard/admin/") === 0;
    var isServerRenderedDashboardPath =
      p === "/dashboard" ||
      p === "/dashboard/map" || p.indexOf("/dashboard/map/") === 0 ||
      p === "/dashboard/proof" || p.indexOf("/dashboard/proof/") === 0 ||
      p === "/dashboard/course" || p.indexOf("/dashboard/course/") === 0 ||
      p === "/dashboard/projects" || p.indexOf("/dashboard/projects/") === 0 ||
      p === "/dashboard/chat" || p.indexOf("/dashboard/chat/") === 0 ||
      p === "/dashboard/profile" || p.indexOf("/dashboard/profile/") === 0 ||
      p === "/dashboard/updates" || p.indexOf("/dashboard/updates/") === 0;
    var shouldHoldForRuntime = isDashboardPath && !isAdminDashboardPath && !isServerRenderedDashboardPath;
    var root = document.documentElement;

    root.setAttribute("data-path", p);
    root.setAttribute("data-runtime-ready", shouldHoldForRuntime ? "0" : "1");
    root.setAttribute("data-style-ready", "1");
    root.setAttribute("data-theme", "light");
    root.style.colorScheme = "light";
    root.style.backgroundColor = "#f8fafc";

    function syncBodyPath() {
      if (!document.body) {
        window.requestAnimationFrame(syncBodyPath);
        return;
      }
      document.body.setAttribute("data-path", p);
    }

    syncBodyPath();

    if (shouldHoldForRuntime) {
      setTimeout(function () {
        root.setAttribute("data-runtime-ready", "1");
      }, 4000);
    }
  } catch (e) {
    document.documentElement.setAttribute("data-theme", "light");
    document.documentElement.style.colorScheme = "light";
    document.documentElement.style.backgroundColor = "#f8fafc";
    document.documentElement.setAttribute("data-runtime-ready", "1");
    document.documentElement.setAttribute("data-style-ready", "1");
  }
})();
`;
