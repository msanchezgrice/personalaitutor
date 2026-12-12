(function () {
  var currentPath = window.location.pathname.replace(/\/+$/, "") || "/";
  if (document && document.documentElement) {
    document.documentElement.setAttribute("data-path", currentPath);
  }
  if (document && document.body) {
    document.body.setAttribute("data-path", currentPath);
  }
  var CTX_KEY = "ai_tutor_user_ctx_v1";
  var isDashboardPath = currentPath === "/dashboard" || currentPath.indexOf("/dashboard/") === 0;
  var isTalentListPath = currentPath === "/employers/talent";
  var isTalentDetailPath = currentPath.indexOf("/employers/talent/") === 0 && !isTalentListPath;
  var DASHBOARD_SUMMARY_CACHE_PREFIX = "ai_tutor_dashboard_summary_v2:";
  var DASHBOARD_SNAPSHOT_CACHE_PREFIX = "ai_tutor_dashboard_snapshot_v2:";
  var AUTH_SESSION_CACHE_PREFIX = "ai_tutor_auth_session_v1:";
  var GAMIFICATION_CACHE_PREFIX = "ai_tutor_gamification_v1:";
  var SOCIAL_DRAFTS_CACHE_PREFIX = "ai_tutor_social_drafts_v1:";
  var CHAT_HISTORY_CACHE_PREFIX = "ai_tutor_chat_history_v1:";
  var ATTRIBUTION_STORAGE_KEY = "ai_tutor_attribution_v1";
  var SIGNUP_VARIANT_KEY = "ai_tutor_exp_signup_variant_v1";
  var ENABLE_DASHBOARD_SNAPSHOT_CACHE = false;
  var HOME_NEWS_CACHE_PREFIX = "ai_tutor_home_news_v1:";
  var HOME_NEWS_WARM_PROMISES = {};
  var SOCIAL_DRAFT_WARM_PROMISES = {};
  var SUMMARY_CACHE_TTL_MS = 30000;
  var SUMMARY_STALE_TTL_MS = 120000;
  var TUTOR_SESSION_CACHE_TTL_MS = 60000;
  var TUTOR_SESSION_STALE_TTL_MS = 600000;
  var AUTH_SESSION_CACHE_TTL_MS = 45000;
  var SNAPSHOT_CACHE_TTL_MS = 1800000;
  var CHAT_HISTORY_CACHE_TTL_MS = 604800000;
  // In-memory SWR cache keyed strictly by authenticated user scope; cleared on
  // sign-out, user switch, and explicit mutation invalidation.
  var MEMORY_CACHE_BY_USER = {};
  var SUMMARY_REVALIDATE_LISTENERS = {};
  var SIGN_UP_INTENT_KEY = "ai_tutor_clerk_signup_intent_v1";
  var PENDING_ONBOARDING_SESSION_KEY = "ai_tutor_pending_onboarding_session_v1";
  var ONBOARDING_ASSESSMENT_FUNNEL = "onboarding_assessment";

  if (isTalentDetailPath) {
    document.documentElement.setAttribute("data-theme", "light");
    document.documentElement.style.colorScheme = "light";
    document.documentElement.style.backgroundColor = "#f8fafc";
    var staticThemeToggle = document.getElementById("theme-toggle");
    if (staticThemeToggle) {
      var toggleWrap = staticThemeToggle.closest(".fixed");
      if (toggleWrap) {
        toggleWrap.remove();
      } else {
        staticThemeToggle.remove();
      }
    }
    document.documentElement.setAttribute("data-runtime-ready", "1");
    return;
  }

  function normalizedPath(pathname) {
    return (pathname || "/").replace(/\/+$/, "") || "/";
  }

  function localDayKey(timestamp) {
    var date = new Date(Number(timestamp || Date.now()));
    if (Number.isNaN(date.getTime())) date = new Date();
    var year = String(date.getFullYear());
    var month = String(date.getMonth() + 1).padStart(2, "0");
    var day = String(date.getDate()).padStart(2, "0");
    return year + "-" + month + "-" + day;
  }

  function payloadIsFreshForToday(payload) {
    if (!payload || typeof payload !== "object") return false;
    var today = localDayKey();
    if (typeof payload.dayKey === "string") return payload.dayKey === today;
    if (payload.ts) return localDayKey(payload.ts) === today;
    return false;
  }

  function readSessionObject(key) {
    try {
      var raw = window.sessionStorage.getItem(key);
      if (!raw) return null;
      return JSON.parse(raw);
    } catch {
      return null;
    }
  }

  function writeSessionObject(key, value) {
    try {
      window.sessionStorage.setItem(key, JSON.stringify(value));
    } catch {
      return null;
    }
  }

  function removeSessionObject(key) {
    try {
      window.sessionStorage.removeItem(key);
    } catch {
      return null;
    }
  }

  function readLocalObject(key) {
    try {
      var raw = window.localStorage.getItem(key);
      if (!raw) return null;
      return JSON.parse(raw);
    } catch {
      return null;
    }
  }

  function writeLocalObject(key, value) {
    try {
      window.localStorage.setItem(key, JSON.stringify(value));
    } catch {
      return null;
    }
  }

  function storageKeys(storage) {
    var keys = [];
    if (!storage || typeof storage.length !== "number" || typeof storage.key !== "function") return keys;
    try {
      for (var index = 0; index < storage.length; index += 1) {
        var key = storage.key(index);
        if (key) keys.push(key);
      }
    } catch {
      return keys;
    }
    return keys;
  }

  function removeStorageKeysWithPrefix(storage, prefix) {
    if (!storage || !prefix) return;
    storageKeys(storage).forEach(function (key) {
      if (key && key.indexOf(prefix) === 0) {
        try {
          storage.removeItem(key);
        } catch {
          return null;
        }
      }
    });
  }

  function uuidv4() {
    if (window.crypto && window.crypto.randomUUID) return window.crypto.randomUUID();
    return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, function (char) {
      var random = Math.floor(Math.random() * 16);
      var value = char === "x" ? random : (random & 0x3) | 0x8;
      return value.toString(16);
    });
  }

  function readCtx() {
    try {
      var raw = window.localStorage.getItem(CTX_KEY);
      if (!raw) return null;
      var parsed = JSON.parse(raw);
      if (!parsed || typeof parsed !== "object") return null;
      return parsed;
    } catch {
      return null;
    }
  }

  function saveCtx(ctx) {
    try {
      window.localStorage.setItem(CTX_KEY, JSON.stringify(ctx));
    } catch {
      return null;
    }
  }

  function ensureCtx() {
    var existing = readCtx();
    if (existing && typeof existing === "object") {
      if (!existing.userId) {
        existing.authUserId = null;
        existing.profileUserId = null;
        existing.sessionId = null;
        existing.projectId = null;
        existing.handle = null;
        existing.avatarUrl = null;
        existing.published = false;
      }
      if (typeof existing.published !== "boolean") existing.published = false;
      return existing;
    }

    var created = {
      userId: null,
      authUserId: null,
      profileUserId: null,
      name: "New Learner",
      handle: null,
      sessionId: null,
      projectId: null,
      careerPathId: null,
      avatarUrl: null,
      email: null,
      published: false,
    };
    saveCtx(created);
    return created;
  }

  var ctx = ensureCtx();
  var hasAppliedAuthCtx = false;
  var restoredDashboardSnapshot = false;
  var lastPosthogIdentifiedUserId = null;
  var routeHydrateInFlight = null;
  var routeHydrateInFlightPath = null;
  var lastHydratedPath = null;
  // Self-healing render probe for the active route (live regression
  // 2026-07-08, first seen on /dashboard/ai-news): React's hydration fallback
  // (mid-deploy HTML/chunk skew) can replace the route subtree AFTER a
  // hydrator wrote into it, so the page silently shows the server skeleton
  // while the skip-guard believes the route is hydrated. Each hydrator
  // registers { path, isStillRendered } after writing output so the guard can
  // detect the clobber and allow re-hydration.
  var lastRouteRenderProbe = null;

  if (typeof window !== "undefined") {
    window.__AITUTOR_LAST_HYDRATED_PATH = null;
  }

  function resolvedCareerPathId(fallback) {
    if (ctx && typeof ctx.careerPathId === "string" && ctx.careerPathId.trim()) {
      return ctx.careerPathId.trim();
    }
    if (typeof fallback === "string" && fallback.trim()) {
      return fallback.trim();
    }
    return null;
  }

  function posthogClient() {
    if (!window || !window.posthog) return null;
    if (typeof window.posthog.capture !== "function") return null;
    return window.posthog;
  }

  function baseAnalyticsProps(properties) {
    var attribution = readAttributionEnvelope();
    var first = attribution && attribution.first ? attribution.first : {};
    var last = attribution && attribution.last ? attribution.last : {};
    var source = typeof last.utmSource === "string" ? last.utmSource.toLowerCase() : "";
    var analyticsUserId = ctx && ctx.authUserId ? ctx.authUserId : (ctx && ctx.userId ? ctx.userId : null);
    var posthog = posthogClient();
    var base = {
      app: "web",
      path: currentPath,
      page_url: window.location && window.location.href ? window.location.href : null,
      posthog_distinct_id: posthog && typeof posthog.get_distinct_id === "function" ? posthog.get_distinct_id() : null,
      utm_source: last.utmSource || null,
      utm_medium: last.utmMedium || null,
      utm_campaign: last.utmCampaign || null,
      utm_content: last.utmContent || null,
      utm_term: last.utmTerm || null,
      fbclid: last.fbclid || null,
      twclid: last.twclid || null,
      li_fat_id: last.liFatId || null,
      gclid: last.gclid || null,
      msclkid: last.msclkid || null,
      landing_path: last.landingPath || null,
      referrer: last.referrer || null,
      attribution_captured_at: last.capturedAt || null,
      first_utm_source: first.utmSource || null,
      first_utm_medium: first.utmMedium || null,
      first_utm_campaign: first.utmCampaign || null,
      first_utm_content: first.utmContent || null,
      first_utm_term: first.utmTerm || null,
      first_landing_path: first.landingPath || null,
      first_referrer: first.referrer || null,
      paid_source:
        source.indexOf("linkedin") !== -1
          ? "linkedin"
          : source === "x" || source.indexOf("twitter") !== -1
            ? "x"
            : source === "fb" || source === "ig" || source === "an" || source.indexOf("facebook") !== -1 || source.indexOf("meta") !== -1 || source.indexOf("instagram") !== -1
            ? "facebook"
            : source.indexOf("google") !== -1 || last.gclid
              ? "google"
              : source.indexOf("bing") !== -1 || last.msclkid
                ? "bing"
              : "unknown",
    };
    if (analyticsUserId) base.user_id = analyticsUserId;
    if (ctx && ctx.authUserId) base.auth_user_id = ctx.authUserId;
    if (ctx && ctx.profileUserId) base.profile_user_id = ctx.profileUserId;
    if (ctx && ctx.sessionId) base.session_id = ctx.sessionId;
    if (ctx && ctx.handle) base.handle = ctx.handle;
    return Object.assign(base, properties || {});
  }

  function captureEvent(eventName, properties) {
    var posthog = posthogClient();
    if (!posthog || !eventName) return;
    try {
      posthog.capture(eventName, baseAnalyticsProps(properties));
    } catch {
      return null;
    }
  }

  function parseAnalyticsDatasetValue(value) {
    if (value === "true") return true;
    if (value === "false") return false;
    if (value === "null") return null;
    if (value === "") return "";
    if (!isNaN(Number(value)) && value.trim && value.trim() !== "") {
      return Number(value);
    }
    return value;
  }

  function bindDatasetAnalytics(root) {
    var scope = root || document;
    if (!scope || typeof scope.querySelectorAll !== "function") return;

    Array.prototype.forEach.call(scope.querySelectorAll("[data-analytics-event]"), function (node) {
      if (!node || node.getAttribute("data-analytics-bound") === "1") return;
      node.setAttribute("data-analytics-bound", "1");
      node.addEventListener("click", function () {
        var eventName = node.getAttribute("data-analytics-event");
        if (!eventName) return;

        var props = {};
        Array.prototype.forEach.call(node.attributes || [], function (attribute) {
          if (!attribute || typeof attribute.name !== "string") return;
          if (attribute.name.indexOf("data-analytics-") !== 0) return;
          if (attribute.name === "data-analytics-event" || attribute.name === "data-analytics-bound") return;
          var key = attribute.name.slice("data-analytics-".length).replace(/-/g, "_");
          props[key] = parseAnalyticsDatasetValue(attribute.value);
        });

        if (node.tagName === "A" && !Object.prototype.hasOwnProperty.call(props, "destination")) {
          props.destination = node.getAttribute("href") || null;
        }

        captureEvent(eventName, props);
      });
    });
  }

  function trackFunnelStep(step, properties) {
    if (!step) return;
    captureEvent("onboarding_assessment_funnel_step", Object.assign({
      funnel: ONBOARDING_ASSESSMENT_FUNNEL,
      step: step,
    }, properties || {}));
  }

  function identifyPosthogUser() {
    if (!ctx || !(ctx.authUserId || ctx.userId)) return;
    var posthog = posthogClient();
    if (!posthog || typeof posthog.identify !== "function") return;

    var distinctId = String(ctx.authUserId || ctx.userId);
    var anonymousDistinctId = typeof posthog.get_distinct_id === "function" ? posthog.get_distinct_id() : null;
    var attribution = readAttributionEnvelope();
    var first = attribution && attribution.first ? attribution.first : {};
    var last = attribution && attribution.last ? attribution.last : {};
    var source = typeof last.utmSource === "string" ? last.utmSource.toLowerCase() : "";

    var personProps = {};
    if (ctx.email) personProps.email = ctx.email;
    if (ctx.name) personProps.name = ctx.name;
    if (ctx.handle) personProps.handle = ctx.handle;
    if (ctx.careerPathId) personProps.career_path_id = ctx.careerPathId;
    if (ctx.profileUserId) personProps.profile_user_id = ctx.profileUserId;
    personProps.first_utm_source = first.utmSource || null;
    personProps.first_utm_medium = first.utmMedium || null;
    personProps.first_utm_campaign = first.utmCampaign || null;
    personProps.first_utm_content = first.utmContent || null;
    personProps.first_utm_term = first.utmTerm || null;
    personProps.first_landing_path = first.landingPath || null;
    personProps.first_referrer = first.referrer || null;
    personProps.last_utm_source = last.utmSource || null;
    personProps.last_utm_medium = last.utmMedium || null;
    personProps.last_utm_campaign = last.utmCampaign || null;
    personProps.last_utm_content = last.utmContent || null;
    personProps.last_utm_term = last.utmTerm || null;
    personProps.last_landing_path = last.landingPath || null;
    personProps.last_referrer = last.referrer || null;
    personProps.last_fbclid = last.fbclid || null;
    personProps.last_twclid = last.twclid || null;
    personProps.last_li_fat_id = last.liFatId || null;
    personProps.last_gclid = last.gclid || null;
    personProps.last_msclkid = last.msclkid || null;
    personProps.paid_source =
      source.indexOf("linkedin") !== -1
        ? "linkedin"
        : source === "x" || source.indexOf("twitter") !== -1
          ? "x"
          : source === "fb" || source === "ig" || source === "an" || source.indexOf("facebook") !== -1 || source.indexOf("meta") !== -1 || source.indexOf("instagram") !== -1
            ? "facebook"
            : source.indexOf("google") !== -1 || last.gclid
              ? "google"
              : source.indexOf("bing") !== -1 || last.msclkid
                ? "bing"
              : "unknown";

    try {
      if (lastPosthogIdentifiedUserId === distinctId) {
        if (typeof posthog.setPersonProperties === "function" && Object.keys(personProps).length) {
          posthog.setPersonProperties(personProps);
        }
        return;
      }

      if (
        anonymousDistinctId &&
        anonymousDistinctId !== distinctId &&
        typeof posthog.alias === "function"
      ) {
        posthog.alias(distinctId, anonymousDistinctId);
      }
      posthog.identify(distinctId, personProps);
      lastPosthogIdentifiedUserId = distinctId;
    } catch {
      return null;
    }
  }

  function markSignUpIntent() {
    writeSessionObject(SIGN_UP_INTENT_KEY, {
      startedAt: Date.now(),
      referrer: document && document.referrer ? document.referrer : null,
    });
  }

  function readSignUpIntent() {
    return readSessionObject(SIGN_UP_INTENT_KEY);
  }

  function clearSignUpIntent() {
    removeSessionObject(SIGN_UP_INTENT_KEY);
  }

  function readPendingOnboardingSessionId() {
    var fromUrl = null;
    try {
      var params = new URLSearchParams(window.location.search || "");
      var urlSession = params.get("onboardingSessionId");
      if (urlSession) fromUrl = urlSession;
    } catch {
      fromUrl = null;
    }
    if (fromUrl) return fromUrl;

    var pending = readSessionObject(PENDING_ONBOARDING_SESSION_KEY);
    if (!pending || typeof pending !== "object") return null;
    if (typeof pending.sessionId !== "string" || !pending.sessionId.trim()) return null;
    return pending.sessionId.trim();
  }

  function clearPendingOnboardingSession() {
    removeSessionObject(PENDING_ONBOARDING_SESSION_KEY);
  }

  function readAttributionEnvelope() {
    try {
      var raw = window.localStorage.getItem(ATTRIBUTION_STORAGE_KEY);
      if (!raw) return null;
      var parsed = JSON.parse(raw);
      if (!parsed || typeof parsed !== "object") return null;
      return parsed;
    } catch {
      return null;
    }
  }

  function trafficSourceFromAttribution() {
    var envelope = readAttributionEnvelope();
    var source = envelope && envelope.last && typeof envelope.last.utmSource === "string"
      ? envelope.last.utmSource.toLowerCase()
      : "";
    if (!source) return "unknown";
    if (source.indexOf("linkedin") !== -1) return "linkedin";
    if (source === "x" || source.indexOf("twitter") !== -1) return "x";
    if (source === "fb" || source === "ig" || source === "an" || source.indexOf("facebook") !== -1 || source.indexOf("meta") !== -1 || source.indexOf("instagram") !== -1) {
      return "facebook";
    }
    return source;
  }

  function getOrAssignSignupVariant() {
    try {
      var existing = window.localStorage.getItem(SIGNUP_VARIANT_KEY);
      if (existing === "control" || existing === "social_first") return existing;
      var assigned = Math.random() < 0.5 ? "control" : "social_first";
      window.localStorage.setItem(SIGNUP_VARIANT_KEY, assigned);
      return assigned;
    } catch {
      return "control";
    }
  }

  function applyAcquisitionLandingVariant() {
    if (currentPath !== "/") return;

    var source = trafficSourceFromAttribution();
    var variant = getOrAssignSignupVariant();

    var heroSubtext = document.querySelector("section.container p.text-xl.text-gray-400");
    if (heroSubtext && source === "linkedin") {
      heroSubtext.textContent = "Build AI execution proof that hiring managers can verify in minutes.";
    } else if (heroSubtext && source === "x") {
      heroSubtext.textContent = "Ship practical AI workflows fast and show public proof of what you built.";
    } else if (heroSubtext && source === "facebook") {
      heroSubtext.textContent = "Turn AI anxiety into a clear career plan, project by project.";
    }

    var cta = document.querySelector("a.btn.btn-primary.animate-pulse-glow");
    if (cta) {
      if (source === "linkedin") {
        cta.textContent = variant === "social_first" ? "Start with LinkedIn" : "Create Account";
      } else if (source === "x") {
        cta.textContent = variant === "social_first" ? "Start with X Login" : "Create Account";
      } else if (source === "facebook") {
        cta.textContent = variant === "social_first" ? "Start with Facebook Login" : "Create Account";
      }
    }

    captureEvent("acquisition_variant_applied", {
      source: source,
      variant: variant,
      page: "landing",
    });
  }

  function maybeTrackAuthEntryEvents() {
    if (currentPath === "/sign-up") {
      markSignUpIntent();
      captureEvent("auth_sign_up_page_viewed", { auth_provider: "clerk" });
      captureEvent("clerk_sign_up_viewed", { auth_provider: "clerk" });
      captureEvent("auth_clerk_sign_up_viewed", { auth_provider: "clerk" });
      trackFunnelStep("clerk_sign_up_viewed", { auth_provider: "clerk" });
      return;
    }

    if (currentPath === "/sign-in") {
      captureEvent("auth_sign_in_page_viewed", { auth_provider: "clerk" });
      captureEvent("auth_clerk_sign_in_viewed", { auth_provider: "clerk" });
    }
  }

  function maybeTrackSignUpCompletion(source) {
    if (!ctx || !ctx.userId) return;
    if (currentPath !== "/onboarding") return;
    var intent = readSignUpIntent();
    if (!intent || !intent.startedAt) return;

    captureEvent("clerk_sign_up_completed", {
      auth_provider: "clerk",
      source: source || "runtime",
      signup_started_at: intent.startedAt,
    });
    captureEvent("auth_clerk_sign_up_completed", {
      auth_provider: "clerk",
      source: source || "runtime",
      signup_started_at: intent.startedAt,
    });
    trackFunnelStep("clerk_sign_up_completed", {
      auth_provider: "clerk",
      source: source || "runtime",
    });
    clearSignUpIntent();
  }

  function maybeTrackDashboardWelcomeStep() {
    if (!isDashboardPath) return;
    var params = new URLSearchParams(window.location.search || "");
    if (params.get("welcome") !== "1") return;
    captureEvent("dashboard_welcome_viewed", {
      source: "assessment_redirect",
      situation: ctx && ctx.situation ? ctx.situation : null,
      career_path_id: ctx && ctx.careerPathId ? ctx.careerPathId : null,
    });
    trackFunnelStep("dashboard_welcome_viewed", {
      source: "assessment_redirect",
      situation: ctx && ctx.situation ? ctx.situation : null,
      career_path_id: ctx && ctx.careerPathId ? ctx.careerPathId : null,
    });
  }

  function cacheScope(explicitUserId) {
    var userId = explicitUserId || (ctx && (ctx.authUserId || ctx.userId || ctx.profileUserId) ? (ctx.authUserId || ctx.userId || ctx.profileUserId) : null);
    if (!userId) return null;
    return String(userId);
  }

  function authSessionCacheKey(explicitUserId) {
    var scope = cacheScope(explicitUserId);
    if (!scope) return null;
    return AUTH_SESSION_CACHE_PREFIX + scope;
  }

  function readAuthSessionCache(explicitUserId) {
    var key = authSessionCacheKey(explicitUserId);
    if (!key) return null;
    var payload = readSessionObject(key);
    if (!payload || !payload.ts || !payload.data) return null;
    if (Date.now() - Number(payload.ts) > AUTH_SESSION_CACHE_TTL_MS) return null;
    return payload.data;
  }

  function writeAuthSessionCache(data, explicitUserId) {
    var key = authSessionCacheKey(explicitUserId);
    if (!key || !data) return;
    writeSessionObject(key, { ts: Date.now(), data: data });
  }

  function readDashboardBootstrap() {
    if (!isDashboardPath) return null;
    var node = document.getElementById("aitutor-dashboard-bootstrap");
    if (!node || !node.textContent) return null;
    try {
      var payload = JSON.parse(node.textContent);
      if (!payload || !payload.auth || !payload.auth.userId) return null;
      return payload;
    } catch {
      return null;
    }
  }

  function isNarrowViewport() {
    if (!window || typeof window.matchMedia !== "function") {
      return window.innerWidth <= 1024;
    }
    return window.matchMedia("(max-width: 1024px)").matches;
  }

  function dashboardSummaryCacheKey() {
    var scope = cacheScope();
    if (!scope) return null;
    return DASHBOARD_SUMMARY_CACHE_PREFIX + scope;
  }

  function userMemoryBucket(explicitUserId) {
    var scope = cacheScope(explicitUserId);
    if (!scope) return null;
    if (!MEMORY_CACHE_BY_USER[scope]) {
      MEMORY_CACHE_BY_USER[scope] = {
        summary: null,
        summaryInFlight: null,
        tutorSessions: {},
        tutorSessionInFlight: {},
        lastServerTs: 0,
        lastInvalidatedAt: 0,
        serverClockOffsetMs: 0,
        seenBootstrapTimestamps: {},
      };
    }
    return MEMORY_CACHE_BY_USER[scope];
  }

  function registerSummaryRevalidateListener(pathname, listener) {
    if (!pathname) return;
    if (typeof listener === "function") {
      SUMMARY_REVALIDATE_LISTENERS[pathname] = listener;
    } else {
      delete SUMMARY_REVALIDATE_LISTENERS[pathname];
    }
  }

  function summaryFingerprint(summary) {
    if (!summary || typeof summary !== "object") return "";
    var u = summary.user && typeof summary.user === "object" ? summary.user : {};
    var projects = Array.isArray(summary.projects) ? summary.projects : [];
    var events = Array.isArray(summary.latestEvents) ? summary.latestEvents : [];
    var g = summary.gamification && typeof summary.gamification === "object" ? summary.gamification : {};
    var projectPart = projects
      .map(function (p) {
        var steps = Array.isArray(p.moduleSteps)
          ? p.moduleSteps.map(function (s) { return String(s.status || ""); }).join(",")
          : "";
        var arts = Array.isArray(p.artifacts) ? p.artifacts.length : 0;
        var logs = Array.isArray(p.buildLog) ? p.buildLog.length : 0;
        return [p.id, p.state, p.updatedAt || "", steps, arts, logs].join(":");
      })
      .join(";");
    var latestEventId = events.length && events[0] && events[0].id ? String(events[0].id) : "";
    return [
      u.name || "",
      u.headline || "",
      u.bio || "",
      u.avatarUrl || "",
      u.handle || "",
      u.published ? "1" : "0",
      u.socialLinks && u.socialLinks.linkedin ? u.socialLinks.linkedin : "",
      projectPart,
      events.length,
      latestEventId,
      g.xpTotal || 0,
      g.level || 0,
      summary.dailyUpdate && summary.dailyUpdate.id ? summary.dailyUpdate.id : "",
    ].join("|");
  }

  function shouldAcceptBootstrapData(data, source, explicitUserId) {
    if (source !== "server_bootstrap" && source !== "server_bootstrap_nav") {
      return { accept: true, serverTs: Number(data && data.generatedAt) || null };
    }
    var incomingServerTs = Number(data && data.generatedAt) || 0;
    var bucket = userMemoryBucket(explicitUserId);
    var existingEntry = readDashboardSummaryEntry(explicitUserId);
    var existingServerTs = existingEntry && existingEntry.serverTs ? Number(existingEntry.serverTs) : 0;

    if (source === "server_bootstrap_nav") {
      // Soft navigation DOM bootstrap can be replayed from Next.js's Router
      // Cache (staleTimes.dynamic) or browser Back/Forward cache. Only accept
      // it when we have a server timestamp strictly newer than every payload
      // and mutation already observed in this tab.
      if (!incomingServerTs) {
        return { accept: false, serverTs: null };
      }
      if (bucket && bucket.seenBootstrapTimestamps && bucket.seenBootstrapTimestamps[incomingServerTs]) {
        return { accept: false, serverTs: incomingServerTs };
      }
      var maxKnownServerTs = Math.max(
        bucket && bucket.lastServerTs ? Number(bucket.lastServerTs) : 0,
        existingServerTs,
      );
      if (maxKnownServerTs && incomingServerTs <= maxKnownServerTs) {
        return { accept: false, serverTs: incomingServerTs };
      }
      if (bucket && bucket.lastInvalidatedAt) {
        var invalidationServerTs = Number(bucket.lastInvalidatedAt) + Number(bucket.serverClockOffsetMs || 0);
        if (incomingServerTs <= invalidationServerTs) {
          return { accept: false, serverTs: incomingServerTs };
        }
      }
      return { accept: true, serverTs: incomingServerTs };
    }

    // Initial boot() server_bootstrap: reject only if sessionStorage already
    // holds a strictly newer server-stamped summary (e.g. browser bfcache).
    if (incomingServerTs && existingServerTs && incomingServerTs < existingServerTs) {
      return { accept: false, serverTs: incomingServerTs };
    }
    return { accept: true, serverTs: incomingServerTs || null };
  }

  function readDashboardSummaryEntry(explicitUserId) {
    var bucket = userMemoryBucket(explicitUserId);
    if (bucket && bucket.summary && bucket.summary.summary && bucket.summary.ts) {
      return bucket.summary;
    }
    var scope = cacheScope(explicitUserId);
    var key = scope ? DASHBOARD_SUMMARY_CACHE_PREFIX + scope : null;
    if (!key) return null;
    var payload = readSessionObject(key);
    if (!payload || !payload.summary || !payload.ts) return null;
    if (bucket) {
      bucket.summary = payload;
      if (payload.serverTs && Number(payload.serverTs) > Number(bucket.lastServerTs || 0)) {
        bucket.lastServerTs = Number(payload.serverTs);
      }
    }
    return payload;
  }

  function readDashboardSummaryCache() {
    var entry = readDashboardSummaryEntry();
    if (!entry) return null;
    if (Date.now() - Number(entry.ts) > SUMMARY_CACHE_TTL_MS) return null;
    return entry.summary;
  }

  function writeDashboardSummaryCache(summary, options) {
    var explicitUserId = options && options.userId ? options.userId : null;
    var scope = cacheScope(explicitUserId);
    var key = scope ? DASHBOARD_SUMMARY_CACHE_PREFIX + scope : null;
    if (!key || !summary) return;
    var incomingScope = options && options.scope === "lean" ? "lean" : "full";
    var serverTs = options && Number(options.serverTs) ? Number(options.serverTs) : null;
    var bucket = userMemoryBucket(explicitUserId);
    var existing = readDashboardSummaryEntry(explicitUserId);
    // Never overwrite a fresh full summary with a lean summary unless the lean
    // payload has a strictly newer server timestamp.
    if (
      incomingScope === "lean" &&
      existing &&
      existing.scope !== "lean" &&
      Date.now() - Number(existing.ts || 0) <= SUMMARY_CACHE_TTL_MS &&
      (!serverTs || !existing.serverTs || serverTs <= Number(existing.serverTs))
    ) {
      return;
    }
    var entry = {
      ts: Date.now(),
      serverTs: serverTs,
      scope: incomingScope,
      summary: summary,
    };
    if (bucket) {
      bucket.summary = entry;
      if (serverTs && serverTs > Number(bucket.lastServerTs || 0)) {
        bucket.lastServerTs = serverTs;
      }
    }
    writeSessionObject(key, entry);
  }

  function readTutorSessionCacheEntry(projectId) {
    var bucket = userMemoryBucket();
    if (!bucket || !projectId) return null;
    var entry = bucket.tutorSessions[String(projectId)];
    if (!entry || !entry.ts) return null;
    return entry;
  }

  function writeTutorSessionCache(projectId, session) {
    var bucket = userMemoryBucket();
    if (!bucket || !projectId) return;
    bucket.tutorSessions[String(projectId)] = {
      ts: Date.now(),
      session: session || null,
    };
  }

  // Drops the cached tutor session (and any fetch already in flight for it)
  // so the next read revalidates with the server. Used when a session ends or
  // starts outside the Start button, where the cached entry is now wrong.
  function clearTutorSessionCache(projectId) {
    var bucket = userMemoryBucket();
    if (!bucket || !projectId) return;
    var key = String(projectId);
    delete bucket.tutorSessions[key];
    delete bucket.tutorSessionInFlight[key];
    if (!bucket.tutorSessionEpoch) bucket.tutorSessionEpoch = {};
    bucket.tutorSessionEpoch[key] = Number(bucket.tutorSessionEpoch[key] || 0) + 1;
  }

  // Bumped by clearTutorSessionCache; a read that started under an older
  // epoch must not write its (now outdated) result into the cache.
  function tutorSessionEpoch(projectId) {
    var bucket = userMemoryBucket();
    if (!bucket || !projectId) return 0;
    var perProject = bucket.tutorSessionEpoch ? Number(bucket.tutorSessionEpoch[String(projectId)] || 0) : 0;
    return perProject + Number(bucket.tutorSessionEpochAll || 0);
  }

  function invalidateActiveUserDataCache() {
    var scope = cacheScope();
    if (scope) {
      var bucket = userMemoryBucket(scope);
      if (bucket) {
        bucket.lastInvalidatedAt = Date.now();
        bucket.summary = null;
        bucket.summaryInFlight = null;
        bucket.tutorSessions = {};
        bucket.tutorSessionInFlight = {};
        // A read already in flight started before this invalidation; it must
        // not write its result back (see tutorSessionEpoch).
        bucket.tutorSessionEpochAll = Number(bucket.tutorSessionEpochAll || 0) + 1;
      }
    }
    var summaryKey = dashboardSummaryCacheKey();
    if (summaryKey) removeSessionObject(summaryKey);
    var authKey = authSessionCacheKey();
    if (authKey) removeSessionObject(authKey);
  }

  function gamificationCacheKey() {
    var scope = cacheScope();
    if (!scope) return null;
    return GAMIFICATION_CACHE_PREFIX + scope;
  }

  function readGamificationSnapshot() {
    var key = gamificationCacheKey();
    if (!key) return null;
    return readLocalObject(key) || readSessionObject(key);
  }

  function writeGamificationSnapshot(snapshot) {
    var key = gamificationCacheKey();
    if (!key || !snapshot) return;
    writeSessionObject(key, snapshot);
    writeLocalObject(key, snapshot);
  }

  function unlockedKeys(items) {
    if (!Array.isArray(items)) return [];
    return items
      .filter(function (item) {
        return item && item.unlocked && typeof item.key === "string" && item.key;
      })
      .map(function (item) {
        return String(item.key);
      })
      .sort();
  }

  function readGamificationSummary(summary) {
    var gamification = summary && summary.gamification ? summary.gamification : null;
    if (!gamification) return null;
    return {
      xpTotal: Number(gamification.xpTotal || 0),
      level: Math.max(1, Number(gamification.level || 1)),
      levelLabel: gamification.levelLabel ? String(gamification.levelLabel) : "Level 1",
      primaryTrackId: gamification.primaryTrackId ? String(gamification.primaryTrackId) : resolvedCareerPathId(null),
      primaryTrackName: gamification.primaryTrackName ? String(gamification.primaryTrackName) : null,
      achievementKeys: unlockedKeys(gamification.achievements),
      badgeKeys: unlockedKeys(gamification.badges),
    };
  }

  function findUnlockedItem(items, key) {
    if (!Array.isArray(items)) return null;
    for (var index = 0; index < items.length; index += 1) {
      var item = items[index];
      if (item && item.unlocked && item.key === key) return item;
    }
    return null;
  }

  function trackGamificationDelta(summary, location) {
    var current = readGamificationSummary(summary);
    if (!current) return;

    var previous = readGamificationSnapshot();
    if (previous) {
      var previousXp = Number(previous.xpTotal || 0);
      var previousLevel = Math.max(1, Number(previous.level || 1));
      var trackId = current.primaryTrackId || null;
      var trackName = current.primaryTrackName || null;

      if (current.xpTotal !== previousXp) {
        captureEvent("xp_total_changed", {
          location: location || currentPath,
          xp_total: current.xpTotal,
          previous_xp_total: previousXp,
          xp_delta: current.xpTotal - previousXp,
          level: current.level,
          level_label: current.levelLabel,
          career_path_id: trackId,
          primary_track_name: trackName,
        });
      }

      if (current.level > previousLevel) {
        for (var level = previousLevel + 1; level <= current.level; level += 1) {
          captureEvent("xp_level_unlocked", {
            location: location || currentPath,
            level: level,
            level_label: level === current.level ? current.levelLabel : "Level " + level,
            xp_total: current.xpTotal,
            career_path_id: trackId,
            primary_track_name: trackName,
          });
        }
      }

      current.achievementKeys.forEach(function (achievementKey) {
        if (Array.isArray(previous.achievementKeys) && previous.achievementKeys.indexOf(achievementKey) !== -1) return;
        var achievement = findUnlockedItem(summary.gamification && summary.gamification.achievements, achievementKey);
        captureEvent("achievement_unlocked", {
          location: location || currentPath,
          achievement_key: achievementKey,
          achievement_title: achievement && achievement.title ? achievement.title : achievementKey,
          xp_total: current.xpTotal,
          level: current.level,
          level_label: current.levelLabel,
          career_path_id: trackId,
          primary_track_name: trackName,
        });
      });

      current.badgeKeys.forEach(function (badgeKey) {
        if (Array.isArray(previous.badgeKeys) && previous.badgeKeys.indexOf(badgeKey) !== -1) return;
        var badge = findUnlockedItem(summary.gamification && summary.gamification.badges, badgeKey);
        captureEvent("badge_unlocked", {
          location: location || currentPath,
          badge_key: badgeKey,
          badge_title: badge && badge.title ? badge.title : badgeKey,
          xp_total: current.xpTotal,
          level: current.level,
          level_label: current.levelLabel,
          career_path_id: trackId,
          primary_track_name: trackName,
        });
      });

      if (current.primaryTrackId && current.primaryTrackId !== previous.primaryTrackId) {
        captureEvent("career_track_changed", {
          location: location || currentPath,
          career_path_id: current.primaryTrackId,
          previous_career_path_id: previous.primaryTrackId || null,
          primary_track_name: current.primaryTrackName || null,
          xp_total: current.xpTotal,
          level: current.level,
        });
      }
    }

    writeGamificationSnapshot(current);
  }

  function dashboardSnapshotCacheKey(pathname) {
    var scope = cacheScope();
    if (!scope) return null;
    return DASHBOARD_SNAPSHOT_CACHE_PREFIX + scope + ":" + normalizedPath(pathname);
  }

  function clearScopedCaches(scope) {
    if (!scope) return;
    delete MEMORY_CACHE_BY_USER[scope];
    delete HOME_NEWS_WARM_PROMISES[scope];
    removeSessionObject(DASHBOARD_SUMMARY_CACHE_PREFIX + scope);
    removeSessionObject(AUTH_SESSION_CACHE_PREFIX + scope);
    removeStorageKeysWithPrefix(window.sessionStorage, DASHBOARD_SNAPSHOT_CACHE_PREFIX + scope + ":");
    removeStorageKeysWithPrefix(window.sessionStorage, SOCIAL_DRAFTS_CACHE_PREFIX + scope + ":");
    removeStorageKeysWithPrefix(window.localStorage, SOCIAL_DRAFTS_CACHE_PREFIX + scope + ":");
    removeStorageKeysWithPrefix(window.sessionStorage, CHAT_HISTORY_CACHE_PREFIX + scope + ":");
    removeStorageKeysWithPrefix(window.localStorage, CHAT_HISTORY_CACHE_PREFIX + scope + ":");
    removeStorageKeysWithPrefix(window.sessionStorage, HOME_NEWS_CACHE_PREFIX + scope + ":");
    removeStorageKeysWithPrefix(window.localStorage, HOME_NEWS_CACHE_PREFIX + scope + ":");
  }

  function resetCtxIdentity() {
    var previousScope = cacheScope();
    if (previousScope) {
      clearScopedCaches(previousScope);
    }
    ctx.userId = null;
    ctx.authUserId = null;
    ctx.profileUserId = null;
    ctx.handle = null;
    ctx.sessionId = null;
    ctx.projectId = null;
    ctx.avatarUrl = null;
    ctx.email = null;
    ctx.headline = null;
    ctx.published = false;
    ctx.name = "New Learner";
    saveCtx(ctx);
  }

  function socialDraftCacheKey(projectId) {
    var scope = cacheScope();
    if (!scope) return null;
    return SOCIAL_DRAFTS_CACHE_PREFIX + scope + ":" + String(projectId || "none") + ":" + localDayKey();
  }

  function readSocialDraftCache(projectId) {
    var key = socialDraftCacheKey(projectId);
    if (!key) return null;
    var payload = readSessionObject(key) || readLocalObject(key);
    if (!payload || !payload.drafts) return null;
    if (!payloadIsFreshForToday(payload)) return null;
    return payload.drafts;
  }

  function writeSocialDraftCache(projectId, drafts) {
    var key = socialDraftCacheKey(projectId);
    if (!key || !drafts) return;
    var payload = {
      ts: Date.now(),
      dayKey: localDayKey(),
      drafts: drafts,
    };
    writeSessionObject(key, payload);
    writeLocalObject(key, payload);
  }

  function chatHistoryCacheKey(projectId) {
    var scope = cacheScope();
    if (!scope) return null;
    return CHAT_HISTORY_CACHE_PREFIX + scope + ":" + String(projectId || "none");
  }

  function readChatHistoryCache(projectId) {
    var key = chatHistoryCacheKey(projectId);
    if (!key) return null;
    var payload = readSessionObject(key) || readLocalObject(key);
    if (!payload || !payload.ts || !Array.isArray(payload.messages)) return null;
    if (Date.now() - Number(payload.ts) > CHAT_HISTORY_CACHE_TTL_MS) return null;
    return payload.messages;
  }

  function writeChatHistoryCache(projectId, messages) {
    var key = chatHistoryCacheKey(projectId);
    if (!key || !Array.isArray(messages)) return;
    var payload = { ts: Date.now(), messages: messages };
    writeSessionObject(key, payload);
    writeLocalObject(key, payload);
  }

  function homeNewsCacheKey(userId) {
    var scope = cacheScope(userId);
    if (!scope) return null;
    return HOME_NEWS_CACHE_PREFIX + scope + ":" + localDayKey();
  }

  function readHomeNewsCache(userId) {
    var key = homeNewsCacheKey(userId);
    if (!key) return null;
    var payload = readSessionObject(key) || readLocalObject(key);
    if (!payload || !Array.isArray(payload.insights)) return null;
    if (!payloadIsFreshForToday(payload)) return null;
    return payload;
  }

  function writeHomeNewsCache(payload, userId) {
    var key = homeNewsCacheKey(userId);
    if (!key || !payload || !Array.isArray(payload.insights)) return;
    var normalized = {
      ts: Date.now(),
      dayKey: localDayKey(),
      insights: payload.insights,
      source: payload.source || null,
      focusSummary: payload.focusSummary || null,
      briefingFor: payload.briefingFor || null,
    };
    writeSessionObject(key, normalized);
    writeLocalObject(key, normalized);
  }

  function hasMeaningfulDraftText(value) {
    return String(value || "").replace(/\s+/g, " ").trim().length > 20;
  }

  function warmHomeNews(userId, forceRefresh, options) {
    var scope = cacheScope(userId);
    if (!scope) return Promise.resolve(null);
    if (!forceRefresh) {
      var cached = readHomeNewsCache(userId);
      if (cached && Array.isArray(cached.insights) && cached.insights.length) {
        return Promise.resolve(cached);
      }
    }
    if (!forceRefresh && HOME_NEWS_WARM_PROMISES[scope]) return HOME_NEWS_WARM_PROMISES[scope];
    var timeoutMs = options && options.timeoutMs ? Number(options.timeoutMs) : 9000;
    HOME_NEWS_WARM_PROMISES[scope] = postJson("/api/news/recommendations", {
      maxStories: 6,
      preferFresh: Boolean(forceRefresh),
    }, {
      timeoutMs: timeoutMs,
      timeoutMessage: "AI news is taking longer than expected",
    })
      .then(function (fresh) {
        var insights = Array.isArray(fresh && fresh.insights) ? fresh.insights : [];
        if (!insights.length) return null;
        var payload = {
          insights: insights,
          source: fresh && fresh.source ? fresh.source : null,
          focusSummary: fresh && fresh.focusSummary ? fresh.focusSummary : null,
          briefingFor: fresh && fresh.briefingFor ? fresh.briefingFor : null,
        };
        writeHomeNewsCache(payload, userId);
        return readHomeNewsCache(userId) || payload;
      })
      .catch(function () {
        return null;
      })
      .finally(function () {
        delete HOME_NEWS_WARM_PROMISES[scope];
      });
    return HOME_NEWS_WARM_PROMISES[scope];
  }

  function maybeWarmHomeNews(userId) {
    return warmHomeNews(userId, false);
  }

  function socialDraftWarmKey(projectId) {
    var scope = cacheScope();
    if (!scope) return null;
    return scope + ":" + String(projectId || "none") + ":" + localDayKey();
  }

  function warmSocialDrafts(projectId, forceRefresh) {
    var key = socialDraftWarmKey(projectId);
    if (!key) return Promise.resolve(null);
    if (!forceRefresh) {
      var cachedDrafts = readSocialDraftCache(projectId);
      if (cachedDrafts && (hasMeaningfulDraftText(cachedDrafts.linkedin) || hasMeaningfulDraftText(cachedDrafts.x))) {
        return Promise.resolve(cachedDrafts);
      }
    }
    if (!forceRefresh && SOCIAL_DRAFT_WARM_PROMISES[key]) return SOCIAL_DRAFT_WARM_PROMISES[key];
    SOCIAL_DRAFT_WARM_PROMISES[key] = postJson("/api/social/drafts/ideas", { projectId: projectId || null })
      .then(function (ideasResult) {
        var ideas = ideasResult && ideasResult.ideas ? ideasResult.ideas : null;
        if (!ideas) return null;
        var payload = {
          linkedin: typeof ideas.linkedin === "string" ? ideas.linkedin : "",
          x: typeof ideas.x === "string" ? ideas.x : "",
          contextLabel: typeof ideas.contextLabel === "string" ? ideas.contextLabel : "",
          // The learner's real title from the server (null when they gave none).
          authorLabel: typeof ideas.authorLabel === "string" ? ideas.authorLabel : "",
          source: ideasResult && ideasResult.source ? ideasResult.source : "profile_context",
        };
        if (!hasMeaningfulDraftText(payload.linkedin) && !hasMeaningfulDraftText(payload.x)) {
          return null;
        }
        writeSocialDraftCache(projectId, payload);
        return readSocialDraftCache(projectId) || payload;
      })
      .catch(function () {
        return null;
      })
      .finally(function () {
        delete SOCIAL_DRAFT_WARM_PROMISES[key];
      });
    return SOCIAL_DRAFT_WARM_PROMISES[key];
  }

  function maybeWarmSocialDrafts(projectId) {
    return warmSocialDrafts(projectId, false);
  }

  function scheduleLowPriority(task) {
    if (typeof window.requestIdleCallback === "function") {
      window.requestIdleCallback(function () {
        task();
      }, { timeout: 1500 });
      return;
    }
    window.setTimeout(function () {
      task();
    }, 300);
  }

  function topProjectForPrewarm(summary) {
    if (!summary || !Array.isArray(summary.projects) || !summary.projects.length) return null;
    return summary.projects.find(function (project) {
      return project && (project.state === "building" || project.state === "planned" || project.state === "idea");
    }) || summary.projects[0] || null;
  }

  function primeDashboardDailyData(summary) {
    if (!isDashboardPath || !summary) return;
    var prewarmProject = topProjectForPrewarm(summary);
    var prewarmProjectId = prewarmProject && prewarmProject.id ? prewarmProject.id : null;
    var summaryUserId = summary && summary.user && summary.user.id ? String(summary.user.id) : null;

    if (summaryUserId && (!ctx.profileUserId || ctx.profileUserId !== summaryUserId)) {
      ctx.profileUserId = summaryUserId;
      saveCtx(ctx);
    }

    scheduleLowPriority(function () {
      void maybeWarmHomeNews(summaryUserId)
        .then(function () {
          captureEvent("dashboard_news_prewarmed", { source: "background" });
        })
        .catch(function (error) {
          captureEvent("dashboard_news_prewarm_failed", {
            reason: error && error.message ? error.message : "unknown_error",
          });
        });
    });

    scheduleLowPriority(function () {
      void maybeWarmSocialDrafts(prewarmProjectId)
        .then(function () {
          captureEvent("dashboard_social_prewarmed", {
            source: "background",
            has_project: Boolean(prewarmProjectId),
          });
        })
        .catch(function (error) {
          captureEvent("dashboard_social_prewarm_failed", {
            reason: error && error.message ? error.message : "unknown_error",
          });
        });
    });
  }

  function persistDashboardSnapshot(pathname) {
    if (!ENABLE_DASHBOARD_SNAPSHOT_CACHE) return;
    if (!isDashboardPath) return;
    if (isNarrowViewport()) return;
    var key = dashboardSnapshotCacheKey(pathname || currentPath);
    if (!key) return;
    var aside = document.querySelector("aside");
    var main = document.querySelector("main");
    if (!aside || !main) return;
    writeSessionObject(key, {
      ts: Date.now(),
      path: normalizedPath(pathname || currentPath),
      theme: document.documentElement.getAttribute("data-theme") || "light",
      asideClass: aside.className || "",
      mainClass: main.className || "",
      asideHtml: aside.innerHTML || "",
      mainHtml: main.innerHTML || "",
    });
    captureEvent("dashboard_snapshot_persisted", { path: normalizedPath(pathname || currentPath) });
  }

  function showDashboardSkeletons() {
    return;
  }

  function clearDashboardSkeletons() {
    if (!isDashboardPath) return;
    Array.prototype.forEach.call(document.querySelectorAll(".runtime-skeleton"), function (node) {
      node.classList.remove("runtime-skeleton");
    });
  }

  function restoreDashboardSnapshot() {
    if (!ENABLE_DASHBOARD_SNAPSHOT_CACHE) return false;
    if (!isDashboardPath) return false;
    if (isNarrowViewport()) return false;
    var key = dashboardSnapshotCacheKey(currentPath);
    if (!key) return false;
    var payload = readSessionObject(key);
    if (!payload || !payload.ts || !payload.asideHtml || !payload.mainHtml) return false;
    if (Date.now() - Number(payload.ts) > SNAPSHOT_CACHE_TTL_MS) return false;
    var aside = document.querySelector("aside");
    var main = document.querySelector("main");
    if (!aside || !main) return false;
    if (typeof payload.asideClass === "string" && payload.asideClass) aside.className = payload.asideClass;
    if (typeof payload.mainClass === "string" && payload.mainClass) main.className = payload.mainClass;
    aside.innerHTML = payload.asideHtml;
    main.innerHTML = payload.mainHtml;
    enforceLightTheme();
    document.documentElement.setAttribute("data-runtime-ready", "1");
    captureEvent("dashboard_snapshot_restored", { path: currentPath });
    return true;
  }

  function wireDashboardSnapshotPersistence() {
    if (!ENABLE_DASHBOARD_SNAPSHOT_CACHE) return;
    if (!isDashboardPath) return;
    if (isNarrowViewport()) return;
    if (document.documentElement.getAttribute("data-snapshot-cache-wired") === "1") return;
    document.documentElement.setAttribute("data-snapshot-cache-wired", "1");

    document.addEventListener("click", function (event) {
      if (event.defaultPrevented) return;
      if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      var target = event.target;
      if (!target || !target.closest) return;
      var link = target.closest("a[href]");
      if (!link) return;
      if (link.getAttribute("target") === "_blank") return;
      var href = link.getAttribute("href");
      if (!href || href.indexOf("javascript:") === 0) return;
      try {
        var url = new URL(href, window.location.origin);
        var nextPath = normalizedPath(url.pathname);
        if (nextPath === currentPath) return;
        if (nextPath === "/dashboard" || nextPath.indexOf("/dashboard/") === 0) {
          persistDashboardSnapshot(currentPath);
        }
      } catch {
        return;
      }
    }, true);

    window.addEventListener("pagehide", function () {
      persistDashboardSnapshot(currentPath);
    });
  }

  restoredDashboardSnapshot = restoreDashboardSnapshot();
  wireDashboardSnapshotPersistence();
  showDashboardSkeletons();

  function applyCtxImmediately() {
    if (isDashboardPath && !hasAppliedAuthCtx) return;
    if (!isDashboardPath) return;
    var sidebarProfileLink = document.querySelector("[data-sidebar-profile='1']") ||
      document.querySelector("aside a[href='/dashboard/profile/'], aside a[href='/dashboard/profile']");
    if (sidebarProfileLink && ctx && ctx.name) {
      var nameEl = sidebarProfileLink.querySelector("[data-sidebar-profile-name='1']") || sidebarProfileLink.querySelector(".font-medium");
      var roleEl = sidebarProfileLink.querySelector("[data-sidebar-profile-role='1']") || sidebarProfileLink.querySelector(".text-xs");
      if (nameEl) nameEl.textContent = ctx.name;
      if (roleEl && ctx.headline) roleEl.textContent = ctx.headline;
      var sidebarAvatar = sidebarProfileLink.querySelector("img");
      if (sidebarAvatar && ctx.avatarUrl) {
        var safeSidebarAvatar = sanitizeImageUrl(ctx.avatarUrl);
        if (safeSidebarAvatar) sidebarAvatar.setAttribute("src", safeSidebarAvatar);
        sidebarAvatar.setAttribute("alt", ctx.name);
      }
    }
    if (ctx && ctx.handle && ctx.published) {
      Array.prototype.forEach.call(
        document.querySelectorAll("[data-public-profile-link='1'], a[href='/u/alex-chen-ai/'], a[href='/u/test-user-0001/'], a[href='/u/alex-chen-ai'], a[href='/u/test-user-0001']"),
        function (node) {
          setPublicProfileLinkState(node, "/u/" + ctx.handle, true);
        },
      );
    } else {
      Array.prototype.forEach.call(
        document.querySelectorAll("[data-public-profile-link='1'], a[href='/u/alex-chen-ai/'], a[href='/u/test-user-0001/'], a[href='/u/alex-chen-ai'], a[href='/u/test-user-0001']"),
        function (node) {
          setPublicProfileLinkState(node, null, false);
        },
      );
    }
    if (currentPath === "/dashboard/profile" && ctx && ctx.name) {
      var topIdentity = document.querySelector("main .flex.items-center.gap-6");
      if (topIdentity) {
        var identityName = topIdentity.querySelector("h3");
        if (identityName) identityName.textContent = ctx.name;
        if (ctx.email) {
          var identityEmail = Array.prototype.find.call(topIdentity.querySelectorAll("p"), function (node) {
            return (node.textContent || "").indexOf("@") !== -1;
          });
          if (identityEmail) identityEmail.textContent = ctx.email;
        }
      }
      if (ctx.avatarUrl) {
        var safeAvatar = sanitizeImageUrl(ctx.avatarUrl);
        if (safeAvatar) {
          Array.prototype.forEach.call(document.querySelectorAll("main .flex.items-center.gap-6 img, img[src='/assets/avatar.png']"), function (img) {
            img.setAttribute("src", safeAvatar);
            img.setAttribute("alt", ctx.name);
          });
        }
      }
    }
    var sidebarNameNode = document.querySelector("aside a[href='/dashboard/profile/'] .font-medium, aside a[href='/dashboard/profile'] .font-medium");
    var displayName = sidebarNameNode ? (sidebarNameNode.textContent || "").trim() : "";
    if (!displayName && ctx && ctx.name) displayName = ctx.name || "";
    if (displayName) {
      var greetingNode = document.querySelector("[data-dashboard-greeting='1']") ||
        Array.prototype.find.call(document.querySelectorAll("header h1"), function (el) {
          var text = (el.textContent || "").toLowerCase();
          return text.indexOf("good morning") !== -1 || text.indexOf("good afternoon") !== -1 || text.indexOf("good evening") !== -1;
        });
      if (greetingNode) {
        var firstName = displayName.split(" ")[0] || displayName;
        greetingNode.textContent = greetingForLocalTime() + ", " + firstName + " 👋";
      }
    }
    updateSidebarLevelCard(readDashboardSummaryCache());
    renameSocialNavLabels();
  }

  // Patch sidebar from cached ctx immediately (before any async API calls)
  // so users don't see placeholder "Alex Chen" flash on tab switch.
  applyCtxImmediately();

  function byText(selector, text) {
    return Array.prototype.find.call(document.querySelectorAll(selector), function (el) {
      return (el.textContent || "").trim().indexOf(text) !== -1;
    });
  }

  function setText(node, value) {
    if (!node) return;
    node.textContent = value;
  }

  function setHref(node, value) {
    if (!node || !value) return;
    node.setAttribute("href", value);
  }

  // A learner with a published profile gets a link to /u/{handle}; otherwise
  // the link is hidden (never a dead href="#").
  function setPublicProfileLinkState(node, url, enabled) {
    if (!node) return;
    if (enabled && url) {
      node.setAttribute("href", url);
      node.setAttribute("data-analytics-destination", url);
      node.removeAttribute("aria-disabled");
      node.removeAttribute("aria-hidden");
      node.removeAttribute("tabindex");
      node.style.display = "";
      node.classList.remove("opacity-50", "pointer-events-none");
      return;
    }
    node.setAttribute("href", "/dashboard/profile");
    node.setAttribute("data-analytics-destination", "/dashboard/profile");
    node.setAttribute("aria-hidden", "true");
    node.setAttribute("tabindex", "-1");
    node.style.display = "none";
  }

  function renameSocialNavLabels() {
    Array.prototype.forEach.call(
      document.querySelectorAll("a[href='/dashboard/social/'], a[href='/dashboard/social']"),
      function (node) {
        if (typeof node.innerHTML === "string") {
          node.innerHTML = node.innerHTML.replace(/Social Hooks/g, "Social Drafts");
          node.innerHTML = node.innerHTML.replace(/Social Media/g, "Social Drafts");
          node.innerHTML = node.innerHTML.replace(/Social Radar/g, "Social Drafts");
        }
      },
    );

    Array.prototype.forEach.call(
      document.querySelectorAll("a[href='/dashboard/updates/'], a[href='/dashboard/updates']"),
      function (node) {
        if (typeof node.innerHTML === "string") {
          node.innerHTML = node.innerHTML.replace(/Updates/g, "Activity");
          node.innerHTML = node.innerHTML.replace(/fa-solid fa-bell/g, "fa-solid fa-clock-rotate-left");
        }
      },
    );

    Array.prototype.forEach.call(
      document.querySelectorAll(
        "a[href='/dashboard/updates/'], a[href='/dashboard/updates'], a[href='/dashboard/activity/'], a[href='/dashboard/activity']",
      ),
      function (node) {
        Array.prototype.forEach.call(node.querySelectorAll("span"), function (child) {
          var text = (child.textContent || "").trim();
          var className = typeof child.className === "string" ? child.className : "";
          if (!text) {
            if (className.indexOf("bg-red-500") !== -1) child.remove();
            return;
          }
          if (/^[0-9]+$/.test(text) && (className.indexOf("bg-red-500") !== -1 || className.indexOf("text-[10px]") !== -1)) {
            child.remove();
          }
        });
      },
    );

    if (!isDashboardPath) return;
    var nav = document.querySelector("aside nav");
    if (!nav) return;
    var existingAiNews = nav.querySelector("a[href='/dashboard/ai-news/'], a[href='/dashboard/ai-news']");

    if (!existingAiNews) {
      var socialNode = nav.querySelector("a[href='/dashboard/social/'], a[href='/dashboard/social']");
      var aiNewsNode = document.createElement("a");
      aiNewsNode.setAttribute("href", "/dashboard/ai-news/");
      aiNewsNode.className =
        "flex items-center gap-3 px-4 py-2.5 rounded-lg text-gray-400 hover:text-white hover:bg-white/5 transition group";
      aiNewsNode.innerHTML =
        '<i class="fa-solid fa-newspaper w-5 text-center group-hover:text-sky-400 transition-colors"></i> AI News';
      if (socialNode && socialNode.nextSibling) {
        nav.insertBefore(aiNewsNode, socialNode.nextSibling);
      } else {
        nav.appendChild(aiNewsNode);
      }
      existingAiNews = aiNewsNode;
    }

    if (existingAiNews) {
      var aiNewsIcon = existingAiNews.querySelector("i");
      var isAiNewsActive = currentPath === "/dashboard/ai-news";
      if (isAiNewsActive) {
        existingAiNews.className =
          "flex items-center gap-3 px-4 py-2.5 rounded-lg bg-sky-500/20 text-sky-400 border border-sky-500/30";
        if (aiNewsIcon) {
          aiNewsIcon.className = "fa-solid fa-newspaper w-5 text-center font-bold drop-shadow-[0_0_8px_rgba(56,189,248,0.55)]";
        }
      } else {
        existingAiNews.className =
          "flex items-center gap-3 px-4 py-2.5 rounded-lg text-gray-400 hover:text-white hover:bg-white/5 transition group";
        if (aiNewsIcon) {
          aiNewsIcon.className = "fa-solid fa-newspaper w-5 text-center group-hover:text-sky-400 transition-colors";
        }
      }
      if (typeof existingAiNews.textContent === "string" && existingAiNews.textContent.indexOf("AI News") === -1) {
        existingAiNews.appendChild(document.createTextNode(" AI News"));
      }
    }
  }

  function normalizeUrl(value) {
    var raw = typeof value === "string" ? value.trim() : "";
    if (!raw) return "";
    if (!/^https?:\/\//i.test(raw)) {
      raw = "https://" + raw;
    }
    try {
      return new URL(raw).toString();
    } catch {
      return "";
    }
  }

  function escapeHtml(value) {
    return String(value || "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function sanitizeImageUrl(value) {
    var raw = typeof value === "string" ? value.trim() : "";
    if (!raw) return "";
    if (raw.indexOf("/") === 0) return raw;
    if (raw.indexOf("data:image/") === 0) return raw;
    try {
      var parsed = new URL(raw, window.location.origin);
      if (parsed.protocol === "http:" || parsed.protocol === "https:") {
        return parsed.toString();
      }
      return "";
    } catch {
      return "";
    }
  }

  function toast(message, isError) {
    var node = document.createElement("div");
    node.textContent = message;
    node.style.position = "fixed";
    node.style.right = "16px";
    node.style.bottom = "16px";
    node.style.zIndex = "9999";
    node.style.padding = "10px 14px";
    node.style.borderRadius = "10px";
    node.style.fontSize = "12px";
    node.style.border = "1px solid " + (isError ? "rgba(239,68,68,0.5)" : "rgba(34, 69, 232,0.5)");
    node.style.background = isError ? "rgba(127,29,29,0.9)" : "rgba(19, 23, 43,0.9)";
    node.style.color = "#fff";
    document.body.appendChild(node);
    window.setTimeout(function () {
      node.remove();
    }, 2800);
  }

  function renderDashboardHydrationError(err) {
    if (!isDashboardPath) return;
    var main = document.querySelector("[data-dashboard-route='1']") || document.querySelector("main");
    if (!main) return;
    var message = err && err.message ? String(err.message) : "Unknown dashboard runtime error";
    main.innerHTML =
      '<div class="p-6 md:p-10 max-w-3xl mx-auto w-full">' +
      '<section class="glass p-6 rounded-2xl border border-red-300 bg-red-50 text-red-700">' +
      '<h2 class="font-display text-lg font-semibold mb-2">Dashboard module failed to load</h2>' +
      '<p class="text-sm mb-2">' + escapeHtml(message) + "</p>" +
      '<p class="text-xs text-red-600">Reload this page. If it persists, open the Activity tab after refresh to inspect recent errors.</p>' +
      "</section>" +
      "</div>";
  }

  function isUnauthenticatedError(err) {
    if (!err) return false;
    if (err.code === "UNAUTHENTICATED") return true;
    if (typeof err.message === "string" && err.message.toLowerCase().indexOf("sign in required") !== -1) return true;
    return false;
  }

  function isSubscriptionRequiredError(err) {
    if (!err) return false;
    if (err.code === "SUBSCRIPTION_REQUIRED") return true;
    if (typeof err.message === "string" && err.message.toLowerCase().indexOf("free trial") !== -1) return true;
    return false;
  }

  async function performSignOut() {
    captureEvent("auth_sign_out_clicked", { auth_provider: "clerk" });
    MEMORY_CACHE_BY_USER = {};
    SUMMARY_REVALIDATE_LISTENERS = {};
    resetCtxIdentity();
    var posthog = posthogClient();
    if (posthog && typeof posthog.reset === "function") {
      try {
        posthog.reset();
        lastPosthogIdentifiedUserId = null;
      } catch {
        // keep sign-out flow moving even if analytics reset fails
      }
    }
    try {
      if (window.Clerk && typeof window.Clerk.signOut === "function") {
        await window.Clerk.signOut({ redirectUrl: "/" });
        captureEvent("auth_sign_out_completed", { auth_provider: "clerk", method: "clerk_client" });
        return;
      }
    } catch {
      // fall through to sign-out route
    }
    captureEvent("auth_sign_out_fallback_redirect", { auth_provider: "clerk", method: "home_redirect" });
    try {
      window.location.href = "/";
      return;
    } catch {
      captureEvent("auth_sign_out_failed", { auth_provider: "clerk", reason: "redirect_failed" });
      toast("Sign-out unavailable right now. Please retry.", true);
    }
  }

  function ensureGlobalSignOutControl(isSignedIn) {
    var existing = document.getElementById("global-sign-out");
    if (existing) existing.remove();
    return;
  }

  function redirectToSignIn(path) {
    window.location.href = "/sign-in?redirect_url=" + encodeURIComponent(path || "/dashboard/");
  }

  function requestHeaders(json) {
    var headers = {
      "cache-control": "no-store",
    };
    if (json) headers["content-type"] = "application/json";
    return headers;
  }

  var authRequiredPaths = [
    "/dashboard",
    "/dashboard/chat",
    "/dashboard/projects",
    "/dashboard/social",
    "/dashboard/ai-news",
    "/dashboard/updates",
    "/dashboard/profile",
  ];

  function needsAuth() {
    return Array.isArray(authRequiredPaths) && authRequiredPaths.indexOf(currentPath) !== -1;
  }

  function enforceLightTheme() {
    document.documentElement.setAttribute("data-theme", "light");
    document.documentElement.style.colorScheme = "light";
    document.documentElement.style.backgroundColor = "#f8fafc";
  }

  function wireThemeToggle() {
    enforceLightTheme();
    var toggle = document.getElementById("theme-toggle");
    if (toggle) {
      toggle.remove();
    }
  }

  function applyAuthData(data, source) {
    if (!data || !data.auth) return null;
    var incomingUserId = data.auth.userId || null;
    var switchedUser = Boolean(incomingUserId && ctx.userId && incomingUserId !== ctx.userId);
    if (switchedUser) {
      clearScopedCaches(String(ctx.userId));
      ctx.sessionId = null;
      ctx.projectId = null;
      ctx.handle = null;
      ctx.headline = null;
    }
    var acceptSummaryFromData = true;
    if (!switchedUser && (source === "server_bootstrap" || source === "server_bootstrap_nav")) {
      var decision = shouldAcceptBootstrapData(data, source, incomingUserId || ctx.userId);
      if (!decision.accept) {
        if (hasAppliedAuthCtx) {
          return null;
        }
        acceptSummaryFromData = false;
      }
    }
    var bucket = userMemoryBucket(incomingUserId || ctx.userId);
    var serverTs = Number(data.generatedAt || 0) || null;
    if (bucket && serverTs && acceptSummaryFromData) {
      if (source === "server_bootstrap" || source === "network") {
        bucket.serverClockOffsetMs = serverTs - Date.now();
      }
      if (source === "server_bootstrap" || source === "server_bootstrap_nav") {
        bucket.seenBootstrapTimestamps[serverTs] = true;
      }
      if (serverTs > Number(bucket.lastServerTs || 0)) {
        bucket.lastServerTs = serverTs;
      }
    }
    ctx.authUserId = incomingUserId || ctx.authUserId;
    ctx.userId = incomingUserId || ctx.userId;
    if (data.auth.name) ctx.name = data.auth.name;
    if (data.auth.avatarUrl) ctx.avatarUrl = data.auth.avatarUrl;
    if (data.auth.email) ctx.email = data.auth.email;
    if (acceptSummaryFromData && data.summary && data.summary.user && data.summary.user.handle) {
      if (data.summary.user.id) ctx.profileUserId = data.summary.user.id;
      ctx.handle = data.summary.user.handle;
      ctx.headline = headlineForUser(data.summary.user);
      ctx.published = Boolean(data.summary.user.published);
      if (data.summary.user.careerPathId) ctx.careerPathId = data.summary.user.careerPathId;
      if (data.summary.user.avatarUrl) ctx.avatarUrl = data.summary.user.avatarUrl;
      primeDashboardDailyData(data.summary);
    }
    if (acceptSummaryFromData && data.summary) {
      writeDashboardSummaryCache(data.summary, {
        userId: incomingUserId || ctx.userId,
        serverTs: serverTs,
        scope: data.summaryScope === "lean" ? "lean" : "full",
      });
    }
    saveCtx(ctx);
    identifyPosthogUser();
    maybeTrackSignUpCompletion("sync_auth_context");
    if (incomingUserId) {
      writeAuthSessionCache(data, incomingUserId);
    }
    captureEvent("auth_session_synced", {
      scope: "required_path",
      has_summary: Boolean(data.summary),
      source: source || "network",
    });
    hasAppliedAuthCtx = true;
    applyCtxImmediately();
    return data;
  }

  async function syncAuthContext() {
    if (!needsAuth()) return null;
    var cached = readAuthSessionCache();
    if (cached && cached.auth) {
      return applyAuthData(cached, "session_storage");
    }

    var fresh = await getJson("/api/auth/session");
    if (!fresh || !fresh.auth) return null;
    return applyAuthData(fresh, "network");
  }

  async function maybeClaimOnboardingSession() {
    if (!ctx || !ctx.userId) return;
    var sessionToClaim = readPendingOnboardingSessionId();
    if (!sessionToClaim) return;

    try {
      var result = await postJson("/api/onboarding/claim", { sessionId: sessionToClaim });
      if (result && result.session) {
        ctx.sessionId = result.session.id || ctx.sessionId;
        if (result.session.careerPathId) ctx.careerPathId = result.session.careerPathId;
        if (result.session.situation) ctx.situation = result.session.situation;
        if (Array.isArray(result.session.goals)) ctx.onboardingGoals = result.session.goals;
      }
      if (result && result.user) {
        if (result.user.id) ctx.profileUserId = result.user.id;
        if (result.user.handle) ctx.handle = result.user.handle;
        if (result.user.name) ctx.name = result.user.name;
        if (result.user.avatarUrl) ctx.avatarUrl = result.user.avatarUrl;
      }
      saveCtx(ctx);

      try {
        var summaryPayload = await getJson("/api/dashboard/summary");
        if (summaryPayload && summaryPayload.summary) {
          writeDashboardSummaryCache(summaryPayload.summary);
        }
      } catch {
        // Non-blocking refresh.
      }

      clearPendingOnboardingSession();
      captureEvent("onboarding_session_claimed", {
        session_id: sessionToClaim,
        migrated: Boolean(result && result.migrated),
      });
      trackFunnelStep("onboarding_session_claimed", {
        session_id: sessionToClaim,
        migrated: Boolean(result && result.migrated),
      });

      try {
        var params = new URLSearchParams(window.location.search || "");
        if (params.has("onboardingSessionId")) {
          params.delete("onboardingSessionId");
          var nextSearch = params.toString();
          var next = window.location.pathname + (nextSearch ? "?" + nextSearch : "");
          window.history.replaceState({}, "", next);
        }
      } catch {
        return;
      }
    } catch (err) {
      captureEvent("onboarding_session_claim_failed", {
        session_id: sessionToClaim,
        reason: err && err.message ? err.message : "unknown_error",
      });
    }
  }

  function applyLandingAuthUi(summary) {
    if (currentPath !== "/") return;
    var navLogIn = Array.prototype.find.call(document.querySelectorAll("a"), function (node) {
      var text = (node.textContent || "").trim().toLowerCase();
      var href = node.getAttribute("href") || "";
      return text === "log in" || href.indexOf("/sign-in") === 0;
    });
    if (!navLogIn) return;

    var isSignedIn = Boolean((summary && summary.user && summary.user.handle) || ctx.authUserId || ctx.userId);
    if (!isSignedIn) {
      navLogIn.setAttribute("href", "/sign-in?redirect_url=/dashboard/");
      navLogIn.textContent = "Log In";
      return;
    }

    navLogIn.setAttribute("href", "/dashboard/");
    navLogIn.textContent = "Dashboard";
  }

  async function trySyncLandingAuth() {
    if (currentPath !== "/") return;
    try {
      var data = await getJson("/api/auth/session");
      if (data && data.auth) {
        if (data.auth && data.auth.userId) {
          ctx.authUserId = data.auth.userId;
          ctx.userId = data.auth.userId;
        }
        if (data.auth && data.auth.name) ctx.name = data.auth.name;
        if (data.auth && data.auth.avatarUrl) ctx.avatarUrl = data.auth.avatarUrl;
        if (data.summary && data.summary.user && data.summary.user.id) ctx.profileUserId = data.summary.user.id;
        if (data.summary && data.summary.user && data.summary.user.handle) ctx.handle = data.summary.user.handle;
        if (data.summary && data.summary.user && data.summary.user.careerPathId) ctx.careerPathId = data.summary.user.careerPathId;
        if (data.summary && data.summary.user) ctx.published = Boolean(data.summary.user.published);
        saveCtx(ctx);
        identifyPosthogUser();
        maybeTrackSignUpCompletion("landing_auth");
        applyLandingAuthUi(data.summary || null);
        ensureGlobalSignOutControl(true);
        captureEvent("auth_session_synced", { scope: "landing", signed_in: true, has_summary: Boolean(data.summary) });
      } else {
        resetCtxIdentity();
        lastPosthogIdentifiedUserId = null;
        applyLandingAuthUi(null);
        ensureGlobalSignOutControl(false);
        captureEvent("auth_session_synced", { scope: "landing", signed_in: false });
      }
    } catch {
      resetCtxIdentity();
      lastPosthogIdentifiedUserId = null;
      applyLandingAuthUi(null);
      ensureGlobalSignOutControl(false);
      captureEvent("auth_session_sync_failed", { scope: "landing" });
    }
  }

  async function syncOptionalAuthUi() {
    if (needsAuth() || currentPath === "/") return;
    try {
      var data = await getJson("/api/auth/session");
      if (data && data.auth) {
        var previousScope = cacheScope();
        var incomingUserId = data.auth.userId ? String(data.auth.userId) : null;
        if (previousScope && incomingUserId && previousScope !== incomingUserId) {
          clearScopedCaches(previousScope);
        }
        if (data.auth.userId) {
          ctx.authUserId = data.auth.userId;
          ctx.userId = data.auth.userId;
        }
        if (data.auth.name) ctx.name = data.auth.name;
        if (data.auth.avatarUrl) ctx.avatarUrl = data.auth.avatarUrl;
        if (data.auth.email) ctx.email = data.auth.email;
        if (data.summary && data.summary.user && data.summary.user.id) ctx.profileUserId = data.summary.user.id;
        if (data.summary && data.summary.user && data.summary.user.handle) ctx.handle = data.summary.user.handle;
        if (data.summary && data.summary.user && data.summary.user.careerPathId) ctx.careerPathId = data.summary.user.careerPathId;
        if (data.summary && data.summary.user) ctx.published = Boolean(data.summary.user.published);
        saveCtx(ctx);
        identifyPosthogUser();
        maybeTrackSignUpCompletion("optional_auth");
        ensureGlobalSignOutControl(true);
        captureEvent("auth_session_synced", { scope: "optional", signed_in: true });
        return;
      }
    } catch {
      // not signed in
    }
    resetCtxIdentity();
    lastPosthogIdentifiedUserId = null;
    ensureGlobalSignOutControl(false);
    captureEvent("auth_session_synced", { scope: "optional", signed_in: false });
  }

  async function postJson(url, body, options) {
    var payload = body || {};
    if (payload && typeof payload === "object" && !Array.isArray(payload)) {
      var cleaned = {};
      Object.keys(payload).forEach(function (key) {
        var value = payload[key];
        if (value !== null && value !== undefined) {
          cleaned[key] = value;
        }
      });
      payload = cleaned;
    }
    var timeoutMs = options && options.timeoutMs ? Number(options.timeoutMs) : 0;
    var timeoutMessage = options && options.timeoutMessage ? String(options.timeoutMessage) : "Request timed out";
    var controller = typeof AbortController === "function" && timeoutMs > 0 ? new AbortController() : null;
    var timeoutId = null;
    try {
      if (controller) {
        timeoutId = window.setTimeout(function () {
          controller.abort();
        }, timeoutMs);
      }
      var res = await fetch(url, {
        method: "POST",
        headers: requestHeaders(true),
        cache: "no-store",
        credentials: "same-origin",
        body: JSON.stringify(payload),
        signal: controller ? controller.signal : undefined,
      });
      var data = await res.json().catch(function () {
        return {};
      });
      if (!res.ok || !data.ok) {
        var details = data && data.error && data.error.details ? data.error.details : {};
        var message = data && data.error && data.error.message ? data.error.message : "Request failed";
        var err = new Error(message);
        err.code = data && data.error ? data.error.code : "REQUEST_FAILED";
        err.details = details;
        throw err;
      }
      return data;
    } catch (err) {
      if (err && err.name === "AbortError") {
        var timeoutErr = new Error(timeoutMessage);
        timeoutErr.code = "REQUEST_TIMEOUT";
        throw timeoutErr;
      }
      throw err;
    } finally {
      if (timeoutId) {
        window.clearTimeout(timeoutId);
      }
    }
  }

  async function getJson(url) {
    var res = await fetch(url, {
      method: "GET",
      headers: requestHeaders(false),
      cache: "no-store",
      credentials: "same-origin",
    });
    var data = await res.json().catch(function () {
      return {};
    });
    if (!res.ok || !data.ok) {
      var details = data && data.error && data.error.details ? data.error.details : {};
      var message = data && data.error && data.error.message ? data.error.message : "Request failed";
      var err = new Error(message);
      err.code = data && data.error ? data.error.code : "REQUEST_FAILED";
      err.details = details;
      throw err;
    }
    return data;
  }

  function projectStateRank(state) {
    if (state === "showcased") return 5;
    if (state === "built") return 4;
    if (state === "building") return 3;
    if (state === "planned") return 2;
    if (state === "idea") return 1;
    return 0;
  }

  // UX audit F7: "AI Builder" is the legacy default persona written into
  // headline at profile creation — an internal string, never user-chosen.
  // 2026-12-10: no fallback to a learning-path name either; a path is not a
  // title the learner holds. Show their own headline or a neutral word.
  function headlineForUser(user) {
    var headline = user && user.headline ? String(user.headline).trim() : "";
    if (headline && headline.toLowerCase() !== "ai builder") return headline;
    return "Learner";
  }

  function salutationForHour(hour) {
    if (hour >= 5 && hour < 12) return "Good morning";
    if (hour >= 12 && hour < 18) return "Good afternoon";
    return "Good evening";
  }

  function greetingForLocalTime() {
    var now = new Date();
    return salutationForHour(now.getHours());
  }

  function updateSidebarLevelCard(summary) {
    if (!isDashboardPath) return;
    var gamification = summary && summary.gamification ? summary.gamification : null;
    var levelLabel = gamification && gamification.levelLabel ? String(gamification.levelLabel) : "Level 1";
    var subtitle = gamification && gamification.levelSubtitle ? String(gamification.levelSubtitle) : "Starter Builder";
    var progressWidth = String(
      Math.max(
        0,
        Math.min(100, Math.round(gamification && typeof gamification.levelProgressPct === "number" ? gamification.levelProgressPct : 20)),
      ),
    ) + "%";
    var progressText =
      gamification && gamification.levelProgressText
        ? String(gamification.levelProgressText)
        : "Keep shipping to reach Level 2";

    var levelNode = document.querySelector("[data-sidebar-level-label='1']") ||
      Array.prototype.find.call(document.querySelectorAll("aside *"), function (node) {
        var text = (node.textContent || "").trim();
        return /^level\s+\d+$/i.test(text);
      });

    // Course rebuild: the server renders the course level into the card; the
    // XP summary must not overwrite it.
    if (document.querySelector("[data-sidebar-level-source='course']")) return;

    if (levelNode) {
      levelNode.textContent = levelLabel;
      var card = levelNode.closest("[data-sidebar-level-card='1']") || levelNode.closest("div.bg-gradient-to-br");
      if (card) {
        var bodyText = card.querySelector("[data-sidebar-level-subtitle='1']") || card.querySelector("p.text-xs.text-gray-400");
        if (bodyText) bodyText.textContent = subtitle;
        var progressBar = card.querySelector("[data-sidebar-level-progress='1']") || card.querySelector("div.bg-gradient-to-r");
        if (progressBar) progressBar.style.width = progressWidth;
        var progressLabel = card.querySelector("[data-sidebar-level-progress-text='1']") || card.querySelector("p.text-[10px].text-gray-500");
        if (progressLabel) progressLabel.textContent = progressText;
      }
    }
  }

  function updateSharedUserUi(summary) {
    if (!summary || !summary.user) return;
    var user = summary.user;
    var resolvedName = user.name;
    if (ctx && typeof ctx.name === "string" && ctx.name.trim()) {
      resolvedName = ctx.name.trim();
    }
    if (user.id) ctx.profileUserId = user.id;
    ctx.handle = user.handle;
    ctx.name = resolvedName;
    ctx.headline = headlineForUser(user);
    ctx.published = Boolean(user.published);
    if (user.careerPathId) ctx.careerPathId = user.careerPathId;
    if (user.avatarUrl) ctx.avatarUrl = user.avatarUrl;
    saveCtx(ctx);
    maybeWarmHomeNews(user.id ? String(user.id) : (ctx.profileUserId || ctx.userId));

    var sidebarProfileLink = document.querySelector("[data-sidebar-profile='1']") ||
      document.querySelector("aside a[href='/dashboard/profile/'], aside a[href='/dashboard/profile']");
    if (sidebarProfileLink) {
      var nameEl = sidebarProfileLink.querySelector("[data-sidebar-profile-name='1']") || sidebarProfileLink.querySelector(".font-medium");
      var roleEl = sidebarProfileLink.querySelector("[data-sidebar-profile-role='1']") || sidebarProfileLink.querySelector(".text-xs");
      setText(nameEl, resolvedName);
      setText(roleEl, headlineForUser(user));
      var avatar = sidebarProfileLink.querySelector("img");
      if (avatar) {
        avatar.setAttribute("alt", resolvedName);
        if (ctx.avatarUrl) {
          var safeAvatar = sanitizeImageUrl(ctx.avatarUrl);
          if (safeAvatar) avatar.setAttribute("src", safeAvatar);
        }
      }
    }

    var publicProfileLinks = document.querySelectorAll("[data-public-profile-link='1'], a[href='/u/alex-chen-ai/'], a[href='/u/test-user-0001/'], a[href='/u/alex-chen-ai'], a[href='/u/test-user-0001']");
    Array.prototype.forEach.call(publicProfileLinks, function (link) {
      setPublicProfileLinkState(link, user.handle ? "/u/" + user.handle : null, Boolean(user.published));
    });

    var greeting = document.querySelector("[data-dashboard-greeting='1']") ||
      Array.prototype.find.call(document.querySelectorAll("header h1"), function (el) {
        var text = (el.textContent || "").toLowerCase();
        return text.indexOf("good morning") !== -1 || text.indexOf("good afternoon") !== -1 || text.indexOf("good evening") !== -1;
      });

    if (greeting) {
      var firstName = resolvedName.split(" ")[0] || resolvedName;
      greeting.textContent = greetingForLocalTime() + ", " + firstName + " 👋";
    }

    if (ctx.avatarUrl && isDashboardPath) {
      Array.prototype.forEach.call(
        document.querySelectorAll("aside img[src='/assets/avatar.png'], aside a[href='/dashboard/profile'] img[src='/assets/avatar.png'], aside a[href='/dashboard/profile/'] img[src='/assets/avatar.png']"),
        function (node) {
          var safeAvatarValue = sanitizeImageUrl(ctx.avatarUrl);
          if (safeAvatarValue) node.setAttribute("src", safeAvatarValue);
          if (!node.getAttribute("alt")) node.setAttribute("alt", resolvedName);
        },
      );
    }

    if (isDashboardPath) {
      renameSocialNavLabels();
      trackGamificationDelta(summary, currentPath);
      updateSidebarLevelCard(summary);
      var staleSidebarSignOut = document.getElementById("dashboard-sidebar-settings");
      if (staleSidebarSignOut) staleSidebarSignOut.remove();
      var aside = document.querySelector("aside");
      if (aside) {
        Array.prototype.forEach.call(aside.querySelectorAll("a,button"), function (node) {
          var text = (node.textContent || "").trim().toLowerCase();
          if (text === "sign out" || text === "log out") {
            node.remove();
          }
        });
      }
      ensureMobileDashboardNav();
    }
  }

  function ensureDashboardSettingsMenu() {
    return;
  }

  function setMobileNavState(isOpen) {
    document.documentElement.setAttribute("data-mobile-nav", isOpen ? "open" : "closed");
    // Looked up on every call: an in-app page change replaces the header, so
    // a button remembered from an earlier page is no longer the one on screen.
    var toggleButton =
      document.getElementById("dashboard-mobile-nav-toggle") || document.querySelector("[data-mobile-nav-toggle='1']");
    if (toggleButton) {
      toggleButton.setAttribute("aria-expanded", isOpen ? "true" : "false");
      toggleButton.setAttribute("aria-label", isOpen ? "Close menu" : "Open menu");
    }
  }

  // One listener on the document serves every menu button and sidebar link,
  // including the ones React renders after an in-app page change. Listeners
  // attached to the nodes themselves were lost with the old header, which left
  // the menu button dead on phones after the first page change (live
  // 2026-12-10).
  function wireMobileDashboardNavOnce() {
    if (document.documentElement.getAttribute("data-mobile-nav-delegated") === "1") return;
    document.documentElement.setAttribute("data-mobile-nav-delegated", "1");
    document.addEventListener("keydown", function (event) {
      if (document.documentElement.getAttribute("data-mobile-nav") !== "open") return;
      if (event.key === "Escape") {
        setMobileNavState(false);
        var toggle = document.getElementById("dashboard-mobile-nav-toggle");
        if (toggle) toggle.focus();
        return;
      }
      if (event.key !== "Tab") return;
      var items = Array.from(document.querySelectorAll("#dashboard-sidebar a[href], #dashboard-sidebar button"))
        .filter(function (el) { return el.getClientRects().length && !el.disabled; });
      if (!items.length) return;
      var first = items[0], last = items[items.length - 1];
      if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
      if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
    });
    document.addEventListener("click", function (event) {
      var target = event.target;
      if (!target || typeof target.closest !== "function") return;
      if (target.closest("[data-mobile-nav-toggle='1']") || target.closest("[data-mobile-nav-close='1']")) {
        var isOpen = document.documentElement.getAttribute("data-mobile-nav") === "open";
        setMobileNavState(!isOpen);
        var nextFocus = isOpen ? document.querySelector("#dashboard-sidebar [data-mobile-nav-close]") : document.getElementById("dashboard-mobile-nav-toggle");
        if (nextFocus && nextFocus.focus) nextFocus.focus();
        captureEvent("dashboard_mobile_nav_toggled", { is_open: !isOpen });
        return;
      }
      var link = target.closest("a[href]");
      if (link && link.closest("[data-gemini-shell='1'] > aside")) {
        setMobileNavState(false);
      }
    });
  }

  function ensureMobileDashboardNav() {
    if (!isDashboardPath) return;
    var shell = document.querySelector("[data-gemini-shell='1']");
    if (!shell) return;
    var aside = shell.querySelector(":scope > aside");
    var main = shell.querySelector(":scope > main");
    if (!aside || !main) return;

    var header = main.querySelector(":scope > header");
    if (!header) return;

    wireMobileDashboardNavOnce();

    if (!isNarrowViewport()) {
      document.documentElement.setAttribute("data-mobile-nav", "closed");
      var desktopOverlay = document.querySelector(".dashboard-mobile-nav-overlay");
      if (desktopOverlay) desktopOverlay.remove();
      var desktopToggle = document.getElementById("dashboard-mobile-nav-toggle") || header.querySelector("[data-mobile-nav-toggle='1']");
      if (desktopToggle && desktopToggle.getAttribute("data-mobile-nav-generated") === "1") {
        desktopToggle.remove();
      }
      return;
    }

    var existingOverlay = document.querySelector(".dashboard-mobile-nav-overlay");
    if (!existingOverlay) {
      var overlay = document.createElement("button");
      overlay.type = "button";
      overlay.className = "dashboard-mobile-nav-overlay";
      overlay.setAttribute("aria-label", "Close menu");
      overlay.setAttribute("data-mobile-nav-overlay", "1");
      overlay.addEventListener("click", function () {
        setMobileNavState(false);
      });
      document.body.appendChild(overlay);
    }

    var toggleButton = document.getElementById("dashboard-mobile-nav-toggle");
    if (!toggleButton) {
      toggleButton = header.querySelector("[data-mobile-nav-toggle='1']");
    }
    if (!toggleButton) {
      toggleButton = document.createElement("button");
      toggleButton.id = "dashboard-mobile-nav-toggle";
      toggleButton.type = "button";
      toggleButton.setAttribute("data-mobile-nav-toggle", "1");
      toggleButton.setAttribute("data-mobile-nav-generated", "1");
      toggleButton.setAttribute("aria-controls", "dashboard-sidebar");
      toggleButton.setAttribute("aria-expanded", "false");
      toggleButton.setAttribute("aria-label", "Open menu");
      toggleButton.className = "inline-flex h-9 w-9 items-center justify-center rounded-lg border border-white/15 bg-white/5 text-gray-200";
      toggleButton.innerHTML = '<i class="fa-solid fa-bars text-sm"></i>';
    }

    if (toggleButton.parentElement !== header && toggleButton.getAttribute("data-mobile-nav-generated") === "1") {
      header.insertBefore(toggleButton, header.firstChild);
    }

    if (!isNarrowViewport()) {
      setMobileNavState(false);
    } else if (!document.documentElement.getAttribute("data-mobile-nav")) {
      setMobileNavState(false);
    } else {
      setMobileNavState(document.documentElement.getAttribute("data-mobile-nav") === "open");
    }

    if (document.documentElement.getAttribute("data-mobile-nav-resize-wired") !== "1") {
      document.documentElement.setAttribute("data-mobile-nav-resize-wired", "1");
      window.addEventListener("resize", function () {
        if (!isDashboardPath) return;
        ensureMobileDashboardNav();
      });
    }
  }

  async function ensureSession() {
    if (ctx.sessionId && ctx.sessionToken) {
      return {
        id: ctx.sessionId,
        userId: ctx.userId,
        token: ctx.sessionToken,
        onboardingOptions: ctx.onboardingOptions || [],
      };
    }
    if (ctx.sessionId && !ctx.sessionToken) {
      ctx.sessionId = null;
      saveCtx(ctx);
    }

    var baseHandle = ctx.name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 32) || "learner";

    var data = await postJson("/api/onboarding/start", {
      name: ctx.name,
      handleBase: baseHandle,
      careerPathId: resolvedCareerPathId(null),
      avatarUrl: ctx.avatarUrl || null,
      acquisition: readAttributionEnvelope() || undefined,
    });
    if (!data || !data.session || !data.session.id || !data.sessionToken) {
      throw new Error("Unable to initialize onboarding session");
    }

    ctx.sessionId = data.session.id;
    ctx.sessionToken = data.sessionToken;
    if (data.user && data.user.id) {
      ctx.profileUserId = data.user.id;
      if (!ctx.userId) ctx.userId = data.user.id;
    }
    if (data.user && data.user.handle) ctx.handle = data.user.handle;
    if (data.user && data.user.name) ctx.name = data.user.name;
    if (data.user && data.user.avatarUrl) ctx.avatarUrl = data.user.avatarUrl;
    if (Array.isArray(data.onboardingOptions)) ctx.onboardingOptions = data.onboardingOptions;
    saveCtx(ctx);
    identifyPosthogUser();
    captureEvent("onboarding_session_initialized", {
      session_id: data.session.id,
      career_path_id: resolvedCareerPathId(null),
      source: "onboarding_start",
    });
    trackFunnelStep("onboarding_session_initialized", {
      session_id: data.session.id,
      career_path_id: resolvedCareerPathId(null),
      source: "onboarding_start",
    });

    return {
      id: data.session.id,
      userId: data.session.userId || ctx.userId,
      token: data.sessionToken,
      onboardingOptions: Array.isArray(data.onboardingOptions) ? data.onboardingOptions : [],
    };
  }

  async function fetchFreshDashboardSummary(sourceLabel) {
    var bucket = userMemoryBucket();
    if (bucket && bucket.summaryInFlight) {
      return bucket.summaryInFlight;
    }

    var requestPromise = (async function () {
      try {
        var response = await getJson("/api/dashboard/summary");
        if (response && response.summary) {
          var serverTs = Number(response.generatedAt || 0) || null;
          if (bucket && serverTs) {
            bucket.serverClockOffsetMs = serverTs - Date.now();
          }
          writeDashboardSummaryCache(response.summary, { serverTs: serverTs, scope: "full" });
          captureEvent("dashboard_summary_loaded", { source: sourceLabel || "network" });
          primeDashboardDailyData(response.summary);
        }
        return response.summary;
      } catch (err) {
        if (isSubscriptionRequiredError(err)) {
          return null;
        }
        if (!isUnauthenticatedError(err)) {
          throw err;
        }
        await ensureSession();
        var retry;
        try {
          retry = await getJson("/api/dashboard/summary");
        } catch (retryErr) {
          if (isSubscriptionRequiredError(retryErr)) {
            return null;
          }
          throw retryErr;
        }
        if (retry && retry.summary) {
          var retryServerTs = Number(retry.generatedAt || 0) || null;
          if (bucket && retryServerTs) {
            bucket.serverClockOffsetMs = retryServerTs - Date.now();
          }
          writeDashboardSummaryCache(retry.summary, { serverTs: retryServerTs, scope: "full" });
          captureEvent("dashboard_summary_loaded", { source: "network_after_session" });
          primeDashboardDailyData(retry.summary);
        }
        return retry.summary;
      }
    })().finally(function () {
      if (bucket && bucket.summaryInFlight === requestPromise) {
        bucket.summaryInFlight = null;
      }
    });

    if (bucket) {
      bucket.summaryInFlight = requestPromise;
    }
    return requestPromise;
  }

  async function getDashboardSummary(options) {
    var requireFull = Boolean(options && options.requireFull);
    var entry = readDashboardSummaryEntry();
    if (entry && entry.summary && (!requireFull || entry.scope !== "lean")) {
      var ageMs = Date.now() - Number(entry.ts || 0);
      if (ageMs <= SUMMARY_CACHE_TTL_MS) {
        captureEvent("dashboard_summary_cache_hit", { source: "memory_or_session" });
        primeDashboardDailyData(entry.summary);
        return entry.summary;
      }
      if (ageMs <= SUMMARY_STALE_TTL_MS) {
        // Stale-while-revalidate: paint immediately from the last known
        // summary, refresh in the background, and re-render active UI when the
        // fresh summary differs.
        var staleFingerprint = summaryFingerprint(entry.summary);
        var startedPath = currentPath;
        captureEvent("dashboard_summary_cache_hit", { source: "stale_while_revalidate" });
        primeDashboardDailyData(entry.summary);
        void fetchFreshDashboardSummary("background_revalidate")
          .then(function (freshSummary) {
            if (!freshSummary) return;
            if (summaryFingerprint(freshSummary) === staleFingerprint) return;
            updateSharedUserUi(freshSummary);
            if (currentPath === startedPath && typeof SUMMARY_REVALIDATE_LISTENERS[startedPath] === "function") {
              try {
                SUMMARY_REVALIDATE_LISTENERS[startedPath](freshSummary);
              } catch {
                // Revalidation UI update must never throw into unhandled rejection.
              }
            }
          })
          .catch(function () {
            return null;
          });
        return entry.summary;
      }
    }

    return fetchFreshDashboardSummary("network");
  }

  // The learner's active project, chosen the same way as the server
  // (app/dashboard/_lib.ts): the open project touched most recently. Only
  // without an open project does a finished one stand in. Before, a finished
  // project outranked the one in progress, so Chat could open an old session.
  function pickPrimaryProject(projects, preferredId) {
    var list = (projects || []).filter(function (project) {
      return project && project.state !== "archived";
    });
    if (preferredId) {
      for (var i = 0; i < list.length; i += 1) {
        if (String(list[i].id) === String(preferredId)) return list[i];
      }
    }
    var open = list.filter(function (project) {
      return project.state === "building" || project.state === "planned" || project.state === "idea";
    });
    if (open.length) {
      return open.reduce(function (best, project) {
        var bestAt = Date.parse(best.updatedAt || "") || 0;
        var projectAt = Date.parse(project.updatedAt || "") || 0;
        return projectAt > bestAt ? project : best;
      }, open[0]);
    }
    var ranked = list.slice().sort(function (a, b) {
      return projectStateRank(b.state) - projectStateRank(a.state);
    });
    return ranked.length ? ranked[0] : null;
  }

  async function ensurePrimaryProject(summary, preferredId) {
    var projects = (summary && summary.projects) || [];
    var primary = pickPrimaryProject(projects, preferredId);

    if (primary) {
      ctx.projectId = primary.id;
      saveCtx(ctx);
      return primary;
    }

    var recommendation = summary && Array.isArray(summary.moduleRecommendations) && summary.moduleRecommendations.length
      ? summary.moduleRecommendations[0]
      : null;
    // Naming-collision guard (external QA finding A): a project title must
    // never be a module name (or a superset of one) — module identity lives
    // in the description, the title stays plan/outcome-oriented.
    var title = "Starter AI Build";
    var description = recommendation && recommendation.title
      ? "Starter project for the " + recommendation.title + " module — collect proof artifacts as you go."
      : "Starter project generated from your onboarding path to begin collecting proof artifacts.";

    var created = await postJson("/api/projects", {
      title: title,
      description: description,
      userId: ctx.userId,
      slug: "starter-build",
    });
    ctx.projectId = created.project.id;
    saveCtx(ctx);
    return created.project;
  }

  async function hydrateDashboardHome() {
    captureEvent("dashboard_tab_viewed", { tab: "home" });
    var summary = await getDashboardSummary({ requireFull: true });
    // A brand-new account (no onboarding yet) has no summary; normalize so the
    // home tab renders its empty states instead of crashing the module.
    summary = summary || {};
    summary.user = summary.user || { goals: [], skills: [] };
    summary.projects = summary.projects || [];
    summary.latestEvents = summary.latestEvents || [];
    summary.moduleRecommendations = summary.moduleRecommendations || [];
    var summaryUserId = summary.user.id ? String(summary.user.id) : null;
    updateSharedUserUi(summary);
    var topRecommendation = Array.isArray(summary.moduleRecommendations) && summary.moduleRecommendations.length
      ? summary.moduleRecommendations[0]
      : null;

    var projects = summary.projects || [];
    // Same picks as the server render (app/dashboard/_lib.ts): the home is
    // shown before this runtime runs, so a different pick here would swap the
    // card under the learner. Active = the open project touched most recently
    // (ties keep the newest-first order); completed = built or showcased only.
    var activeProject = projects.reduce(function (best, project) {
      if (!(project.state === "building" || project.state === "planned" || project.state === "idea")) return best;
      if (!best) return project;
      var projectTime = Date.parse(project.updatedAt || "");
      var bestTime = Date.parse(best.updatedAt || "");
      return projectTime > bestTime ? project : best;
    }, null);

    var completed = projects.find(function (project) {
      return project.state === "built" || project.state === "showcased";
    }) || null;
    // Social drafts keep their earlier source project when nothing is open.
    var socialSourceProject = activeProject || projects[0] || null;

    var activeCard = activeProject;
    if (!activeCard && topRecommendation) {
      activeCard = {
        id: null,
        title: "Module: " + topRecommendation.title,
        description: topRecommendation.summary,
        buildLog: [],
      };
    }
    if (!activeCard) {
      activeCard = {
        id: null,
        title: "Module: Introduction to LLMs",
        description: "Start this module to build LLM fundamentals and ship your first practical artifact.",
        buildLog: [],
      };
    }

    function normalizeInlineText(value) {
      return String(value || "")
        .replace(/\s+/g, " ")
        .trim();
    }

    function summarizeText(value, maxChars) {
      var cleaned = normalizeInlineText(value);
      if (!cleaned) return "";
      if (!maxChars || cleaned.length <= maxChars) return cleaned;
      return cleaned.slice(0, Math.max(0, maxChars - 3)).trim() + "...";
    }

    // Chat/event-log bookkeeping must never surface as hero copy (live E2E
    // fix 2026-07-07 finding #3: "start here: AI Tutor reply generated for:
    // hey"). Mirrors sanitizeDashboardCopy in apps/web/lib/dashboard-copy.ts.
    // Mirrors briefStep in lib/dashboard-copy.ts.
    function briefStep(value) {
      var firstLine = value.trim().split(/\r?\n/, 1)[0].trim();
      var headline = firstLine.split(/\.\s+(?=[A-Z0-9“"])/, 1)[0];
      if (headline.length <= 96) return headline;
      var excerpt = headline.slice(0, 96);
      var boundary = excerpt.lastIndexOf(" ");
      return (boundary > 44 ? excerpt.slice(0, boundary) : excerpt).trimEnd() + "…";
    }
    function isDashboardCopyNoise(value) {
      var lowered = normalizeInlineText(value).toLowerCase();
      if (!lowered) return false;
      return (
        lowered.indexOf("memory.refresh") !== -1 ||
        lowered.indexOf("ai tutor reply generated") !== -1 ||
        lowered.indexOf("reply generated for") !== -1 ||
        lowered.indexOf("tutor reply generated") !== -1 ||
        lowered.indexOf("generation completed") !== -1 ||
        lowered.indexOf("artifact generated") !== -1
      );
    }

    var narrowViewport = isNarrowViewport();

    // The hero speaks in product copy only. Event-log, build-log and chat
    // lines are bookkeeping ("project.chat completed", "User message: ...")
    // and leaked here in live QA on 2026-12-08, so they no longer feed it.
    var todayUpdateText = summarizeText(
      (summary.dailyUpdate && !isDashboardCopyNoise(summary.dailyUpdate.summary) && summary.dailyUpdate.summary) ||
      "Open your project to review the brief and add your work.",
      180,
    );
    var projectSteps = activeProject && Array.isArray(activeProject.moduleSteps) ? activeProject.moduleSteps : [];
    var nextStep = projectSteps.find(function (step) { return step.status === "in_progress"; }) ||
      projectSteps.find(function (step) { return step.status === "not_started"; });
    var continuationText = nextStep && nextStep.title && !isDashboardCopyNoise(nextStep.title)
      ? "Next up · " + briefStep(nextStep.title)
      : todayUpdateText;

    // Self-healing render (same pattern as hydrateAiNewsPage): every DOM
    // write lives in renderHome(), which re-queries the LIVE nodes each run.
    // The payload (summary-derived copy above + the async tweet/news results
    // below) stays in memory so a clobbered subtree re-renders without any
    // network call.
    var homeRenderState = {
      tweetText: null,
      newsInsights: null,
      newsUnavailableReason: null,
      clobberRecheckScheduled: false,
    };

    function homeOutputStillRendered() {
      var marker = document.querySelector("[data-dashboard-home-rendered='1']");
      return Boolean(marker && marker.isConnected);
    }

    function renderHome() {
    var tutorBanner = document.querySelector("[data-dashboard-home-hero='1']");
    if (tutorBanner) {
      setText(tutorBanner.querySelector("[data-work-label]"), activeProject ? "Your current project" : "Suggested module");
      setText(tutorBanner.querySelector("h2"), (activeProject && activeProject.title) || (topRecommendation && topRecommendation.title) || "Introduction to LLMs");
      setText(tutorBanner.querySelector("p"), continuationText);
      setText(tutorBanner.querySelector("[data-dashboard-home-hero-cta]"), activeProject ? "Continue project" : "Start a project");
    }

    var cards = document.querySelectorAll("[data-dashboard-home-card='1']");
    if (cards[0] && activeCard) {
      var title = cards[0].querySelector("h3");
      var desc = cards[0].querySelector("p.text-xs");
      setText(title, activeCard.title || "Introduction to LLMs");
      setText(desc, activeCard.description || "Start this module to build LLM fundamentals and ship your first practical artifact.");
      setHref(cards[0], "/dashboard/projects/");
    }

    if (cards[1] && completed) {
      var title2 = cards[1].querySelector("h3");
      var desc2 = cards[1].querySelector("p.text-xs");
      setText(title2, completed.title);
      setText(desc2, completed.description);
      setHref(cards[1], "/dashboard/projects/");
    }

    var skillStack = document.querySelector("[data-dashboard-home-skills='1']") || Array.prototype.find.call(document.querySelectorAll("section .glass.p-6.rounded-xl"), function (node) {
      return (node.textContent || "").indexOf("Add Target Skill") !== -1;
    });
    var hasVerifiedSkills = Boolean(summary.user && Array.isArray(summary.user.skills) && summary.user.skills.some(function (skill) {
      return skill && skill.status === "verified";
    }));
    var skillHeading = document.querySelector("[data-dashboard-home-section='skills'] h2");
    if (skillHeading) {
      skillHeading.innerHTML = '<i class="fa-solid fa-layer-group text-teal-400"></i> ' + (hasVerifiedSkills ? "Verified Skill Stack" : "Starter Skill Plan");
    }

    // Cross-surface coherence (external QA finding B): the home skill pills
    // mirror the server render — only BUILT/VERIFIED skills show (the states
    // the workbench's verification gating actually awards). The old static
    // skill.score percent implied module progress it never measured.
    var provenSkills = summary.user && Array.isArray(summary.user.skills)
      ? summary.user.skills.filter(function (skill) {
          return skill && (skill.status === "verified" || skill.status === "built");
        })
      : [];
    if (skillStack && provenSkills.length) {
      var addTarget = Array.prototype.find.call(skillStack.children, function (child) {
        return (child.textContent || "").indexOf("Add Target Skill") !== -1;
      });
      skillStack.innerHTML = "";
      provenSkills.slice(0, 3).forEach(function (skill, index) {
        var pill = document.createElement("div");
        if (index === 0 && skill.status === "verified") {
          pill.className = "flex border border-emerald-500/30 bg-emerald-500/10 rounded-full items-center pl-1 pr-3 py-1";
          pill.innerHTML = '<img src="/assets/badge.png" class="w-6 h-6 mr-1" alt="verified"><span class="text-xs font-medium text-emerald-400"></span>';
          var label = pill.querySelector("span");
          setText(label, skill.skill + " (Verified)");
        } else {
          pill.className = "flex border border-white/10 bg-white/5 rounded-full items-center px-3 py-1.5";
          pill.innerHTML = '<span class="text-xs text-gray-300"></span>';
          var text = skill.skill + (skill.status === "verified" ? " (Verified)" : " (Built)");
          setText(pill.querySelector("span"), text);
        }
        skillStack.appendChild(pill);
      });

      if (addTarget) skillStack.appendChild(addTarget);
    } else if (skillStack && Array.isArray(summary.moduleRecommendations) && summary.moduleRecommendations.length) {
      var addTargetSkill = Array.prototype.find.call(skillStack.children, function (child) {
        return (child.textContent || "").toLowerCase().indexOf("keep building") !== -1 || (child.textContent || "").indexOf("Add Target Skill") !== -1;
      });
      skillStack.innerHTML = "";
      summary.moduleRecommendations.slice(0, 3).forEach(function (track, index) {
        var fallback = document.createElement("div");
        fallback.className = index === 0
          ? "flex border border-emerald-500/30 bg-emerald-500/10 rounded-full items-center px-3 py-1.5"
          : "flex border border-white/10 bg-white/5 rounded-full items-center px-3 py-1.5";
        fallback.innerHTML = '<span class="text-xs ' + (index === 0 ? "text-emerald-400" : "text-gray-300") + '"></span>';
        setText(fallback.querySelector("span"), track.title + (index === 0 ? " · Module (Start here)" : " · Module (Next)"));
        skillStack.appendChild(fallback);
      });
      if (addTargetSkill) skillStack.appendChild(addTargetSkill);
    }

    var socialQuote = document.querySelector("[data-dashboard-home-social-quote='1']") || document.querySelector("section p.text-sm.text-gray-300.mb-4.italic");
    var socialSection = socialQuote ? socialQuote.closest("section") : null;
    var socialCta = document.querySelector("[data-dashboard-home-social-cta='1']") || (socialSection ? socialSection.querySelector("a[href='/dashboard/social/'], a[href='/dashboard/social']") : null);
    if (socialCta) {
      setHref(socialCta, "/dashboard/social/");
      socialCta.textContent = "Open Social Drafts";
    }

    function applySocialQuote(tweetText) {
      if (!socialQuote) return;
      var normalized = summarizeText(tweetText, narrowViewport ? 132 : 200);
      if (!normalized) return;
      socialQuote.textContent = '"' + normalized + '"';
    }

    async function loadHomeTweetDraft(projectId) {
      var drafts = await warmSocialDrafts(projectId, false);
      var tweetIdea = drafts && typeof drafts.x === "string" ? drafts.x : "";
      if (!normalizeInlineText(tweetIdea)) {
        throw new Error("Tweet draft not returned");
      }
      // Memory first: a clobber recovery re-applies this without refetching.
      homeRenderState.tweetText = tweetIdea;
      applySocialQuote(tweetIdea);
    }

    if (socialQuote) {
      var socialProjectId = socialSourceProject && socialSourceProject.id ? socialSourceProject.id : null;
      if (normalizeInlineText(homeRenderState.tweetText || "")) {
        // Re-render after clobber: the tweet is already in memory.
        applySocialQuote(homeRenderState.tweetText);
      } else {
        var cachedDrafts = readSocialDraftCache(socialProjectId);
        var cachedTweet = cachedDrafts && typeof cachedDrafts.x === "string" ? cachedDrafts.x : "";
        if (normalizeInlineText(cachedTweet)) {
          homeRenderState.tweetText = cachedTweet;
          applySocialQuote(cachedTweet);
        } else {
          applySocialQuote("Generating today's tweet draft from your latest project context.");
          void loadHomeTweetDraft(socialProjectId).catch(function () {
            applySocialQuote("Social drafts are unavailable right now. Open Social Drafts to regenerate.");
          });
        }
      }
    }

    var updatesSection = document.querySelector("[data-home-ai-news='1']") || Array.prototype.find.call(document.querySelectorAll("section"), function (section) {
      var text = (section.textContent || "").toLowerCase();
      return text.indexOf("ai updates") !== -1 || text.indexOf("view inbox") !== -1 || text.indexOf("ai news") !== -1;
    });
    if (updatesSection) {
      var updatesTitle = updatesSection.querySelector("h2");
      if (updatesTitle) {
        updatesTitle.innerHTML = '<i class="fa-solid fa-newspaper text-sky-400"></i> AI News';
      }

      var updatesLink = updatesSection.querySelector("a[href='/dashboard/updates/'], a[href='/dashboard/updates']");
      if (updatesLink) {
        setHref(updatesLink, "/dashboard/ai-news/");
        updatesLink.textContent = "View all";
      }

      var updatesList = updatesSection.querySelector("[data-dashboard-home-news-list='1']") || updatesSection.querySelector(".space-y-3");
      if (updatesList) {
        var desiredHomeNewsCount = narrowViewport ? 2 : 3;

        function normalizeHomeNews(insights) {
          var rows = Array.isArray(insights) ? insights.slice(0, desiredHomeNewsCount) : [];
          return rows
            .map(function (insight) {
              return {
                title: normalizeInlineText(insight && insight.title ? insight.title : ""),
                summary: normalizeInlineText(insight && insight.summary ? insight.summary : ""),
                source: normalizeInlineText(insight && insight.source ? insight.source : "AI News"),
              };
            })
            .filter(function (story) {
              return Boolean(story.title);
            })
            .slice(0, desiredHomeNewsCount);
        }

        function renderHomeNews(insights, unavailableReason) {
          // Memory first: a clobber recovery re-renders these stories as-is.
          homeRenderState.newsInsights = Array.isArray(insights) ? insights : [];
          homeRenderState.newsUnavailableReason = unavailableReason || null;
          var rows = normalizeHomeNews(insights);
          var isLoading = unavailableReason && unavailableReason.toLowerCase().indexOf("generating") !== -1;
          if (isLoading && !rows.length) {
            updatesList.innerHTML =
              '<a href="/dashboard/ai-news/" class="block glass p-4 rounded-xl border border-sky-500/20 bg-sky-500/5 hover:bg-white/5 transition flex gap-3" data-analytics-event="dashboard_ai_news_story_clicked" data-analytics-location="dashboard_home" data-analytics-story-index="0" data-analytics-story-state="loading" data-analytics-destination="/dashboard/ai-news/">' +
              '<div class="w-8 h-8 rounded shrink-0 bg-sky-500/20 flex items-center justify-center text-sky-400">' +
              '<span class="runtime-loader-spinner runtime-loader-spinner-sm"></span></div>' +
              "<div>" +
              '<h4 class="font-medium text-white text-sm mb-0.5">Generating AI News</h4>' +
              '<p class="text-xs text-gray-400 line-clamp-2">' + escapeHtml(unavailableReason || "Preparing today's AI news briefing.") + "</p>" +
              '<p class="text-[10px] text-sky-300 mt-1">Loading</p>' +
              "</div></a>";
            bindDatasetAnalytics(updatesList);
            return;
          }
          while (rows.length < desiredHomeNewsCount) {
            rows.push({
              title: isLoading ? "Generating AI News" : "AI News unavailable",
              summary: unavailableReason || "News generation is currently unavailable. Open AI News to retry.",
              source: isLoading ? "Loading" : "Error",
            });
          }
          updatesList.innerHTML = rows
            .map(function (story, index) {
              return (
                '<a href="/dashboard/ai-news/" class="block glass p-4 rounded-xl border border-sky-500/20 bg-sky-500/5 hover:bg-white/5 transition flex gap-3" data-analytics-event="dashboard_ai_news_story_clicked" data-analytics-location="dashboard_home" data-analytics-story-index="' + String(index + 1) + '" data-analytics-story-title="' + escapeHtml(story.title) + '" data-analytics-story-source="' + escapeHtml(story.source) + '" data-analytics-destination="/dashboard/ai-news/">' +
                '<div class="w-8 h-8 rounded shrink-0 bg-sky-500/20 flex items-center justify-center text-sky-400">' +
                '<i class="fa-solid fa-newspaper text-xs"></i></div>' +
                "<div>" +
                '<h4 class="font-medium text-white text-sm mb-0.5">' + escapeHtml(story.title) + "</h4>" +
                '<p class="text-xs text-gray-400 line-clamp-2">' + escapeHtml(story.summary || "Open AI News to review the full recommendation.") + "</p>" +
                '<p class="text-[10px] text-sky-300 mt-1">' + escapeHtml(story.source) + "</p>" +
                "</div></a>"
              );
            })
            .join("");
          bindDatasetAnalytics(updatesList);
        }

        async function refreshHomeNews() {
          var fresh = await warmHomeNews(summaryUserId, false);
          var insights = Array.isArray(fresh && fresh.insights) ? fresh.insights : [];
          if (!insights.length) {
            throw new Error("No news insights returned");
          }
          renderHomeNews(insights);
          captureEvent("ai_news_loaded", {
            location: "dashboard_home",
            source: "network",
            stories_count: insights.length,
          });
        }

        if (Array.isArray(homeRenderState.newsInsights) && homeRenderState.newsInsights.length) {
          // Re-render after clobber: stories are already in memory, no network.
          renderHomeNews(homeRenderState.newsInsights, homeRenderState.newsUnavailableReason);
        } else {
          var cachedNews = readHomeNewsCache(summaryUserId);
          if (cachedNews && Array.isArray(cachedNews.insights) && cachedNews.insights.length) {
            renderHomeNews(cachedNews.insights);
            captureEvent("ai_news_loaded", {
              location: "dashboard_home",
              source: "cache",
              stories_count: cachedNews.insights.length,
            });
          } else {
            renderHomeNews([], "Generating today's AI news briefing. Open AI News for live status.");
            void refreshHomeNews().catch(function (err) {
              captureEvent("ai_news_load_failed", {
                location: "dashboard_home",
                source: "network",
                reason: err && err.message ? String(err.message) : "unknown_error",
              });
              renderHomeNews([], err && err.message ? String(err.message) : "Unable to load AI News.");
            });
          }
        }
      }
    }

    Array.prototype.forEach.call(document.querySelectorAll("header a, header button"), function (node) {
      var label = (node.textContent || "").trim().toLowerCase();
      if (label.indexOf("view talent board") !== -1) {
        node.remove();
      }
    });

    // Mark the rendered output so a React hydration-fallback clobber (which
    // replaces these nodes with unmarked server markup) is detectable.
    var homeRenderedMarker = tutorBanner || cards[0] || skillStack || updatesSection || null;
    if (homeRenderedMarker && homeRenderedMarker.setAttribute) {
      homeRenderedMarker.setAttribute("data-dashboard-home-rendered", "1");
      scheduleRouteClobberRecovery({
        page: "home",
        path: "/dashboard",
        state: homeRenderState,
        isStillRendered: homeOutputStillRendered,
        rerender: renderHome,
      });
    }
    }

    renderHome();
  }

  async function hydrateProjectsPage() {
    captureEvent("dashboard_tab_viewed", { tab: "projects" });
    var summary = await getDashboardSummary();
    updateSharedUserUi(summary);

    var projects = (summary.projects || []).slice();
    var active = projects.find(function (project) {
      return project.state === "building" || project.state === "planned" || project.state === "idea";
    }) || projects[0] || null;
    var completed = projects.filter(function (project) {
      return project.state === "built" || project.state === "showcased";
    });

    // Self-healing render (pattern from hydrateAiNewsPage): the payload lives
    // in memory above; renderProjects() re-queries live nodes on every run so
    // a React hydration-fallback clobber re-renders without any network call.
    var projectsRenderState = { clobberRecheckScheduled: false };

    function projectsOutputStillRendered() {
      var marker = document.querySelector("[data-projects-rendered='1']");
      return Boolean(marker && marker.isConnected);
    }

    function renderProjects() {
    var newProjectButton = document.querySelector("header a.btn.btn-primary");
    if (newProjectButton && isNarrowViewport()) {
      newProjectButton.innerHTML = '<i class="fa-solid fa-plus mr-1"></i> New Project';
    }

    var activeBanner = document.querySelector("a[href='/dashboard/chat/'].glass-panel");
    if (activeBanner && active) {
      var title = activeBanner.querySelector("h3");
      var desc = activeBanner.querySelector("p.text-sm.text-gray-400");
      setText(title, active.title);
      setText(desc, active.description);
      var pct = activeBanner.querySelector(".absolute.inset-0.flex.items-center.justify-center");
      if (pct) {
        // Same module-step derivation the server render uses — never a
        // build-log heuristic (cross-surface coherence, finding B).
        var bannerSteps = Array.isArray(active.moduleSteps) ? active.moduleSteps : [];
        var bannerStepsDone = bannerSteps.filter(function (step) {
          return step && step.status === "completed";
        }).length;
        var moduleStepProgressPct = bannerSteps.length
          ? Math.round((bannerStepsDone / bannerSteps.length) * 100)
          : 0;
        setText(pct, moduleStepProgressPct + "%");
      }
    }

    var proofHeading = Array.prototype.find.call(document.querySelectorAll("section h2"), function (node) {
      var text = (node.textContent || "").toLowerCase();
      return text.indexOf("completed") !== -1 || text.indexOf("published proof") !== -1;
    });

    var grid = document.querySelector("section .grid.md\\:grid-cols-2.gap-6");
    if (grid) {
      var template = grid.children[0] ? grid.children[0].cloneNode(true) : null;
      grid.innerHTML = "";

      if (!completed.length) {
        if (proofHeading) {
          setText(proofHeading, "Recommended Packs");
        }
        var recommendations = Array.isArray(summary.moduleRecommendations) ? summary.moduleRecommendations.slice(0, 3) : [];
        if (!recommendations.length && active) {
          recommendations = [{
            title: active.title || "Starter Pack",
            summary: active.description || "Start this pack to build your first outcome.",
          }];
        }
        grid.innerHTML = recommendations.map(function (track, index) {
          var title = escapeHtml(track && track.title ? track.title : "Starter Pack");
          var summaryText = escapeHtml(track && track.summary ? track.summary : "Build one outcome and turn it into proof.");
          return (
            '<article class="glass flex flex-col p-6 rounded-xl border border-emerald-400/20 bg-emerald-500/5">' +
            '<div class="flex items-center justify-between gap-2 mb-3">' +
            '<span class="text-[10px] uppercase tracking-wider text-emerald-300">' + (index === 0 ? "Module · Start here" : "Module · Recommended") + "</span>" +
            '<i class="fa-solid fa-compass text-emerald-400"></i>' +
            "</div>" +
            '<h3 class="text-lg font-medium text-white mb-2">' + title + "</h3>" +
            '<p class="text-sm text-gray-300 mb-5 flex-grow">' + summaryText + "</p>" +
            '<a href="/dashboard/chat/" class="btn btn-primary text-xs px-3 py-2" data-analytics-event="projects_cta_clicked" data-analytics-cta="start_recommended_pack" data-analytics-location="recommended_pack" data-analytics-destination="/dashboard/chat/">' +
            '<i class="fa-solid fa-play mr-1"></i> Click to Start' +
            "</a>" +
            "</article>"
          );
        }).join("");
        bindDatasetAnalytics(grid);
      } else {
        var rows = completed.slice(0, 6);
        rows.forEach(function (project) {
          if (!template) return;
          var card = template.cloneNode(true);
          var title = card.querySelector("h3");
          var desc = card.querySelector("p.text-sm.text-gray-400");
          setText(title, project.title);
          setText(desc, project.description);

          var publicLink = card.querySelector("a[href*='/u/']");
          if (publicLink && ctx.handle) {
            setHref(publicLink, "/u/" + ctx.handle + "/projects/" + project.slug + "/");
          }

          var copyBtn = card.querySelector("button[title='Copy Link']");
          if (copyBtn && ctx.handle) {
            copyBtn.dataset.copyUrl = window.location.origin + "/u/" + ctx.handle + "/projects/" + project.slug + "/";
          }

          grid.appendChild(card);
        });
      }
    }

    Array.prototype.forEach.call(document.querySelectorAll("button[title='Copy Link']"), function (button) {
      button.addEventListener("click", async function () {
        var value = button.dataset.copyUrl;
        if (!value) {
          var row = button.closest("div.flex.items-center.gap-3");
          var link = row ? row.querySelector("a[href]") : null;
          if (link) {
            var href = link.getAttribute("href") || "";
            value = href.startsWith("http") ? href : window.location.origin + href;
          }
        }

        if (!value) return;
        try {
          await navigator.clipboard.writeText(value);
          captureEvent("project_public_link_copied", {
            location: "projects_page",
            destination: value,
          });
          toast("Project link copied.", false);
        } catch (err) {
          captureEvent("project_public_link_copy_failed", {
            location: "projects_page",
            destination: value,
            reason: err && err.message ? err.message : "clipboard_unavailable",
          });
          toast("Clipboard unavailable.", true);
        }
      });
    });

    // Mark the rendered output so a hydration-fallback clobber is detectable.
    var projectsRenderedMarker = grid || activeBanner || newProjectButton || null;
    if (projectsRenderedMarker && projectsRenderedMarker.setAttribute) {
      projectsRenderedMarker.setAttribute("data-projects-rendered", "1");
      scheduleRouteClobberRecovery({
        page: "projects",
        path: "/dashboard/projects",
        state: projectsRenderState,
        isStillRendered: projectsOutputStillRendered,
        rerender: renderProjects,
      });
    }
    }

    renderProjects();
  }

  function createBubble(text, isUser) {
    var wrapper = document.createElement("div");
    var theme = document.documentElement.getAttribute("data-theme") || "light";
    wrapper.className = isUser
      ? "flex items-start justify-end gap-4 max-w-4xl ml-auto"
      : "flex items-start gap-4 max-w-4xl";

    if (isUser) {
      var userAvatar = sanitizeImageUrl(ctx.avatarUrl) || "/assets/avatar.png";
      var bubble = document.createElement("div");
      bubble.className = "chat-user-bubble bg-emerald-600 text-white p-5 rounded-2xl rounded-tr-sm text-sm shadow-[0_5px_15px_rgba(34, 69, 232,0.2)]";
      var message = document.createElement("p");
      message.textContent = String(text || "");
      bubble.appendChild(message);
      var avatar = document.createElement("img");
      avatar.setAttribute("src", userAvatar);
      avatar.setAttribute("alt", String(ctx.name || "Learner"));
      avatar.className = "w-8 h-8 rounded-full object-cover border border-white/20 flex-shrink-0 mt-1";
      wrapper.appendChild(bubble);
      wrapper.appendChild(avatar);
      if (theme === "light") {
        bubble.classList.add("chat-user-bubble-light");
      }
    } else {
      var iconWrap = document.createElement("div");
      iconWrap.className =
        "w-8 h-8 rounded-full bg-gradient-to-b from-emerald-500 to-teal-600 flex items-center justify-center flex-shrink-0 mt-1 shadow-[0_0_10px_rgba(34, 69, 232,0.3)]";
      iconWrap.innerHTML = '<i class="fa-solid fa-robot text-white text-[10px]"></i>';
      var aiBubble = document.createElement("div");
      aiBubble.className = "chat-ai-bubble glass p-5 rounded-2xl rounded-tl-sm text-sm border-emerald-500/20 bg-emerald-500/5";
      var aiText = document.createElement("p");
      aiText.style.whiteSpace = "pre-wrap";
      aiText.textContent = String(text || "");
      aiBubble.appendChild(aiText);
      wrapper.appendChild(iconWrap);
      wrapper.appendChild(aiBubble);
      if (theme === "light") {
        aiBubble.classList.add("chat-ai-bubble-light");
      }
    }

    return wrapper;
  }

  // Streaming tutor chat (2026-12-09): POST /api/tutor/chat answers with one
  // JSON event per line (meta, delta, done, error; see
  // apps/web/lib/tutor-chat/events.ts). A failure before the first word comes
  // back as a normal JSON error with a status code.
  var TUTOR_CHAT_STREAM_URL = "/api/tutor/chat";

  async function streamTutorChat(payload, onEvent) {
    var res = await fetch(TUTOR_CHAT_STREAM_URL, {
      method: "POST",
      headers: requestHeaders(true),
      cache: "no-store",
      credentials: "same-origin",
      body: JSON.stringify(payload),
    });
    var contentType = String((res.headers && res.headers.get("content-type")) || "");
    if (!res.ok || contentType.indexOf("ndjson") === -1) {
      var data = await res.json().catch(function () {
        return {};
      });
      var failure = new Error(data && data.error && data.error.message ? data.error.message : "Request failed");
      failure.code = data && data.error && data.error.code ? data.error.code : "REQUEST_FAILED";
      failure.status = res.status;
      throw failure;
    }

    var buffer = "";
    var finished = false;
    function drain(final) {
      var lines = buffer.split("\n");
      buffer = final ? "" : lines.pop();
      for (var i = 0; i < lines.length; i += 1) {
        var line = lines[i].trim();
        if (!line) continue;
        var event = null;
        try {
          event = JSON.parse(line);
        } catch {
          event = null;
        }
        if (!event || typeof event.type !== "string") continue;
        if (event.type === "error") {
          var streamErr = new Error(event.message || "The reply stopped early");
          streamErr.code = event.code || "STREAM_FAILED";
          streamErr.midStream = true;
          throw streamErr;
        }
        if (event.type === "done") {
          finished = true;
          continue;
        }
        onEvent(event);
      }
    }

    if (res.body && typeof res.body.getReader === "function" && typeof TextDecoder === "function") {
      var reader = res.body.getReader();
      var decoder = new TextDecoder();
      try {
        while (true) {
          var chunk = await reader.read();
          if (chunk.done) {
            buffer += decoder.decode();
            break;
          }
          buffer += decoder.decode(chunk.value, { stream: true });
          drain(false);
        }
      } catch (readErr) {
        try {
          reader.cancel();
        } catch {
          // ignore
        }
        throw readErr;
      }
    } else {
      buffer = await res.text();
    }
    drain(true);
    if (!finished) {
      var cut = new Error("The reply was cut off");
      cut.code = "STREAM_INCOMPLETE";
      cut.midStream = true;
      throw cut;
    }
  }

  // Starter chips on the chat page (data-chat-starter-prompt) are bound once;
  // each hydration points the dispatcher at its own send function.
  var activeChatStarterHandler = null;
  // Binds one listener per (node, event, key) no matter how often a page's
  // render runs on that node (clobber recovery, a second hydrate). The node
  // keeps a single dispatcher; a later bind only swaps the handler it calls,
  // so one click never runs two handlers.
  function bindNodeOnce(node, type, key, handler) {
    if (!node || typeof node.addEventListener !== "function") return;
    var slot = "__aitutorHandler_" + type + "_" + key;
    var alreadyBound = typeof node[slot] === "function";
    node[slot] = handler;
    if (alreadyBound) return;
    node.addEventListener(type, function (event) {
      var current = node[slot];
      if (typeof current === "function") return current.call(node, event);
    });
  }

  var chatStarterListenerBound = false;

  function bindChatStarterListener() {
    if (chatStarterListenerBound) return;
    chatStarterListenerBound = true;
    document.addEventListener("click", function (event) {
      var target = event.target && event.target.closest ? event.target.closest("[data-chat-starter-prompt]") : null;
      if (!target || !activeChatStarterHandler) return;
      event.preventDefault();
      activeChatStarterHandler(target);
    });
  }

  async function hydrateChatPage() {
    captureEvent("dashboard_tab_viewed", { tab: "chat" });
    activeChatStarterHandler = null;
    var history = document.querySelector("main .flex-1.overflow-y-auto");
    var textarea = document.querySelector("textarea");
    var sendBtn = Array.prototype.find.call(document.querySelectorAll("button"), function (btn) {
      return btn.querySelector(".fa-paper-plane");
    });

    if (!history || !textarea || !sendBtn) return;

    var summary = await getDashboardSummary();
    updateSharedUserUi(summary);
    // Opened from a lesson (?module=<id>): use that lesson's course project when
    // the learner has started it, so its tutor session and history come along.
    var chatModuleId = readChatModuleId();
    var moduleProject = findChatModuleProject(summary, chatModuleId);
    var chatStartersNode = document.querySelector("[data-chat-starters='1']");
    var serverProjectId = chatStartersNode ? chatStartersNode.getAttribute("data-chat-project-id") : null;
    var projectPromise = moduleProject ? Promise.resolve(moduleProject) : ensurePrimaryProject(summary, serverProjectId);

    function readChatModuleId() {
      var fromUrl = "";
      try {
        fromUrl = new URLSearchParams(window.location.search).get("module") || "";
      } catch {
        fromUrl = "";
      }
      var starters = document.querySelector("[data-chat-starters='1']");
      var value = String(fromUrl || (starters && starters.getAttribute("data-chat-module-id")) || "").trim().toLowerCase();
      return /^[a-z0-9-]{2,80}$/.test(value) ? value : null;
    }

    function findChatModuleProject(summaryValue, moduleId) {
      if (!moduleId) return null;
      var projects = (summaryValue && summaryValue.projects) || [];
      var slugPattern = new RegExp("^course-" + moduleId + "(?:-\\d+)?$");
      for (var i = 0; i < projects.length; i += 1) {
        var candidate = projects[i];
        if (candidate && candidate.state !== "archived" && slugPattern.test(String(candidate.slug || ""))) return candidate;
      }
      return null;
    }

    function chatModuleTitle() {
      var starters = document.querySelector("[data-chat-starters='1']");
      var title = starters ? starters.getAttribute("data-chat-module-title") : "";
      return title ? String(title) : "";
    }

    var subtitle = document.querySelector("header .text-xs.text-gray-400");
    projectPromise.then(function (project) {
      if (subtitle && project) {
        subtitle.textContent = project.title + " • Active Build";
      }
    }).catch(function () {
      return null;
    });

    var sending = false;
    var chatHistoryState = [];
    var cacheProjectId = null;
    // Self-healing render state (pattern from hydrateAiNewsPage): the whole
    // transcript already lives in memory (chatHistoryState), so a React
    // hydration-fallback clobber re-renders it into the live container and
    // re-binds the composer without any network call.
    var chatRenderState = { clobberRecheckScheduled: false };
    // Session-aware chat (rebuild dashboard batch item 2): when the active
    // project's module has a running tutor session, messages route through
    // the session-aware endpoint so replies carry playbook + profile +
    // assessment context. Generic project chat stays as the fallback.
    var activeTutorSession = null;

    function tutorSessionUrl(projectId) {
      return "/api/projects/" + encodeURIComponent(projectId) + "/tutor-session";
    }

    async function fetchActiveTutorSession(projectId, options) {
      var forceRefresh = Boolean(options && options.forceRefresh);
      var bucket = userMemoryBucket();
      var key = String(projectId || "");
      if (!forceRefresh && key) {
        var cachedEntry = readTutorSessionCacheEntry(key);
        if (cachedEntry) {
          var ageMs = Date.now() - Number(cachedEntry.ts || 0);
          if (ageMs <= TUTOR_SESSION_CACHE_TTL_MS) {
            return cachedEntry.session;
          }
          if (ageMs <= TUTOR_SESSION_STALE_TTL_MS) {
            // SWR: return cached session immediately and refresh in background.
            void fetchActiveTutorSession(projectId, { forceRefresh: true }).catch(function () {
              return null;
            });
            return cachedEntry.session;
          }
        }
      }
      if (bucket && key && bucket.tutorSessionInFlight[key]) {
        return bucket.tutorSessionInFlight[key];
      }
      var fetchEpoch = tutorSessionEpoch(projectId);
      var fetchPromise = (async function () {
        try {
          var result = await getJson(tutorSessionUrl(projectId));
          var session = result && result.session ? result.session : null;
          var resolved = null;
          if (session && session.status === "active") {
            // UX audit F5: the route flags sessions whose playbook changed
            // after they snapshotted their steps.
            session.playbookDrifted = Boolean(result && result.playbookDrifted);
            resolved = session;
          }
          // A session that ended (or started) while this read was in flight
          // must not be written back over the cleared entry.
          if (tutorSessionEpoch(projectId) === fetchEpoch) {
            writeTutorSessionCache(projectId, resolved);
          }
          return resolved;
        } catch {
          return null;
        }
      })().finally(function () {
        if (bucket && key && bucket.tutorSessionInFlight[key] === fetchPromise) {
          delete bucket.tutorSessionInFlight[key];
        }
      });
      if (bucket && key) {
        bucket.tutorSessionInFlight[key] = fetchPromise;
      }
      return fetchPromise;
    }

    function truncateChatText(value, maxChars) {
      var text = String(value || "").replace(/\s+/g, " ").trim();
      if (text.length <= maxChars) return text;
      return text.slice(0, Math.max(0, maxChars - 3)).trim() + "...";
    }

    function sessionProgress(session) {
      var steps = Array.isArray(session.steps) ? session.steps : [];
      var checklist = Array.isArray(session.checklist) ? session.checklist : [];
      var rawIndex = Number(session.currentStepIndex || 0);
      var currentStep = steps[Math.min(rawIndex, Math.max(0, steps.length - 1))] || null;
      return {
        stepNumber: Math.min(rawIndex + 1, steps.length),
        totalSteps: steps.length,
        allStepsDone: rawIndex >= steps.length,
        currentStepTitle: currentStep && currentStep.title ? String(currentStep.title) : "",
        checklistDone: checklist.filter(function (item) {
          return item && item.done;
        }).length,
        checklistTotal: checklist.length,
      };
    }

    function updateChatSubtitle(project) {
      var liveSubtitle = document.querySelector("header .text-xs.text-gray-400");
      if (liveSubtitle && liveSubtitle.isConnected) subtitle = liveSubtitle;
      if (!subtitle) return;
      if (activeTutorSession) {
        var progress = sessionProgress(activeTutorSession);
        subtitle.textContent =
          (activeTutorSession.moduleTitle || "Module") +
          " • Tutor Session • Step " + progress.stepNumber + " of " + progress.totalSteps;
      } else if (project && project.title) {
        subtitle.textContent = project.title + " • Active Build";
      }
    }

    function renderTutorSessionBanner(project) {
      var banner = document.querySelector("[data-chat-tutor-session-banner='1']");
      if (!banner) {
        banner = document.createElement("div");
        banner.setAttribute("data-chat-tutor-session-banner", "1");
        banner.className = "px-4 md:px-8 pt-4 z-10 flex-shrink-0";
        if (history.parentNode) {
          history.parentNode.insertBefore(banner, history);
        }
      }

      if (activeTutorSession) {
        var progress = sessionProgress(activeTutorSession);
        var stepLine = progress.allStepsDone
          ? "All steps complete — finish the proof checklist to complete the session."
          : "Step " + progress.stepNumber + " of " + progress.totalSteps + ": " + escapeHtml(truncateChatText(progress.currentStepTitle, 110));
        var driftLine = activeTutorSession.playbookDrifted
          ? '<p class="text-xs text-amber-300 mt-1"><i class="fa-solid fa-triangle-exclamation mr-1"></i>Playbook updated — restart this session from the workbench to get the new steps.</p>'
          : "";
        banner.innerHTML =
          '<div class="glass-panel border border-emerald-500/30 bg-emerald-500/5 rounded-2xl p-4 flex flex-col gap-3 md:flex-row md:items-center md:justify-between">' +
          '<div class="min-w-0">' +
          '<p class="text-[10px] font-semibold uppercase tracking-widest text-emerald-300/80">Tutor Session • ' +
          escapeHtml(activeTutorSession.moduleTitle || "Module") +
          "</p>" +
          '<p class="text-sm text-white mt-1">' + stepLine + "</p>" +
          '<p class="text-xs text-gray-400 mt-1">Checklist ' +
          progress.checklistDone + "/" + progress.checklistTotal +
          " done — replies here carry your playbook, profile, and assessment context.</p>" +
          driftLine +
          "</div>" +
          '<a href="/dashboard/projects/#pack-workbench" class="text-xs text-emerald-400 hover:text-emerald-300 whitespace-nowrap">Open workbench</a>' +
          "</div>";
        return;
      }

      if (project && project.id) {
        banner.innerHTML =
          '<div class="glass-panel border border-white/10 rounded-2xl p-4 flex flex-col gap-3 md:flex-row md:items-center md:justify-between">' +
          '<div class="min-w-0">' +
          '<p class="text-sm text-white">No tutor session is running for ' +
          escapeHtml(truncateChatText(project.title || "your project", 80)) +
          ".</p>" +
          '<p class="text-xs text-gray-400 mt-1">Start one for step-by-step coaching on this module, or just ask below.</p>' +
          "</div>" +
          '<div class="flex items-center gap-3">' +
          '<button type="button" data-chat-start-tutor-session="1" class="btn btn-primary text-sm whitespace-nowrap">Start Tutor Session</button>' +
          '<a href="/dashboard/projects/#pack-workbench" class="text-xs text-gray-400 hover:text-white whitespace-nowrap">Open workbench</a>' +
          "</div>" +
          "</div>";
        var startButton = banner.querySelector("[data-chat-start-tutor-session='1']");
        if (startButton) {
          startButton.addEventListener("click", function () {
            void startTutorSessionFromChat(project, startButton);
          });
        }
        return;
      }

      banner.innerHTML = "";
    }

    async function startTutorSessionFromChat(project, button) {
      if (button) {
        button.disabled = true;
        button.textContent = "Starting...";
      }
      try {
        var result = await postJson(tutorSessionUrl(project.id), {});
        var session = result && result.session ? result.session : null;
        activeTutorSession = session && session.status === "active" ? session : null;
        writeTutorSessionCache(project.id, activeTutorSession);
        renderTutorSessionBanner(project);
        updateChatSubtitle(project);
        if (activeTutorSession) {
          captureEvent("chat_tutor_session_started", {
            project_id: project.id,
            module_title: activeTutorSession.moduleTitle || null,
          });
          // Divider first: everything above this point is generic chat.
          insertSessionDividerOnce(activeTutorSession);
          var progress = sessionProgress(activeTutorSession);
          var startedText =
            "Tutor session started: " + (activeTutorSession.moduleTitle || "your module") +
            ". We're on step " + progress.stepNumber + " of " + progress.totalSteps +
            ". Tell me what you're working with and I'll coach you through it.";
          renderMessage("assistant", startedText);
          appendAndPersist("assistant", startedText);
        }
      } catch (err) {
        toast(err && err.message ? err.message : "Unable to start tutor session", true);
        if (button) {
          button.disabled = false;
          button.textContent = "Start Tutor Session";
        }
      }
    }

    function persistChatHistory() {
      if (!cacheProjectId) return;
      writeChatHistoryCache(cacheProjectId, chatHistoryState.slice(-80));
    }

    function appendAndPersist(role, text, sessionId) {
      chatHistoryState.push({
        role: role,
        text: String(text || ""),
        ts: Date.now(),
        sessionId: sessionId || null,
      });
      if (chatHistoryState.length > 80) {
        chatHistoryState = chatHistoryState.slice(-80);
      }
      persistChatHistory();
    }

    // Live E2E fix (2026-07-07 finding #6): old generic chat replies persist
    // above tutor-session messages by design (history is never deleted), so a
    // subtle divider marks where the session starts.
    function renderSessionDivider(text) {
      var divider = document.createElement("div");
      divider.setAttribute("data-chat-session-divider", "1");
      divider.className = "flex items-center gap-3 my-4 px-2";
      divider.innerHTML =
        '<span class="flex-1 border-t border-white/10"></span>' +
        '<span class="text-[10px] uppercase tracking-widest text-gray-500 text-center">' +
        escapeHtml(text) +
        "</span>" +
        '<span class="flex-1 border-t border-white/10"></span>';
      history.appendChild(divider);
      history.scrollTop = history.scrollHeight;
    }

    function sessionDividerText(session) {
      var moduleTitle = session && session.moduleTitle ? String(session.moduleTitle) : "";
      return (
        "Tutor session started" +
        (moduleTitle ? ": " + truncateChatText(moduleTitle, 60) : "") +
        " — earlier messages are from generic chat."
      );
    }

    function hasSessionDivider(sessionId) {
      return chatHistoryState.some(function (entry) {
        if (!entry || entry.role !== "divider") return false;
        if (!sessionId) return true;
        return !entry.sessionId || entry.sessionId === sessionId;
      });
    }

    function insertSessionDividerOnce(session) {
      if (!session) return;
      if (!chatHistoryState.length) return;
      var sessionId = session.id ? String(session.id) : null;
      if (hasSessionDivider(sessionId)) return;
      var text = sessionDividerText(session);
      renderMessage("divider", text);
      appendAndPersist("divider", text, sessionId);
    }

    // Older replies were stored with a "My AI Skill Tutor:" label in front;
    // the chat already shows who is speaking, so drop it when rendering.
    function stripTutorLabel(value) {
      return String(value || "").replace(/^\s*(?:my ai skill tutor|ai tutor)\s*:\s*/i, "");
    }

    function renderMessage(role, text) {
      if (role === "divider") {
        renderSessionDivider(text);
        return;
      }
      var bubble = createBubble(role === "assistant" ? stripTutorLabel(text) : text, role === "user");
      history.appendChild(bubble);
      history.scrollTop = history.scrollHeight;
    }

    var project = null;
    try {
      project = await projectPromise;
    } catch {
      project = null;
    }

    var cachedSessionEntry = project && project.id ? readTutorSessionCacheEntry(project.id) : null;
    var cachedSessionAgeMs = cachedSessionEntry ? Date.now() - Number(cachedSessionEntry.ts || 0) : Infinity;
    var hasFreshSessionCache = Boolean(cachedSessionEntry) && cachedSessionAgeMs <= TUTOR_SESSION_CACHE_TTL_MS;
    var hasFreshOrStaleSessionCache = Boolean(cachedSessionEntry) && cachedSessionAgeMs <= TUTOR_SESSION_STALE_TTL_MS;
    activeTutorSession = hasFreshOrStaleSessionCache ? cachedSessionEntry.session : null;
    renderTutorSessionBanner(project);
    updateChatSubtitle(project);

    cacheProjectId = (project && project.id) || ctx.projectId || "none";
    var cachedMessages = readChatHistoryCache(cacheProjectId);
    history.innerHTML = "";

    if (Array.isArray(cachedMessages) && cachedMessages.length) {
      chatHistoryState = cachedMessages.slice(-80).map(function (entry) {
        var role = "assistant";
        if (entry && entry.role === "user") role = "user";
        if (entry && entry.role === "divider") role = "divider";
        return {
          role: role,
          text: String(entry && entry.text ? entry.text : ""),
          ts: entry && entry.ts ? Number(entry.ts) : Date.now(),
          sessionId: entry && entry.sessionId ? String(entry.sessionId) : null,
        };
      });
      chatHistoryState.forEach(function (entry) {
        renderMessage(entry.role, entry.text);
      });
      // A session started elsewhere (e.g. the workbench) with restored generic
      // history gets its divider here — exactly once per session.
      insertSessionDividerOnce(activeTutorSession);
    } else {
      var introText = "Hi, I’m your AI Skill Tutor. I help you turn the experience you already have into AI skills and proof you can show. Tell me what you want to work on first.";
      if (activeTutorSession) {
        var sessionProgressIntro = sessionProgress(activeTutorSession);
        introText = "Welcome back! We’re in your " + (activeTutorSession.moduleTitle || "module") +
          " tutor session — step " + sessionProgressIntro.stepNumber + " of " + sessionProgressIntro.totalSteps +
          ". Paste what you have so far or ask for help with the current step.";
      } else if (chatModuleTitle()) {
        introText = "Hi, I’m your AI Skill Tutor. Let’s work on " +
          chatModuleTitle() +
          ". Ask about the idea, a step, or the proof you need, or pick a question below.";
      } else if (project && project.title) {
        introText = "Hi, I’m your AI Skill Tutor. Let’s keep going on " +
          project.title +
          ". Tell me where you’re stuck and I’ll give you the next step.";
      }
      renderMessage("assistant", introText);
      appendAndPersist("assistant", introText);
    }

    // Revalidate tutor session in the background without blocking first paint
    // of the cached transcript or composer. Pass forceRefresh so stale entries
    // (60s-10min old) actually refetch instead of returning the cached entry.
    if (project && project.id && !hasFreshSessionCache) {
      var sessionProject = project;
      var sessionPath = currentPath;
      var sessionEpochAtStart = tutorSessionEpoch(sessionProject.id);
      void fetchActiveTutorSession(sessionProject.id, { forceRefresh: true }).then(function (latestSession) {
        if (currentPath !== sessionPath) return;
        // The session ended, started or was invalidated while this read was
        // in flight: its answer is out of date, so it must not replace the
        // session the page already shows.
        if (tutorSessionEpoch(sessionProject.id) !== sessionEpochAtStart) return;
        var prevId = activeTutorSession && activeTutorSession.id ? String(activeTutorSession.id) : null;
        var nextId = latestSession && latestSession.id ? String(latestSession.id) : null;
        var prevStep = activeTutorSession ? Number(activeTutorSession.currentStepIndex || 0) : -1;
        var nextStep = latestSession ? Number(latestSession.currentStepIndex || 0) : -1;
        activeTutorSession = latestSession;
        if (prevId !== nextId || prevStep !== nextStep || !hasFreshOrStaleSessionCache) {
          renderTutorSessionBanner(sessionProject);
          updateChatSubtitle(sessionProject);
          insertSessionDividerOnce(activeTutorSession);
        }
      });
    }

    // The last few turns go with each message so the tutor remembers the
    // conversation (the server trims them again). Dividers stay local.
    function recentTurnsForServer(pendingText) {
      var turns = chatHistoryState.filter(function (entry) {
        return entry && (entry.role === "user" || entry.role === "assistant") && entry.text;
      });
      var last = turns[turns.length - 1];
      if (last && last.role === "user" && last.text === pendingText) {
        turns = turns.slice(0, -1);
      }
      return turns.slice(-8).map(function (entry) {
        return { role: entry.role, text: stripTutorLabel(entry.text).slice(0, 1200) };
      });
    }

    function hideStarterPrompts() {
      var starters = document.querySelector("[data-chat-starters='1']");
      if (starters) starters.setAttribute("hidden", "");
    }

    // Typing state: three dots in a tutor bubble until the first words arrive.
    function renderPendingReply() {
      var wrapper = createBubble("", false);
      wrapper.setAttribute("data-chat-pending-reply", "1");
      var bubble = wrapper.querySelector(".chat-ai-bubble");
      var textNode = wrapper.querySelector(".chat-ai-bubble p");
      var typing = document.createElement("span");
      typing.setAttribute("data-chat-typing", "1");
      typing.setAttribute("role", "status");
      typing.setAttribute("aria-label", "Your tutor is typing");
      typing.className = "inline-flex items-center gap-1 py-1";
      typing.innerHTML =
        '<span class="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-bounce" style="animation-delay:0ms"></span>' +
        '<span class="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-bounce" style="animation-delay:150ms"></span>' +
        '<span class="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-bounce" style="animation-delay:300ms"></span>';
      if (bubble) bubble.insertBefore(typing, bubble.firstChild);
      history.appendChild(wrapper);
      history.scrollTop = history.scrollHeight;
      return { wrapper: wrapper, bubble: bubble, text: textNode, typing: typing };
    }

    function clearTyping(pending) {
      if (pending && pending.typing && pending.typing.parentNode) {
        pending.typing.parentNode.removeChild(pending.typing);
      }
      if (pending) pending.typing = null;
    }

    // A failed reply is never a dead end: say what happened and offer to send it again.
    function renderReplyFailure(pending, partialText, retryText) {
      clearTyping(pending);
      if (!pending || !pending.bubble) return;
      pending.wrapper.removeAttribute("data-chat-pending-reply");
      pending.wrapper.setAttribute("data-chat-reply-failed", "1");
      var note = document.createElement("p");
      note.setAttribute("data-chat-reply-error", "1");
      note.className = "text-xs text-amber-600 " + (partialText ? "mt-3" : "");
      note.textContent = partialText
        ? "Your tutor stopped partway through this answer."
        : "Your tutor couldn’t answer that just now. Your message is saved above.";
      var retry = document.createElement("button");
      retry.type = "button";
      retry.setAttribute("data-chat-retry", "1");
      retry.className = "btn btn-secondary text-xs mt-3";
      retry.textContent = "Try again";
      retry.addEventListener("click", function () {
        if (sending) return;
        if (pending.wrapper.parentNode) pending.wrapper.parentNode.removeChild(pending.wrapper);
        captureEvent("chat_message_retried", { chat_mode: activeTutorSession ? "tutor_session" : "generic" });
        void sendMessage(retryText, { retry: true });
      });
      if (!partialText && pending.text && pending.text.parentNode) {
        pending.text.parentNode.removeChild(pending.text);
      }
      pending.bubble.appendChild(note);
      pending.bubble.appendChild(retry);
      history.scrollTop = history.scrollHeight;
    }

    function setComposerBusy(busy) {
      if (sendBtn) sendBtn.disabled = Boolean(busy);
    }

    // Fallback for a deployment without /api/tutor/chat: the older one-shot
    // endpoints ("/tutor-session/message" in a session, "/chat" otherwise).
    async function legacyChatReply(project, text) {
      var endpoint = activeTutorSession
        ? "/api/projects/" + encodeURIComponent(project.id) + "/tutor-session/message"
        : "/api/projects/" + encodeURIComponent(project.id) + "/chat";
      try {
        return await postJson(endpoint, { message: text });
      } catch (sendErr) {
        if (activeTutorSession && sendErr && sendErr.code === "TUTOR_SESSION_NOT_FOUND") {
          // The session ended elsewhere (e.g. completed in the workbench):
          // drop to generic chat instead of failing the message.
          activeTutorSession = null;
          clearTutorSessionCache(project.id);
          renderTutorSessionBanner(project);
          updateChatSubtitle(project);
          return await postJson("/api/projects/" + encodeURIComponent(project.id) + "/chat", { message: text });
        }
        throw sendErr;
      }
    }

    async function syncSessionFromStream(project, mode) {
      if (mode === "generic" && activeTutorSession) {
        // The session ended elsewhere; the server answered as generic chat.
        // Clear the cached session too, or the next visit to Chat within the
        // fresh window would show the ended session and send to it.
        activeTutorSession = null;
        clearTutorSessionCache(project.id);
        renderTutorSessionBanner(project);
        updateChatSubtitle(project);
      } else if (mode === "tutor_session" && !activeTutorSession) {
        // A session started elsewhere: the cached entry (often "no session")
        // is wrong, so drop it and read the server's.
        clearTutorSessionCache(project.id);
        activeTutorSession = await fetchActiveTutorSession(project.id, { forceRefresh: true });
        renderTutorSessionBanner(project);
        updateChatSubtitle(project);
      }
    }

    async function sendMessage(textOverride, options) {
      if (sending) return;
      var isRetry = Boolean(options && options.retry);
      var text = String(textOverride != null ? textOverride : textarea.value || "").trim();
      if (!text) return;
      sending = true;
      setComposerBusy(true);
      hideStarterPrompts();

      var turns = recentTurnsForServer(text);
      if (!isRetry) {
        renderMessage("user", text);
        appendAndPersist("user", text);
        textarea.value = "";
      }
      captureEvent("chat_message_sent", {
        message_length: text.length,
        chat_mode: activeTutorSession ? "tutor_session" : "generic",
        module_id: chatModuleId,
        retry: isRetry,
      });

      var pending = renderPendingReply();
      var replyText = "";
      var startedAt = Date.now();
      var firstWordMs = null;
      try {
        var project = await projectPromise;
        if (!project || !project.id) {
          var noProject = new Error("Project context unavailable");
          noProject.code = "PROJECT_UNAVAILABLE";
          throw noProject;
        }
        try {
          await streamTutorChat(
            chatModuleId
              ? { projectId: project.id, message: text, moduleId: chatModuleId, history: turns }
              : { projectId: project.id, message: text, history: turns },
            function (event) {
              if (event.type === "meta") {
                void syncSessionFromStream(project, event.mode);
                return;
              }
              if (event.type === "delta" && typeof event.text === "string") {
                if (firstWordMs === null) firstWordMs = Date.now() - startedAt;
                clearTyping(pending);
                // A hydration clobber can re-render the transcript mid-reply; keep the reply on screen.
                if (!pending.wrapper.isConnected && history) history.appendChild(pending.wrapper);
                replyText += event.text;
                if (pending.text) pending.text.textContent = stripTutorLabel(replyText);
                history.scrollTop = history.scrollHeight;
              }
            },
          );
        } catch (streamErr) {
          // Only a missing route (an older deployment) falls back; real failures surface.
          if (!replyText && streamErr && streamErr.status === 404 && streamErr.code === "REQUEST_FAILED") {
            var legacy = await legacyChatReply(project, text);
            replyText = String((legacy && legacy.reply) || "");
          } else {
            throw streamErr;
          }
        }

        replyText = stripTutorLabel(replyText).trim();
        if (!replyText) {
          var empty = new Error("Empty reply");
          empty.code = "EMPTY_REPLY";
          throw empty;
        }
        clearTyping(pending);
        if (pending.text) pending.text.textContent = replyText;
        if (!pending.wrapper.isConnected && history) history.appendChild(pending.wrapper);
        pending.wrapper.removeAttribute("data-chat-pending-reply");
        appendAndPersist("assistant", replyText);
        captureEvent("chat_message_received", {
          reply_length: replyText.length,
          chat_mode: activeTutorSession ? "tutor_session" : "generic",
          first_word_ms: firstWordMs,
          total_ms: Date.now() - startedAt,
        });
      } catch (err) {
        // Partial words stay on screen with the retry; nothing failed is saved to history.
        renderReplyFailure(pending, stripTutorLabel(replyText).trim(), text);
        captureEvent("chat_message_failed", {
          reason: err && err.message ? err.message : "unknown_error",
          code: err && err.code ? err.code : null,
          mid_stream: Boolean(replyText),
        });
      } finally {
        sending = false;
        setComposerBusy(false);
      }
    }

    activeChatStarterHandler = function (target) {
      if (sending) return;
      var prompt = target.getAttribute("data-chat-starter-prompt") || "";
      if (!prompt) return;
      captureEvent("chat_starter_clicked", {
        starter_id: target.getAttribute("data-chat-starter-id") || null,
        module_id: chatModuleId,
      });
      void sendMessage(prompt);
    };
    bindChatStarterListener();

    // Idempotent per node: re-running this on a surviving textarea or send
    // button replaces its handler instead of adding a second one.
    function bindChatComposer() {
      bindNodeOnce(sendBtn, "click", "chatSend", function () {
        void sendMessage();
      });

      bindNodeOnce(textarea, "keydown", "chatSend", function (event) {
        if (event.key === "Enter" && !event.shiftKey) {
          event.preventDefault();
          void sendMessage();
        }
      });
    }

    function markChatRendered() {
      if (history && history.setAttribute) {
        history.setAttribute("data-chat-rendered", "1");
      }
    }

    function chatOutputStillRendered() {
      var marker = document.querySelector("main .flex-1.overflow-y-auto[data-chat-rendered='1']");
      return Boolean(marker && marker.isConnected);
    }

    // Clobber recovery: re-query the live chat surface, re-render the
    // in-memory transcript, and re-bind the composer if its nodes were
    // replaced (bindChatComposer is idempotent per node, so a surviving node
    // keeps exactly one handler).
    function recoverChatSurface() {
      var liveHistory = document.querySelector("main .flex-1.overflow-y-auto");
      var liveTextarea = document.querySelector("textarea");
      var liveSendBtn = Array.prototype.find.call(document.querySelectorAll("button"), function (btn) {
        return btn.querySelector(".fa-paper-plane");
      });
      if (!liveHistory || !liveTextarea || !liveSendBtn) return;
      var composerChanged = liveTextarea !== textarea || liveSendBtn !== sendBtn;
      // Keep a message the person was typing when the textarea was replaced.
      var draftInProgress = textarea && textarea !== liveTextarea ? String(textarea.value || "") : "";
      if (draftInProgress && !liveTextarea.value) liveTextarea.value = draftInProgress;
      history = liveHistory;
      textarea = liveTextarea;
      sendBtn = liveSendBtn;
      history.innerHTML = "";
      chatHistoryState.forEach(function (entry) {
        renderMessage(entry.role, entry.text);
      });
      renderTutorSessionBanner(project);
      updateChatSubtitle(project);
      if (composerChanged) {
        bindChatComposer();
      }
      markChatRendered();
    }

    bindChatComposer();
    markChatRendered();
    scheduleRouteClobberRecovery({
      page: "chat",
      path: "/dashboard/chat",
      state: chatRenderState,
      isStillRendered: chatOutputStillRendered,
      rerender: recoverChatSurface,
    });
  }

  async function hydrateSocialPage() {
    captureEvent("dashboard_tab_viewed", { tab: "social" });

    renameSocialNavLabels();

    if (typeof document.title === "string") {
      document.title = document.title.replace(/Social Hooks/g, "Social Drafts");
      document.title = document.title.replace(/Social Media/g, "Social Drafts");
    }

    var routeRoot = document.querySelector("[data-dashboard-route='1']");
    var contentWrap = routeRoot && routeRoot.firstElementChild ? routeRoot.firstElementChild : document.querySelector(
      "main .p-10.max-w-4xl.mx-auto.w-full.pb-24.space-y-8, main .p-6.md\\:p-10.max-w-5xl.mx-auto.w-full.pb-24",
    );
    if (!contentWrap) return;

    var summary = await getDashboardSummary();
    updateSharedUserUi(summary);
    var primaryProject = null;
    try {
      primaryProject = await ensurePrimaryProject(summary);
    } catch {
      primaryProject = null;
    }

    // Self-healing render (pattern from hydrateAiNewsPage): the drafts live
    // in draftState; renderSocialShell() re-queries the LIVE container each
    // run, rebuilds the shell, re-binds its controls, and re-applies the
    // in-memory drafts — so a React hydration-fallback clobber recovers
    // without any network call.
    var socialRenderState = { clobberRecheckScheduled: false };
    var linkedInInput = null;
    var xInput = null;
    var linkedInEditButton = null;
    var xEditButton = null;
    var linkedInShareButton = null;
    var xShareButton = null;
    var refreshButton = null;
    var contextNode = null;
    var sourceNode = null;
    var authorNode = null;
    var linkedInLoadingNode = null;
    var xLoadingNode = null;

    function liveSocialContentWrap() {
      var liveRouteRoot = document.querySelector("[data-dashboard-route='1']");
      var node = liveRouteRoot && liveRouteRoot.firstElementChild ? liveRouteRoot.firstElementChild : document.querySelector(
        "main .p-10.max-w-4xl.mx-auto.w-full.pb-24.space-y-8, main .p-6.md\\:p-10.max-w-5xl.mx-auto.w-full.pb-24",
      );
      if (node && node.isConnected) return node;
      return contentWrap && contentWrap.isConnected ? contentWrap : null;
    }

    function socialOutputStillRendered() {
      var marker = document.querySelector("[data-social-rendered='1']");
      return Boolean(marker && marker.isConnected);
    }

    function setSourceLabel(text) {
      // Memory first: clobber recovery re-applies the label with the drafts.
      draftState.sourceLabel = String(text || "");
      if (sourceNode) sourceNode.textContent = draftState.sourceLabel;
    }

    function renderSocialShell() {
      var liveWrap = liveSocialContentWrap();
      if (liveWrap) contentWrap = liveWrap;
      if (!contentWrap || !contentWrap.isConnected) return;

      var socialHeading = document.querySelector("header h1");
      if (socialHeading) {
        socialHeading.innerHTML = '<i class="fa-solid fa-share-nodes text-[#0077b5]"></i> Social Drafts';
      }
      var socialSubheading = document.querySelector("header p.text-xs.text-gray-400");
      if (socialSubheading) {
        socialSubheading.textContent = "This tab gives you ready-to-edit first-person LinkedIn and X drafts from your latest work.";
      }

      contentWrap.innerHTML =
      '<section data-social-rendered="1" class="glass runtime-social-shell p-6 md:p-8 rounded-2xl border border-white/10 bg-white/5">' +
      '<div class="flex flex-col md:flex-row md:items-center md:justify-between gap-4 mb-6">' +
      '<div><h2 class="text-lg font-display font-semibold text-slate-900">Social Drafts</h2>' +
      '<p class="text-xs text-slate-600">Use this tab to post quick updates about what you built today.</p>' +
      '<p class="text-[11px] text-slate-500 mt-1">Voice: <span data-social-author="1"></span></p></div>' +
      '<button type="button" data-social-refresh="1" class="btn btn-secondary text-sm whitespace-nowrap"><i class="fa-solid fa-rotate-right mr-2"></i>Get Today&apos;s Drafts</button>' +
      "</div>" +
      '<div class="grid gap-4 md:grid-cols-2">' +
      '<article data-social-card="linkedin" class="rounded-xl border border-[#0a66c2]/30 bg-[#eef5ff] p-4 runtime-social-card runtime-social-card-linkedin">' +
      '<div class="flex items-center justify-between mb-3"><span class="text-[11px] uppercase tracking-wider text-[#0a66c2] font-semibold">LinkedIn</span><span class="text-[10px] text-slate-600">Native share</span></div>' +
      '<div class="runtime-social-editor-frame">' +
      '<textarea data-social-input="linkedin" class="runtime-social-draft-input runtime-social-draft-input--loading w-full min-h-[180px] rounded-lg border border-slate-300 bg-white p-3 text-[13px] text-slate-900 leading-relaxed resize-y focus:outline-none focus:ring-2 focus:ring-[#0a66c2]/40" readonly></textarea>' +
      '<div data-social-loading="linkedin" class="runtime-social-loading-overlay">' +
      '<div class="runtime-social-loading-stack">' +
      '<div class="runtime-social-loading-editor">' +
      '<div class="runtime-social-loading-line runtime-social-loading-line-full runtime-loading-sheen"></div>' +
      '<div class="runtime-social-loading-line runtime-social-loading-line-wide runtime-loading-sheen"></div>' +
      '<div class="runtime-social-loading-line runtime-social-loading-line-full runtime-loading-sheen"></div>' +
      '<div class="runtime-social-loading-line runtime-social-loading-line-medium runtime-loading-sheen"></div>' +
      '<div class="runtime-social-loading-line runtime-social-loading-line-short runtime-loading-sheen"></div>' +
      '</div>' +
      '</div></div></div>' +
      '<div class="flex items-center gap-2 mt-3 runtime-social-action-row">' +
      '<button type="button" data-social-edit="linkedin" class="btn btn-secondary text-xs"><i class="fa-solid fa-pen mr-2"></i>Edit</button>' +
      '<button type="button" data-social-share="linkedin" class="btn bg-[#0a66c2] text-white hover:bg-[#095592] text-xs"><i class="fa-brands fa-linkedin-in mr-2"></i>Share</button>' +
      "</div></article>" +
      '<article data-social-card="x" class="rounded-xl border border-slate-300 bg-slate-50 p-4 runtime-social-card runtime-social-card-x">' +
      '<div class="flex items-center justify-between mb-3"><span class="text-[11px] uppercase tracking-wider text-slate-900 font-semibold">Tweet</span><span class="text-[10px] text-slate-600">Native composer</span></div>' +
      '<div class="runtime-social-editor-frame">' +
      '<textarea data-social-input="x" class="runtime-social-draft-input runtime-social-draft-input--loading w-full min-h-[180px] rounded-lg border border-slate-300 bg-white p-3 text-[13px] text-slate-900 leading-relaxed resize-y focus:outline-none focus:ring-2 focus:ring-slate-400" readonly></textarea>' +
      '<div data-social-loading="x" class="runtime-social-loading-overlay">' +
      '<div class="runtime-social-loading-stack">' +
      '<div class="runtime-social-loading-editor">' +
      '<div class="runtime-social-loading-line runtime-social-loading-line-full runtime-loading-sheen"></div>' +
      '<div class="runtime-social-loading-line runtime-social-loading-line-wide runtime-loading-sheen"></div>' +
      '<div class="runtime-social-loading-line runtime-social-loading-line-full runtime-loading-sheen"></div>' +
      '<div class="runtime-social-loading-line runtime-social-loading-line-medium runtime-loading-sheen"></div>' +
      '<div class="runtime-social-loading-line runtime-social-loading-line-short runtime-loading-sheen"></div>' +
      '</div>' +
      '</div></div></div>' +
      '<div class="flex items-center gap-2 mt-3 runtime-social-action-row">' +
      '<button type="button" data-social-edit="x" class="btn btn-secondary text-xs"><i class="fa-solid fa-pen mr-2"></i>Edit</button>' +
      '<button type="button" data-social-share="x" class="btn bg-white text-[#111827] hover:bg-gray-200 text-xs"><i class="fa-brands fa-x-twitter mr-2"></i>Tweet</button>' +
      "</div></article>" +
      "</div>" +
      '<div class="mt-4 runtime-social-meta text-[11px] text-slate-500">' +
      '<div data-social-context="1">Context: preparing personalized draft...</div>' +
      '<div data-social-source="1">Warming from active project context...</div>' +
      "</div>" +
      "</section>";

      linkedInInput = contentWrap.querySelector("textarea[data-social-input='linkedin']");
      xInput = contentWrap.querySelector("textarea[data-social-input='x']");
      linkedInEditButton = contentWrap.querySelector("button[data-social-edit='linkedin']");
      xEditButton = contentWrap.querySelector("button[data-social-edit='x']");
      linkedInShareButton = contentWrap.querySelector("button[data-social-share='linkedin']");
      xShareButton = contentWrap.querySelector("button[data-social-share='x']");
      refreshButton = contentWrap.querySelector("button[data-social-refresh='1']");
      contextNode = contentWrap.querySelector("[data-social-context='1']");
      sourceNode = contentWrap.querySelector("[data-social-source='1']");
      authorNode = contentWrap.querySelector("[data-social-author='1']");
      linkedInLoadingNode = contentWrap.querySelector("[data-social-loading='linkedin']");
      xLoadingNode = contentWrap.querySelector("[data-social-loading='x']");

      if (authorNode) {
        authorNode.textContent = summary.user.name + " · " + (draftState.authorLabel || headlineForUser(summary.user));
      }

      bindSocialControls();
      lockAllEdits();
      updateDraftInputs();
      if (sourceNode && draftState.sourceLabel) {
        sourceNode.textContent = draftState.sourceLabel;
      }

      scheduleRouteClobberRecovery({
        page: "social",
        path: "/dashboard/social",
        state: socialRenderState,
        isStillRendered: socialOutputStillRendered,
        rerender: renderSocialShell,
      });
    }

    var draftState = {
      linkedin: "",
      x: "",
      contextLabel: primaryProject ? "Project: " + primaryProject.title : "Profile momentum",
      authorLabel: "",
      sourceLabel: "",
    };

    function applyAuthorLabel(label) {
      draftState.authorLabel = String(label || "").trim();
      if (authorNode) {
        authorNode.textContent = summary.user.name + " · " + (draftState.authorLabel || headlineForUser(summary.user));
      }
    }

    function enforceFirstPerson(text) {
      var result = String(text || "");
      var name = String((summary && summary.user && summary.user.name) || "").trim();
      if (name) {
        var escaped = name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
        result = result.replace(new RegExp("\\b" + escaped + "\\b", "gi"), "I");
        result = result.replace(new RegExp("\\b" + escaped + "'s\\b", "gi"), "my");
      }
      result = result
        .replace(/\b(?:he|she|they)\s+(am|is)\b/gi, "I am")
        .replace(/\b(?:he|she|they)\s+(was|were)\b/gi, "I was")
        .replace(/\b(?:he|she|they)\s+(has|have)\b/gi, "I have")
        .replace(/\b(?:he|she|they)\s+(started|built|launched|created|completed|learned|uses|used|shipped|ship|write|writes|share|shares)\b/gi, "I $1")
        .replace(/\byou\s+(are|were|have|had|built|launched|created|completed|learned|use|used|share|shared)\b/gi, "I $1")
        .replace(/\byour\b/gi, "my")
        .replace(/\bhis\b/gi, "my")
        .replace(/\bher\b/gi, "my")
        .replace(/\btheir\b/gi, "my")
        .replace(/\bthem\b/gi, "me")
        .replace(/\bI\s+is\b/gi, "I am")
        .replace(/\bI\s+has\b/gi, "I have");
      if (!/\b(i|i'm|i've|my|me|mine)\b/i.test(result)) {
        result = "I'm sharing this update: " + result;
      }
      return result;
    }

    function normalizeDraftText(value) {
      return enforceFirstPerson(String(value || "")
        .replace(/[ \t]+\n/g, "\n")
        .replace(/\n{3,}/g, "\n\n")
        .trim());
    }

    function shareUrl(platform, text) {
      if (platform === "linkedin") {
        return "https://www.linkedin.com/feed/?shareActive=true&text=" + encodeURIComponent(text);
      }
      return "https://twitter.com/intent/tweet?text=" + encodeURIComponent(text);
    }

    function readDraft(platform) {
      var input = platform === "linkedin" ? linkedInInput : xInput;
      if (!input) return "";
      return normalizeDraftText(input.value);
    }

    function updateDraftInputs() {
      if (linkedInInput) linkedInInput.value = draftState.linkedin || "";
      if (xInput) xInput.value = draftState.x || "";
      if (contextNode) contextNode.textContent = "Context: " + (draftState.contextLabel || "Fresh ideas");
      setDraftLoading("linkedin", !hasMeaningfulDraftText(draftState.linkedin));
      setDraftLoading("x", !hasMeaningfulDraftText(draftState.x));
    }

    function setDraftLoading(platform, loading) {
      var input = platform === "linkedin" ? linkedInInput : xInput;
      var overlay = platform === "linkedin" ? linkedInLoadingNode : xLoadingNode;
      var card = contentWrap.querySelector("[data-social-card='" + platform + "']");
      if (overlay) overlay.hidden = !loading;
      if (input) {
        input.classList.toggle("runtime-social-draft-input--loading", loading);
        input.classList.toggle("runtime-content-fade-in", !loading);
      }
      if (card) {
        card.classList.toggle("runtime-social-card--loading", loading);
      }
    }

    function setAllDraftsLoading(loading) {
      setDraftLoading("linkedin", loading);
      setDraftLoading("x", loading);
    }

    function setEditMode(platform, editing) {
      var input = platform === "linkedin" ? linkedInInput : xInput;
      var button = platform === "linkedin" ? linkedInEditButton : xEditButton;
      if (!input || !button) return;
      input.readOnly = !editing;
      button.setAttribute("data-editing", editing ? "1" : "0");
      button.innerHTML = editing
        ? '<i class="fa-solid fa-check mr-2"></i>Save'
        : '<i class="fa-solid fa-pen mr-2"></i>Edit';
      if (editing) {
        input.focus();
        input.selectionStart = input.value.length;
      }
    }

    function lockAllEdits() {
      setEditMode("linkedin", false);
      setEditMode("x", false);
    }

    async function loadIdeas(showToastOnSuccess, forceRefresh) {
      var ideaStart = performance.now();
      var ideas = await warmSocialDrafts(primaryProject ? primaryProject.id : null, Boolean(forceRefresh));
      draftState.linkedin = normalizeDraftText(ideas && ideas.linkedin || "");
      draftState.x = normalizeDraftText(ideas && ideas.x || "");
      draftState.contextLabel = String(ideas && ideas.contextLabel || draftState.contextLabel || "Fresh ideas").trim();
      applyAuthorLabel(ideas && ideas.authorLabel);
      if (!draftState.linkedin || !draftState.x) {
        throw new Error("Social idea generator returned an empty response.");
      }
      updateDraftInputs();
      setSourceLabel(ideas && ideas.source === "llm" ? "Personalized with user memory" : "Generated from profile context");
      if (showToastOnSuccess) {
        toast("Fresh social ideas ready.", false);
      }
      captureEvent("social_ideas_loaded", {
        source: ideas && ideas.source === "llm" ? "llm" : "profile_context",
        duration_ms: Math.round(performance.now() - ideaStart),
      });
    }

    function bindSocialControls() {
    if (linkedInEditButton) {
      linkedInEditButton.addEventListener("click", function () {
        var editing = linkedInEditButton.getAttribute("data-editing") === "1";
        if (editing) {
          draftState.linkedin = readDraft("linkedin");
          setEditMode("linkedin", false);
          captureEvent("social_draft_edited", { platform: "linkedin", draft_length: draftState.linkedin.length });
          toast("LinkedIn draft updated.", false);
          return;
        }
        setEditMode("linkedin", true);
      });
    }

    if (xEditButton) {
      xEditButton.addEventListener("click", function () {
        var editing = xEditButton.getAttribute("data-editing") === "1";
        if (editing) {
          draftState.x = readDraft("x");
          setEditMode("x", false);
          captureEvent("social_draft_edited", { platform: "x", draft_length: draftState.x.length });
          toast("Tweet draft updated.", false);
          return;
        }
        setEditMode("x", true);
      });
    }

    if (linkedInShareButton) {
      linkedInShareButton.addEventListener("click", function () {
        draftState.linkedin = readDraft("linkedin");
        if (!draftState.linkedin) {
          toast("LinkedIn draft is empty.", true);
          return;
        }
        captureEvent("social_share_clicked", { platform: "linkedin", mode: "native_composer" });
        window.open(shareUrl("linkedin", draftState.linkedin), "_blank", "noopener,noreferrer");
        toast("Opening LinkedIn share.", false);
      });
    }

    if (xShareButton) {
      xShareButton.addEventListener("click", function () {
        draftState.x = readDraft("x");
        if (!draftState.x) {
          toast("Tweet draft is empty.", true);
          return;
        }
        captureEvent("social_share_clicked", { platform: "x", mode: "native_composer" });
        window.open(shareUrl("x", draftState.x), "_blank", "noopener,noreferrer");
        toast("Opening native Tweet composer.", false);
      });
    }

    if (refreshButton) {
      refreshButton.addEventListener("click", async function () {
        var original = refreshButton.innerHTML;
        refreshButton.disabled = true;
        refreshButton.innerHTML = '<i class="fa-solid fa-spinner fa-spin mr-2"></i>Refreshing';
        try {
          lockAllEdits();
          setAllDraftsLoading(true);
          captureEvent("social_refresh_clicked", { project_id: primaryProject ? primaryProject.id : null });
          await loadIdeas(true, true);
        } catch (err) {
          toast(err instanceof Error ? err.message : "Unable to refresh social ideas", true);
        } finally {
          refreshButton.disabled = false;
          refreshButton.innerHTML = original;
        }
      });
    }
    }

    var cachedDrafts = readSocialDraftCache(primaryProject ? primaryProject.id : null);
    if (cachedDrafts && (hasMeaningfulDraftText(cachedDrafts.linkedin) || hasMeaningfulDraftText(cachedDrafts.x))) {
      draftState.linkedin = normalizeDraftText(cachedDrafts.linkedin || "");
      draftState.x = normalizeDraftText(cachedDrafts.x || "");
      draftState.contextLabel = String(cachedDrafts.contextLabel || draftState.contextLabel || "Fresh ideas").trim();
      draftState.authorLabel = String(cachedDrafts.authorLabel || "").trim();
      draftState.sourceLabel = cachedDrafts.source === "llm" ? "Cached personalized ideas" : "Cached draft ideas";
      renderSocialShell();
      captureEvent("social_ideas_cache_hit", { source: cachedDrafts.source || "cached" });
    } else {
      renderSocialShell();
      try {
        setAllDraftsLoading(true);
        await loadIdeas(false, false);
      } catch (err) {
        draftState.linkedin = "";
        draftState.x = "";
        draftState.contextLabel = "Unavailable";
        updateDraftInputs();
        setAllDraftsLoading(false);
        if (contextNode) contextNode.textContent = "Context: unavailable";
        setSourceLabel("Generator unavailable (no fallback)");
        captureEvent("social_ideas_failed", { reason: err && err.message ? err.message : "unknown_error" });
        toast(err instanceof Error ? err.message : "Unable to generate social ideas", true);
      }
    }

    var params = new URLSearchParams(window.location.search);
    var oauth = params.get("oauth");
    if (oauth === "linkedin_connected") toast("LinkedIn connected.", false);
    if (oauth === "x_connected") toast("X connected.", false);
    if (oauth === "linkedin_denied" || oauth === "x_denied") toast("OAuth connection was denied.", true);
    captureEvent("social_page_hydrated", { has_project: Boolean(primaryProject) });
  }

  async function hydrateUpdatesPage() {
    captureEvent("dashboard_tab_viewed", { tab: "activity" });
    var summary = await getDashboardSummary({ requireFull: true });
    updateSharedUserUi(summary);
    var UPDATES_WRAP_SELECTOR = "main .p-10.max-w-4xl.mx-auto.w-full.pb-24.space-y-4";
    var contentWrap = document.querySelector(UPDATES_WRAP_SELECTOR);
    if (!contentWrap) return;

    registerSummaryRevalidateListener("/dashboard/updates", function () {
      void hydrateUpdatesPage();
    });

    var updates = Array.isArray(summary.latestEvents) ? summary.latestEvents.slice(0, 30) : [];

    function relativeTimeLabel(input) {
      if (!input) return "Just now";
      var ts = Date.parse(String(input));
      if (!Number.isFinite(ts)) return "Just now";
      var deltaSeconds = Math.max(0, Math.floor((Date.now() - ts) / 1000));
      if (deltaSeconds < 60) return "Just now";
      if (deltaSeconds < 3600) return Math.floor(deltaSeconds / 60) + " min ago";
      if (deltaSeconds < 86400) return Math.floor(deltaSeconds / 3600) + " hr ago";
      return Math.floor(deltaSeconds / 86400) + " day ago";
    }

    function actionTone(kind) {
      if (kind === "error") {
        return {
          card: "border-red-300 bg-red-50",
          icon: "bg-red-100 text-red-600",
          iconName: "fa-triangle-exclamation",
        };
      }
      if (kind === "start") {
        return {
          card: "border-amber-300 bg-amber-50",
          icon: "bg-amber-100 text-amber-600",
          iconName: "fa-play",
        };
      }
      return {
        card: "border-emerald-300 bg-emerald-50",
        icon: "bg-emerald-100 text-emerald-600",
        iconName: "fa-circle-check",
      };
    }

    function timeValue(input) {
      var ts = Date.parse(String(input || ""));
      return Number.isFinite(ts) ? ts : 0;
    }

    function toUserAction(event) {
      var message = String(event && event.message || "").trim();
      if (!message) return null;
      var lower = message.toLowerCase();
      var payload = event && event.payload && typeof event.payload === "object" ? event.payload : {};
      var reason = String(payload.reason || "").toLowerCase();
      if (reason === "scheduler_refresh_slot") return null;
      if (lower.indexOf("memory.refresh") !== -1) return null;
      if (lower.indexOf("daily update") !== -1) return null;

      if (lower.indexOf("onboarding session") !== -1 && lower.indexOf("started") !== -1) {
        return { title: "Signed up and started onboarding", detail: null, kind: "start" };
      }
      if (lower.indexOf("assessment") !== -1 && lower.indexOf("submitted") !== -1) {
        return { title: "Completed your assessment", detail: null, kind: "success" };
      }
      if (lower.indexOf("profile") !== -1 && lower.indexOf("published") !== -1) {
        return { title: "Published your public profile", detail: null, kind: "success" };
      }
      if (lower.indexOf("project created") !== -1) {
        return { title: "Started a project pack", detail: null, kind: "start" };
      }
      if (lower.indexOf("project completed") !== -1) {
        return { title: "Completed a project pack", detail: null, kind: "success" };
      }
      if (lower.indexOf("proof attached") !== -1) {
        return { title: "Attached proof to a project", detail: null, kind: "success" };
      }
      if (lower.indexOf("project.generate_website queued") !== -1 || lower.indexOf("project.generate_artifact queued") !== -1) {
        return { title: "Started a project pack", detail: null, kind: "start" };
      }
      if (lower.indexOf("generation completed") !== -1) {
        return { title: "Generated a project artifact", detail: null, kind: "success" };
      }
      if (lower.indexOf("project.chat queued") !== -1) {
        return { title: "Asked Chat Tutor for help", detail: null, kind: "start" };
      }
      if (lower.indexOf("project.chat completed") !== -1) {
        return { title: "Received Chat Tutor guidance", detail: null, kind: "success" };
      }
      if (lower.indexOf("failed") !== -1 || String(event && event.type || "").toLowerCase().indexOf("failed") !== -1) {
        return { title: "A requested action failed", detail: message, kind: "error" };
      }
      return null;
    }

    function toProjectLogAction(project, entry) {
      var message = String(entry && entry.message || "").trim();
      if (!message) return null;
      var lower = message.toLowerCase();
      if (lower.indexOf("project ") === 0 && lower.indexOf(" created.") !== -1) {
        return { title: "Started " + project.title, detail: null, kind: "start" };
      }
      if (lower.indexOf("module started:") === 0) {
        return {
          title: "Started " + project.title,
          detail: message.replace(/^Module started:\s*/i, ""),
          kind: "start",
        };
      }
      if (lower.indexOf("step completed:") === 0) {
        return {
          title: "Completed a step in " + project.title,
          detail: message.replace(/^Step completed:\s*/i, ""),
          kind: "success",
        };
      }
      if (lower.indexOf("module checklist completed") !== -1) {
        return {
          title: "Completed " + project.title,
          detail: "Checklist complete. Add proof or publish it when ready.",
          kind: "success",
        };
      }
      if (
        lower.indexOf("proof link added") !== -1 ||
        lower.indexOf("proof upload saved") !== -1 ||
        lower.indexOf("artifact generated") !== -1 ||
        lower.indexOf("website artifact generated") !== -1
      ) {
        return {
          title: "Attached proof to " + project.title,
          detail: null,
          kind: "success",
        };
      }
      if (lower.indexOf("reply generated") !== -1) {
        return {
          title: "Used Chat Tutor on " + project.title,
          detail: null,
          kind: "success",
        };
      }
      return null;
    }

    var actions = [];
    updates.forEach(function (event) {
      var action = toUserAction(event);
      if (!action) return;
      actions.push({
        id: event.id,
        title: action.title,
        detail: action.detail,
        kind: action.kind,
        createdAt: event.createdAt,
      });
    });

    (Array.isArray(summary.projects) ? summary.projects : []).forEach(function (project) {
      var buildLog = Array.isArray(project.buildLog) ? project.buildLog : [];
      buildLog.forEach(function (entry) {
        var action = toProjectLogAction(project, entry);
        if (!action) return;
        actions.push({
          id: entry.id,
          title: action.title,
          detail: action.detail,
          kind: action.kind,
          createdAt: entry.createdAt,
        });
      });

      var projectCreatedAt = timeValue(project.createdAt);
      var projectUpdatedAt = timeValue(project.updatedAt);
      var finishedQuickly =
        (project.state === "built" || project.state === "showcased") &&
        projectCreatedAt > 0 &&
        projectUpdatedAt > 0 &&
        Math.abs(projectUpdatedAt - projectCreatedAt) < 300000;

      if (!finishedQuickly && projectCreatedAt > 0) {
        actions.push({
          id: "project-created-" + project.id,
          title: "Started " + project.title,
          detail: null,
          kind: "start",
          createdAt: project.createdAt,
        });
      }
      if ((project.state === "built" || project.state === "showcased") && projectUpdatedAt > 0) {
        actions.push({
          id: "project-completed-" + project.id,
          title: "Completed " + project.title,
          detail: null,
          kind: "success",
          createdAt: project.updatedAt,
        });
      }
    });

    var gamification = summary.gamification && typeof summary.gamification === "object" ? summary.gamification : {};
    (Array.isArray(gamification.achievements) ? gamification.achievements : [])
      .filter(function (achievement) { return achievement && achievement.unlocked && achievement.unlockedAt; })
      .forEach(function (achievement) {
        actions.push({
          id: "achievement-" + achievement.key,
          title: "Achievement unlocked: " + achievement.title,
          detail: achievement.description || null,
          kind: "success",
          createdAt: achievement.unlockedAt,
        });
      });
    (Array.isArray(gamification.badges) ? gamification.badges : [])
      .filter(function (badge) { return badge && badge.unlocked && badge.unlockedAt; })
      .forEach(function (badge) {
        actions.push({
          id: "badge-" + badge.key,
          title: "Badge unlocked: " + badge.title,
          detail: badge.description || null,
          kind: "success",
          createdAt: badge.unlockedAt,
        });
      });

    actions.sort(function (left, right) {
      return timeValue(right.createdAt) - timeValue(left.createdAt);
    });

    var dedupedActions = [];
    var seenActionKeys = new Set();
    actions.forEach(function (entry) {
      var actionKey = [entry.title, String(entry.detail || ""), relativeTimeLabel(entry.createdAt)].join("|");
      if (seenActionKeys.has(actionKey)) return;
      seenActionKeys.add(actionKey);
      dedupedActions.push(entry);
    });

    var eventsHtml = dedupedActions
      .map(function (entry) {
        var tone = actionTone(entry.kind);
        return (
          '<article class="glass p-5 rounded-xl border ' + tone.card + ' flex gap-4">' +
          '<div class="w-10 h-10 rounded shrink-0 ' + tone.icon + ' flex items-center justify-center mt-1">' +
          '<i class="fa-solid ' + tone.iconName + '"></i></div>' +
          '<div class="min-w-0 flex-1">' +
          '<div class="flex items-center justify-between gap-3 mb-1">' +
          '<h4 class="font-medium text-slate-900 text-base">' + escapeHtml(entry.title) + "</h4>" +
          '<span class="text-[10px] text-slate-500 whitespace-nowrap">' + relativeTimeLabel(entry.createdAt) + "</span>" +
          "</div>" +
          (entry.detail ? '<p class="text-xs text-slate-600">' + escapeHtml(entry.detail) + "</p>" : "") +
          "</div></article>"
        );
      })
      .join("");

    // Self-healing render (pattern from hydrateAiNewsPage): the feed HTML is
    // derived from the in-memory summary above, so a React hydration-fallback
    // clobber re-renders into the LIVE container without any network call.
    var updatesRenderState = { clobberRecheckScheduled: false };

    function liveUpdatesContentWrap() {
      var node = document.querySelector(UPDATES_WRAP_SELECTOR);
      if (node && node.isConnected) return node;
      return contentWrap && contentWrap.isConnected ? contentWrap : null;
    }

    function updatesOutputStillRendered() {
      var marker = document.querySelector("[data-updates-rendered='1']");
      return Boolean(marker && marker.isConnected);
    }

    function renderActivity() {
      var liveWrap = liveUpdatesContentWrap();
      if (liveWrap) contentWrap = liveWrap;
      if (!contentWrap || !contentWrap.isConnected) return;

      contentWrap.innerHTML =
        '<div class="space-y-4" data-updates-rendered="1">' +
        '<div class="flex flex-col md:flex-row md:items-center md:justify-between gap-3">' +
        '<div><h2 class="text-lg font-display font-semibold text-slate-900">Recent user activity</h2>' +
        '<p class="text-xs text-slate-500 mt-1">Sign-up and build actions only.</p></div>' +
        '<button type="button" data-updates-refresh="1" class="btn btn-secondary text-xs"><i class="fa-solid fa-rotate-right mr-2"></i>Refresh Activity</button>' +
        "</div>" +
        (eventsHtml || '<div class="glass p-5 rounded-xl border border-slate-300 bg-slate-50 text-slate-700">No user actions yet. Start a pack or message Chat Tutor to populate this feed.</div>') +
        "</div>";

      var refreshButton = contentWrap.querySelector("button[data-updates-refresh='1']");
      if (refreshButton) {
        refreshButton.addEventListener("click", async function () {
          var original = refreshButton.innerHTML;
          refreshButton.setAttribute("disabled", "true");
          refreshButton.innerHTML = '<i class="fa-solid fa-spinner fa-spin mr-2"></i>Refreshing';
          try {
            invalidateActiveUserDataCache();
            toast("Activity refreshed.", false);
            await hydrateUpdatesPage();
          } catch (err) {
            toast(err instanceof Error ? err.message : "Unable to refresh activity", true);
          } finally {
            refreshButton.removeAttribute("disabled");
            refreshButton.innerHTML = original;
          }
        });
      }

      scheduleRouteClobberRecovery({
        page: "activity",
        path: "/dashboard/updates",
        state: updatesRenderState,
        isStillRendered: updatesOutputStillRendered,
        rerender: renderActivity,
      });
    }

    renderActivity();
  }

  async function hydrateAiNewsPage() {
    captureEvent("dashboard_tab_viewed", { tab: "ai_news" });
    var AI_NEWS_WRAP_SELECTOR = "main .p-10.max-w-4xl.mx-auto.w-full.pb-24.space-y-4";
    var contentWrap = document.querySelector(AI_NEWS_WRAP_SELECTOR);
    if (!contentWrap) return;

    // Live regression fix (2026-07-08): React's hydration fallback (e.g.
    // mid-deploy HTML/chunk skew) can replace the route subtree AFTER this
    // hydration wrote the stories, leaving our output detached and the server
    // skeleton visible — with no error and no re-hydration (the RouteHydrator
    // skip-guard sees the path as already hydrated). Render into the LIVE
    // container every time, keep the last payload in memory, and re-render
    // once if a later check finds our output gone. No network involved.
    var lastNewsResult = null;
    var clobberRecheckScheduled = false;

    function liveContentWrap() {
      var node = document.querySelector(AI_NEWS_WRAP_SELECTOR);
      if (node && node.isConnected) return node;
      return contentWrap && contentWrap.isConnected ? contentWrap : null;
    }

    function aiNewsOutputStillRendered() {
      var target = liveContentWrap();
      return Boolean(target && target.querySelector("[data-ai-news-rendered='1']"));
    }

    function scheduleClobberRecheck() {
      if (clobberRecheckScheduled) return;
      clobberRecheckScheduled = true;
      // Also let the RouteHydrator skip-guard see a clobber on this route.
      registerRouteRenderProbe("/dashboard/ai-news", aiNewsOutputStillRendered);
      [1500, 4000].forEach(function (delayMs) {
        window.setTimeout(function () {
          if (!lastNewsResult) return;
          // The user may have navigated away before the timer fired — never
          // write news into another page's container.
          if (currentPath !== "/dashboard/ai-news") return;
          var target = liveContentWrap();
          if (!target) return;
          if (target.querySelector("[data-ai-news-rendered='1']")) return;
          clearRouteHydratedGuard();
          captureEvent("ai_news_rerendered_after_clobber", { delay_ms: delayMs });
          renderNews(lastNewsResult);
        }, delayMs);
      });
    }

    function renderLoading(message) {
      var loadingTarget = liveContentWrap();
      if (loadingTarget) contentWrap = loadingTarget;
      contentWrap.innerHTML =
        '<section class="glass p-6 rounded-xl border border-sky-300 bg-sky-50 runtime-loading-panel">' +
        '<div class="flex items-center gap-3 text-sky-900 mb-4">' +
        '<span class="runtime-loader-spinner"></span>' +
        '<span class="font-semibold">Preparing today&apos;s AI news briefing</span>' +
        "</div>" +
        '<p class="text-sm text-slate-700 mb-4">' + escapeHtml(message || "AI news stories picked for your field, from feeds we fetched today.") + "</p>" +
        '<div class="space-y-3">' +
        '<div class="rounded-xl border border-sky-200 bg-white/90 p-4">' +
        '<div class="flex items-center justify-between gap-3 mb-2"><div class="h-3 w-20 rounded bg-sky-100 runtime-skeleton"></div><div class="h-3 w-16 rounded bg-sky-100 runtime-skeleton"></div></div>' +
        '<div class="space-y-2"><div class="h-4 w-5/6 rounded bg-sky-100 runtime-skeleton"></div><div class="h-3 rounded bg-sky-100 runtime-skeleton"></div><div class="h-3 w-4/5 rounded bg-sky-100 runtime-skeleton"></div></div>' +
        "</div>" +
        '<div class="rounded-xl border border-sky-200 bg-white/90 p-4">' +
        '<div class="flex items-center justify-between gap-3 mb-2"><div class="h-3 w-20 rounded bg-sky-100 runtime-skeleton"></div><div class="h-3 w-16 rounded bg-sky-100 runtime-skeleton"></div></div>' +
        '<div class="space-y-2"><div class="h-4 w-5/6 rounded bg-sky-100 runtime-skeleton"></div><div class="h-3 rounded bg-sky-100 runtime-skeleton"></div><div class="h-3 w-4/5 rounded bg-sky-100 runtime-skeleton"></div></div>' +
        "</div>" +
        "</div>" +
        "</section>";
    }

    var summary = await getDashboardSummary();
    var summaryUserId = summary && summary.user && summary.user.id ? String(summary.user.id) : null;
    updateSharedUserUi(summary);

    function storyTone(category) {
      var value = String(category || "").toLowerCase();
      if (value === "capabilities") return { accent: "sky", label: "Capabilities" };
      if (value === "tools") return { accent: "violet", label: "Tools" };
      if (value === "job_displacement") return { accent: "rose", label: "Job Impact" };
      if (value === "policy") return { accent: "amber", label: "Policy" };
      return { accent: "emerald", label: "Workflow" };
    }

    function renderNews(result) {
      lastNewsResult = result;
      var liveTarget = liveContentWrap();
      if (liveTarget) contentWrap = liveTarget;
      var insights = Array.isArray(result && result.insights) ? result.insights : [];
      var focusSummary = result && result.focusSummary ? escapeHtml(result.focusSummary) : "AI news stories picked for your field, from feeds we fetched today.";
      var source = result && result.source ? escapeHtml(String(result.source)) : "personalized";
      var cards = insights
        .map(function (insight, index) {
          var tone = storyTone(insight && insight.category);
          var title = escapeHtml(insight && insight.title ? insight.title : "AI Story");
          var summaryText = escapeHtml(insight && insight.summary ? insight.summary : "");
          var why = escapeHtml(insight && insight.whyRelevant ? insight.whyRelevant : "");
          var action = escapeHtml(insight && insight.recommendedAction ? insight.recommendedAction : "");
          // No relevance percentage (2026-12-10): the "why" line carries the
          // phrases the story matched ("Matched: prior authorization"), or nothing.
          var url = escapeHtml(insight && insight.url ? insight.url : "#");
          var sourceLabel = escapeHtml(insight && insight.source ? String(insight.source) : "Source");
          return (
            '<article class="glass p-5 rounded-xl border border-' +
            tone.accent +
            '-300 bg-' +
            tone.accent +
            '-50/90">' +
            '<div class="flex items-center justify-between gap-3 mb-2">' +
            '<div class="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-' +
            tone.accent +
            '-700"><i class="fa-solid fa-newspaper"></i>' +
            tone.label +
            "</div>" +
            "</div>" +
            '<h3 class="text-base font-semibold text-slate-900 mb-2">' +
            title +
            "</h3>" +
            '<p class="text-sm text-slate-700 mb-3">' +
            summaryText +
            "</p>" +
            (why
              ? '<p class="text-xs text-slate-700 mb-2">' + why + "</p>"
              : "") +
            (action
              ? '<p class="text-xs text-slate-700 mb-3"><strong class="font-semibold">Try this:</strong> ' + action + "</p>"
              : "") +
            '<div class="flex items-center justify-between gap-3 text-xs">' +
            '<span class="text-slate-500">' + sourceLabel + "</span>" +
            '<a href="' +
            url +
            '" target="_blank" rel="noreferrer" class="text-sky-700 hover:text-sky-900 font-semibold" data-analytics-event="ai_news_story_clicked" data-analytics-location="ai_news_page" data-analytics-story-index="' + String(index + 1) + '" data-analytics-story-title="' + title + '" data-analytics-story-source="' + sourceLabel + '" data-analytics-destination="' + url + '">Open Story →</a>' +
            "</div>" +
            "</article>"
          );
        })
        .join("");

      // Header: which field this briefing is for and why, with a link to
      // redraw the Career Map (build spec §7). Old cached payloads have no
      // briefingFor and get a neutral "AI news briefing" label.
      var briefingFor = result && result.briefingFor && typeof result.briefingFor === "object" ? result.briefingFor : null;
      var headerLabel = briefingFor && briefingFor.headline ? escapeHtml(String(briefingFor.headline)) : "AI news briefing";
      var changeHref = briefingFor && typeof briefingFor.changeHref === "string" && briefingFor.changeHref.charAt(0) === "/" ? escapeHtml(briefingFor.changeHref) : "";
      var changeLabel = briefingFor && briefingFor.changeLabel ? escapeHtml(String(briefingFor.changeLabel)) : "";
      var shortNote = briefingFor && briefingFor.shortNote ? escapeHtml(String(briefingFor.shortNote)) : "";

      contentWrap.innerHTML =
        '<div class="runtime-content-fade-in space-y-4" data-ai-news-rendered="1">' +
        '<div class="flex flex-col md:flex-row md:items-center md:justify-between gap-3">' +
        '<div class="min-w-0">' +
        '<p class="text-sm font-semibold text-sky-800" data-ai-news-for="1">' + headerLabel + "</p>" +
        (changeHref && changeLabel
          ? '<p class="text-xs mt-1"><a href="' + changeHref + '" class="text-sky-700 hover:text-sky-900 underline" data-analytics-event="ai_news_redraw_map_clicked" data-analytics-location="ai_news_page">' + changeLabel + "</a></p>"
          : "") +
        '<p class="text-sm text-slate-700 mt-1">' +
        focusSummary +
        "</p>" +
        (shortNote ? '<p class="text-xs text-slate-600 mt-1" data-ai-news-short="1">' + shortNote + "</p>" : "") +
        '<p class="text-[11px] text-slate-500 mt-1">Source: ' + source + "</p></div>" +
        '<button type="button" data-ai-news-refresh="1" class="btn btn-secondary text-xs"><i class="fa-solid fa-rotate-right mr-2"></i>Refresh AI News</button>' +
        "</div>" +
        (cards || '<div class="glass p-5 rounded-xl border border-slate-300 bg-slate-50 text-slate-700">No stories available yet. Refresh to try again.</div>') +
        "</div>";
      bindDatasetAnalytics(contentWrap);

      var refreshButton = contentWrap.querySelector("button[data-ai-news-refresh='1']");
      if (refreshButton) {
        refreshButton.addEventListener("click", async function () {
          var original = refreshButton.innerHTML;
          captureEvent("ai_news_refresh_clicked", {
            location: "ai_news_page",
            current_stories_count: insights.length,
          });
          refreshButton.setAttribute("disabled", "true");
          refreshButton.innerHTML = '<i class="fa-solid fa-spinner fa-spin mr-2"></i>Refreshing';
          try {
            var refreshed = await warmHomeNews(summaryUserId, true, { timeoutMs: 18000 });
            if (!refreshed || !Array.isArray(refreshed.insights) || !refreshed.insights.length) {
              throw new Error("Unable to refresh AI news");
            }
            renderNews(refreshed);
            captureEvent("ai_news_loaded", {
              location: "ai_news_page",
              source: "refresh",
              stories_count: refreshed.insights.length,
            });
            toast("AI news refreshed.", false);
          } catch (err) {
            captureEvent("ai_news_load_failed", {
              location: "ai_news_page",
              source: "refresh",
              reason: err instanceof Error ? err.message : "unknown_error",
            });
            toast(err instanceof Error ? err.message : "Unable to refresh AI news", true);
          } finally {
            refreshButton.removeAttribute("disabled");
            refreshButton.innerHTML = original;
          }
        });
      }

      scheduleClobberRecheck();
    }

    var cachedNews = readHomeNewsCache(summaryUserId);
    if (cachedNews && Array.isArray(cachedNews.insights) && cachedNews.insights.length) {
      renderNews(cachedNews);
      captureEvent("ai_news_loaded", {
        location: "ai_news_page",
        source: "cache",
        stories_count: cachedNews.insights.length,
      });
      return;
    }

    renderLoading("AI news stories picked for your field, from feeds we fetched today.");

    try {
      var initial = await warmHomeNews(summaryUserId, false, { timeoutMs: 12000 });
      if (!initial || !Array.isArray(initial.insights) || !initial.insights.length) {
        throw new Error("AI news is taking longer than expected. Refresh to retry.");
      }
      renderNews(initial);
      captureEvent("ai_news_loaded", {
        location: "ai_news_page",
        source: "network",
        stories_count: initial.insights.length,
      });
    } catch (err) {
      captureEvent("ai_news_load_failed", {
        location: "ai_news_page",
        source: "network",
        reason: err instanceof Error ? err.message : "unknown_error",
      });
      renderNews({
        insights: [],
        source: "unavailable",
        focusSummary: err instanceof Error ? err.message : "Unable to load AI news",
      });
    }
  }

  async function hydrateProfilePage() {
    captureEvent("dashboard_tab_viewed", { tab: "profile" });
    var summary = await getDashboardSummary();
    updateSharedUserUi(summary);
    function profileInlineText(value) {
      return String(value || "").replace(/\s+/g, " ").trim();
    }
    var profileUser = summary && summary.user ? summary.user : {};
    var resolvedName = profileInlineText(profileUser.name) || profileInlineText(ctx && ctx.name) || "New Learner";
    var resolvedHeadline = profileInlineText(headlineForUser(profileUser)) || profileInlineText(ctx && ctx.headline) || "Learner";
    var resolvedBio = profileInlineText(profileUser.bio) || "Building practical AI workflows and sharing public proof of execution.";
    var resolvedLinkedIn = profileUser.socialLinks && profileUser.socialLinks.linkedin ? profileUser.socialLinks.linkedin : "";
    var resolvedEmail = ctx.email || profileUser.email || "";

    // Self-healing render (pattern from hydrateAiNewsPage): the resolved
    // profile payload above stays in memory; renderProfile() re-queries the
    // LIVE form nodes on every run and re-binds its controls, so a React
    // hydration-fallback clobber recovers without any network call.
    var profileRenderState = { clobberRecheckScheduled: false };

    function profileOutputStillRendered() {
      var marker = document.querySelector("form[data-profile-rendered='1']");
      return Boolean(marker && marker.isConnected);
    }

    function renderProfile() {
    var profileForm = document.querySelector("form");
    var inputs = profileForm ? profileForm.querySelectorAll("input[type='text']") : [];
    var nameInput = inputs[0] || null;
    var roleInput = inputs[1] || null;
    var bioInput = profileForm ? profileForm.querySelector("textarea") : null;
    var linkedInInput = inputs[2] || null;
    var avatarUrlInput = document.getElementById("profile-avatar-url");

    if (!avatarUrlInput && profileForm) {
      var avatarField = document.createElement("div");
      avatarField.innerHTML =
        '<label class="block text-xs font-medium text-gray-400 mb-1 uppercase tracking-wider">Avatar URL</label>' +
        '<input id="profile-avatar-url" type="url" placeholder="https://..." class="w-full bg-black/40 border border-white/10 rounded-lg px-4 py-2 text-white focus:border-emerald-500 focus:outline-none focus:ring-1 focus:ring-emerald-500 transition">';
      var submitRow = profileForm.querySelector("div.pt-4.mt-4.border-t");
      if (submitRow && submitRow.parentElement) {
        profileForm.insertBefore(avatarField, submitRow);
      } else {
        profileForm.appendChild(avatarField);
      }
      avatarUrlInput = avatarField.querySelector("#profile-avatar-url");
    }

    function trackFieldTouched(el) {
      if (!el || (el.dataset && el.dataset.profileTouchBound === "1")) return;
      if (el.dataset) el.dataset.profileTouchBound = "1";
      el.addEventListener("input", function () {
        if (el.dataset) el.dataset.userTouched = "1";
      });
    }

    function fieldWasTouchedByUser(el) {
      if (!el) return false;
      if (el.dataset && el.dataset.userTouched === "1") return true;
      if (typeof document !== "undefined" && document.activeElement === el) return true;
      if (typeof el.defaultValue === "string" && el.value !== el.defaultValue) return true;
      return false;
    }

    function syncUntouchedField(el, nextValue) {
      if (!el) return;
      trackFieldTouched(el);
      if (fieldWasTouchedByUser(el)) return;
      var normalized = String(nextValue || "");
      if (el.value !== normalized) {
        el.value = normalized;
      }
      if (typeof el.defaultValue === "string" && el.defaultValue !== normalized) {
        el.defaultValue = normalized;
      }
    }

    syncUntouchedField(nameInput, resolvedName);
    syncUntouchedField(roleInput, resolvedHeadline);
    syncUntouchedField(bioInput, resolvedBio);
    syncUntouchedField(linkedInInput, resolvedLinkedIn);
    var identityHeader = profileForm ? profileForm.parentElement && profileForm.parentElement.querySelector(".flex.items-center.gap-6") : null;
    if (identityHeader) {
      var topName = identityHeader.querySelector("h3");
      if (topName) {
        topName.textContent = resolvedName;
      }
      var emailNode = Array.prototype.find.call(identityHeader.querySelectorAll("p"), function (node) {
        return (node.textContent || "").indexOf("@") !== -1;
      });
      if (emailNode && resolvedEmail) {
        emailNode.textContent = resolvedEmail;
      }
    }
    var currentAvatarUrl = ctx.avatarUrl || profileUser.avatarUrl || "";
    function normalizeAvatarValue(input) {
      var raw = typeof input === "string" ? input.trim() : "";
      if (!raw) return undefined;
      if (raw.indexOf("data:image/") === 0) return raw;
      return normalizeUrl(raw);
    }

    function applyAvatarToUi(nextUrl) {
      if (!nextUrl) return;
      Array.prototype.forEach.call(document.querySelectorAll("img[src='/assets/avatar.png'], img[data-role='profile-avatar'], main .flex.items-center.gap-6 img, img[alt='Alex Chen']"), function (img) {
        img.setAttribute("src", nextUrl);
        img.setAttribute("data-role", "profile-avatar");
      });
      if (avatarUrlInput) {
        if (nextUrl.indexOf("data:image/") === 0) {
          avatarUrlInput.value = "";
          avatarUrlInput.placeholder = "Uploaded image saved.";
        } else {
          avatarUrlInput.value = nextUrl;
        }
      }
    }

    async function saveAvatar(nextUrl) {
      var res = await fetch("/api/profile", {
        method: "PATCH",
        headers: requestHeaders(true),
        cache: "no-store",
        credentials: "same-origin",
        body: JSON.stringify({ avatarUrl: nextUrl }),
      });
      var data = await res.json().catch(function () {
        return {};
      });
      if (!res.ok || !data.ok) {
        throw new Error(data && data.error && data.error.message ? data.error.message : "Avatar update failed");
      }
      ctx.avatarUrl = nextUrl;
      currentAvatarUrl = nextUrl;
      saveCtx(ctx);
      applyAvatarToUi(nextUrl);
    }
    if (avatarUrlInput) {
      trackFieldTouched(avatarUrlInput);
      if (!fieldWasTouchedByUser(avatarUrlInput)) {
        if (currentAvatarUrl.indexOf("data:image/") === 0) {
          avatarUrlInput.value = "";
          if (typeof avatarUrlInput.defaultValue === "string") avatarUrlInput.defaultValue = "";
          avatarUrlInput.placeholder = "Uploaded image saved.";
        } else {
          var cleanAvatarInput = currentAvatarUrl.indexOf("/assets/") === 0 ? "" : currentAvatarUrl;
          avatarUrlInput.value = cleanAvatarInput;
          if (typeof avatarUrlInput.defaultValue === "string") avatarUrlInput.defaultValue = cleanAvatarInput;
        }
      }
    }
    registerSummaryRevalidateListener("/dashboard/profile", function (freshSummary) {
      var freshUser = freshSummary && freshSummary.user ? freshSummary.user : {};
      var nextName = profileInlineText(freshUser.name) || resolvedName;
      var nextHeadline = profileInlineText(headlineForUser(freshUser)) || resolvedHeadline;
      var nextBio = profileInlineText(freshUser.bio) || resolvedBio;
      var nextLinkedIn = freshUser.socialLinks && freshUser.socialLinks.linkedin ? freshUser.socialLinks.linkedin : "";
      syncUntouchedField(nameInput, nextName);
      syncUntouchedField(roleInput, nextHeadline);
      syncUntouchedField(bioInput, nextBio);
      syncUntouchedField(linkedInInput, nextLinkedIn);
    });
    if (ctx.email) {
      var emailNode = Array.prototype.find.call(document.querySelectorAll("p.text-sm"), function (node) {
        return (node.textContent || "").indexOf("@") !== -1;
      });
      if (emailNode) emailNode.textContent = ctx.email;
    }

    var avatarElements = document.querySelectorAll("img[src='/assets/avatar.png']");
    if (currentAvatarUrl) {
      Array.prototype.forEach.call(avatarElements, function (img) {
        img.setAttribute("src", currentAvatarUrl);
        if (resolvedName) {
          img.setAttribute("alt", resolvedName);
        }
      });
    }

    var privatePreviewBtn = document.querySelector("a[data-analytics-event='public_profile_preview_clicked']");
    var liveProfileBtn = document.querySelector("a[data-analytics-event='public_profile_clicked'][data-analytics-location='profile_nux']");
    var publishProfileBtn = document.querySelector("button[data-profile-publish='1']");

    function applyPublicProfileUrl(handle, enableSidebar) {
      if (!handle) return null;
      var url = "/u/" + handle + "/";
      if (privatePreviewBtn) {
        setHref(privatePreviewBtn, url);
        privatePreviewBtn.setAttribute("data-analytics-destination", url);
      }
      if (liveProfileBtn) {
        setHref(liveProfileBtn, url);
        liveProfileBtn.setAttribute("data-analytics-destination", url);
      }
      var sidebarPublicLink = document.querySelector("[data-public-profile-link='1']");
      if (sidebarPublicLink && enableSidebar) {
        sidebarPublicLink.setAttribute("href", url);
        sidebarPublicLink.removeAttribute("aria-disabled");
        sidebarPublicLink.classList.remove("opacity-50", "pointer-events-none");
        sidebarPublicLink.setAttribute("data-analytics-destination", url);
      }
      return url;
    }

    if (profileUser.handle) {
      applyPublicProfileUrl(profileUser.handle, Boolean(profileUser.published));
    }

    var saveButton = Array.prototype.find.call(document.querySelectorAll("button"), function (node) {
      return (node.textContent || "").trim() === "Save Changes";
    });

    if (saveButton) {
      bindNodeOnce(saveButton, "click", "profileSave", async function () {
        try {
          var normalizedAvatar = avatarUrlInput && avatarUrlInput.value ? normalizeAvatarValue(avatarUrlInput.value) : undefined;
          var nextAvatar = normalizedAvatar || currentAvatarUrl || null;
          var payload = {
            name: nameInput ? nameInput.value.trim() : resolvedName,
            headline: roleInput ? roleInput.value.trim() : resolvedHeadline,
            bio: bioInput ? bioInput.value.trim() : resolvedBio,
            avatarUrl: nextAvatar,
            socialLinks: {
              linkedin: linkedInInput && linkedInInput.value ? normalizeUrl(linkedInInput.value) : undefined,
            },
          };

          if (linkedInInput && linkedInInput.value && !payload.socialLinks.linkedin) {
            throw new Error("LinkedIn URL is invalid");
          }
          if (avatarUrlInput && avatarUrlInput.value && !normalizedAvatar) {
            throw new Error("Avatar URL is invalid");
          }

          var response = await fetch("/api/profile", {
            method: "PATCH",
            headers: requestHeaders(true),
            cache: "no-store",
            credentials: "same-origin",
            body: JSON.stringify(payload),
          });

          var data = await response.json().catch(function () {
            return {};
          });
          if (!response.ok || !data.ok) {
            throw new Error(data && data.error && data.error.message ? data.error.message : "Profile save failed");
          }

          if (data.profile && data.profile.handle) {
            ctx.handle = data.profile.handle;
            if (payload.name) ctx.name = payload.name;
            if (payload.headline) ctx.headline = payload.headline;
            if (data.profile.avatarUrl) {
              ctx.avatarUrl = data.profile.avatarUrl;
              currentAvatarUrl = data.profile.avatarUrl;
            } else if (nextAvatar) {
              ctx.avatarUrl = nextAvatar;
              currentAvatarUrl = nextAvatar;
            }
            saveCtx(ctx);
            [nameInput, roleInput, bioInput, linkedInInput, avatarUrlInput].forEach(function (el) {
              if (!el) return;
              if (typeof el.defaultValue === "string") el.defaultValue = el.value;
              if (el.dataset) delete el.dataset.userTouched;
            });
            invalidateActiveUserDataCache();
            applyPublicProfileUrl(data.profile.handle, Boolean(data.profile.published));
            if (avatarUrlInput && currentAvatarUrl) avatarUrlInput.value = currentAvatarUrl;
            applyAvatarToUi(currentAvatarUrl);
          }

          captureEvent("profile_saved", {
            has_linkedin: Boolean(payload.socialLinks && payload.socialLinks.linkedin),
            has_avatar: Boolean(currentAvatarUrl),
          });
          toast("Profile saved.", false);
        } catch (err) {
          toast(err instanceof Error ? err.message : "Profile save failed", true);
        }
      });
    }

    if (publishProfileBtn) {
      bindNodeOnce(publishProfileBtn, "click", "profilePublish", async function () {
        var original = publishProfileBtn.innerHTML;
        publishProfileBtn.setAttribute("disabled", "true");
        publishProfileBtn.innerHTML = '<i class="fa-solid fa-spinner fa-spin mr-1"></i>Publishing';
        try {
          var response = await fetch("/api/profile/publish", {
            method: "POST",
            headers: requestHeaders(false),
            cache: "no-store",
            credentials: "same-origin",
          });
          var data = await response.json().catch(function () {
            return {};
          });
          if (!response.ok || !data.ok) {
            throw new Error(data && data.error && data.error.message ? data.error.message : "Unable to publish profile");
          }
          var profileUrl = applyPublicProfileUrl(
            data.profile && data.profile.handle ? data.profile.handle : (ctx.handle || ""),
            true,
          );
          ctx.published = true;
          if (data.profile && data.profile.handle) ctx.handle = data.profile.handle;
          saveCtx(ctx);
          if (!liveProfileBtn && profileUrl) {
            var actionsWrap = publishProfileBtn.parentElement;
            if (actionsWrap) {
              var newLiveLink = document.createElement("a");
              newLiveLink.setAttribute("href", profileUrl);
              newLiveLink.className = "btn btn-secondary text-xs px-4 py-2";
              newLiveLink.setAttribute("data-analytics-event", "public_profile_clicked");
              newLiveLink.setAttribute("data-analytics-location", "profile_nux");
              newLiveLink.setAttribute("data-analytics-destination", profileUrl);
              newLiveLink.innerHTML = '<i class="fa-solid fa-globe mr-1"></i>Open Live Profile';
              actionsWrap.appendChild(newLiveLink);
              liveProfileBtn = newLiveLink;
            }
          }
          captureEvent("profile_published", { destination: profileUrl || null });
          toast("Profile published. Open Live Profile when you are ready.", false);
        } catch (err) {
          toast(err instanceof Error ? err.message : "Unable to publish profile", true);
        } finally {
          publishProfileBtn.removeAttribute("disabled");
          publishProfileBtn.innerHTML = original;
        }
      });
    }

    function openAvatarPicker() {
      if (document.getElementById("avatar-crop-modal")) return;

      var fileInput = document.createElement("input");
      fileInput.type = "file";
      fileInput.accept = "image/*";
      fileInput.style.display = "none";
      document.body.appendChild(fileInput);

      fileInput.addEventListener("change", function () {
        var file = fileInput.files && fileInput.files[0];
        if (!file) {
          fileInput.remove();
          return;
        }

        if (!file.type || file.type.indexOf("image/") !== 0) {
          toast("Please choose an image file.", true);
          fileInput.remove();
          return;
        }

          var objectUrl = URL.createObjectURL(file);
          var backdrop = document.createElement("div");
          backdrop.className = "avatar-crop-backdrop";
          backdrop.id = "avatar-crop-backdrop";

          var modal = document.createElement("div");
          modal.className = "avatar-crop-modal";
          modal.id = "avatar-crop-modal";
          modal.innerHTML =
            '<div class="avatar-crop-header">' +
            '<h3 class="font-display text-lg font-semibold">Crop profile image</h3>' +
            '<button type="button" class="btn btn-secondary" data-avatar-close="1">Cancel</button>' +
            "</div>" +
            '<div class="avatar-crop-stage" data-avatar-stage="1">' +
            '<img data-avatar-image="1" alt="Avatar crop preview">' +
            "</div>" +
            '<div class="avatar-crop-controls">' +
            '<label class="text-xs text-gray-500 uppercase tracking-wider">Zoom</label>' +
            '<input type="range" min="1" max="3" step="0.01" value="1.1" data-avatar-zoom="1">' +
            "</div>" +
            '<div class="avatar-crop-actions">' +
            '<button type="button" class="btn btn-secondary" data-avatar-use-url="1">Use URL</button>' +
            '<button type="button" class="btn btn-primary" data-avatar-save="1">Save Avatar</button>' +
            "</div>";

          document.body.appendChild(backdrop);
          document.body.appendChild(modal);

          var stage = modal.querySelector("[data-avatar-stage='1']");
          var image = modal.querySelector("[data-avatar-image='1']");
          var closeBtn = modal.querySelector("[data-avatar-close='1']");
          var saveBtn = modal.querySelector("[data-avatar-save='1']");
          var urlBtn = modal.querySelector("[data-avatar-use-url='1']");
          var zoomInput = modal.querySelector("[data-avatar-zoom='1']");
          if (!stage || !image || !closeBtn || !saveBtn || !zoomInput || !urlBtn) {
            backdrop.remove();
            modal.remove();
            fileInput.remove();
            URL.revokeObjectURL(objectUrl);
            return;
          }

          var dragStartX = 0;
          var dragStartY = 0;
          var startOffsetX = 0;
          var startOffsetY = 0;
          var dragging = false;
          var offsetX = 0;
          var offsetY = 0;
          var zoom = 1.1;
          var naturalW = 0;
          var naturalH = 0;

          function closeModal() {
            backdrop.remove();
            modal.remove();
            fileInput.remove();
            URL.revokeObjectURL(objectUrl);
          }

          function drawPreview() {
            if (!naturalW || !naturalH) return;
            var stageRect = stage.getBoundingClientRect();
            var baseScale = Math.max(stageRect.width / naturalW, stageRect.height / naturalH);
            var finalScale = baseScale * zoom;
            var drawW = naturalW * finalScale;
            var drawH = naturalH * finalScale;
            var maxX = Math.max(0, (drawW - stageRect.width) / 2);
            var maxY = Math.max(0, (drawH - stageRect.height) / 2);
            if (offsetX > maxX) offsetX = maxX;
            if (offsetX < -maxX) offsetX = -maxX;
            if (offsetY > maxY) offsetY = maxY;
            if (offsetY < -maxY) offsetY = -maxY;
            image.style.width = drawW + "px";
            image.style.height = drawH + "px";
            image.style.transform = "translate(calc(-50% + " + offsetX + "px), calc(-50% + " + offsetY + "px))";
          }

          image.addEventListener("load", function () {
            naturalW = image.naturalWidth || 1;
            naturalH = image.naturalHeight || 1;
            drawPreview();
          });
          image.setAttribute("src", objectUrl);

          zoomInput.addEventListener("input", function () {
            zoom = Number(zoomInput.value || "1.1");
            drawPreview();
          });

          stage.addEventListener("pointerdown", function (event) {
            dragging = true;
            dragStartX = event.clientX;
            dragStartY = event.clientY;
            startOffsetX = offsetX;
            startOffsetY = offsetY;
            stage.setPointerCapture(event.pointerId);
          });

          stage.addEventListener("pointermove", function (event) {
            if (!dragging) return;
            offsetX = startOffsetX + (event.clientX - dragStartX);
            offsetY = startOffsetY + (event.clientY - dragStartY);
            drawPreview();
          });

          stage.addEventListener("pointerup", function (event) {
            dragging = false;
            stage.releasePointerCapture(event.pointerId);
          });

          closeBtn.addEventListener("click", function () {
            closeModal();
          });

          backdrop.addEventListener("click", function () {
            closeModal();
          });

          urlBtn.addEventListener("click", async function () {
            var typed = window.prompt("Paste avatar image URL", currentAvatarUrl || "");
            if (typed === null) return;
            var normalized = normalizeAvatarValue(typed);
            if (!normalized) {
              toast("Avatar URL is invalid.", true);
              return;
            }
            try {
              await saveAvatar(normalized);
              closeModal();
              captureEvent("profile_avatar_updated", { source: "url" });
              toast("Avatar updated.", false);
            } catch (err) {
              toast(err instanceof Error ? err.message : "Avatar update failed", true);
            }
          });

          saveBtn.addEventListener("click", async function () {
            if (!naturalW || !naturalH) return;
            saveBtn.setAttribute("disabled", "true");
            try {
              var outputSize = 512;
              var canvas = document.createElement("canvas");
              canvas.width = outputSize;
              canvas.height = outputSize;
              var ctx2d = canvas.getContext("2d");
              if (!ctx2d) throw new Error("Canvas unavailable");

              var baseScale = Math.max(outputSize / naturalW, outputSize / naturalH);
              var finalScale = baseScale * zoom;
              var drawW = naturalW * finalScale;
              var drawH = naturalH * finalScale;
              var drawX = (outputSize - drawW) / 2 + offsetX;
              var drawY = (outputSize - drawH) / 2 + offsetY;

              ctx2d.fillStyle = "#e2e8f0";
              ctx2d.fillRect(0, 0, outputSize, outputSize);
              ctx2d.drawImage(image, drawX, drawY, drawW, drawH);

              var dataUrl = canvas.toDataURL("image/jpeg", 0.9);
              await saveAvatar(dataUrl);
              closeModal();
              captureEvent("profile_avatar_updated", { source: "upload_crop" });
              toast("Avatar updated.", false);
            } catch (err) {
              saveBtn.removeAttribute("disabled");
              toast(err instanceof Error ? err.message : "Avatar update failed", true);
            }
          });
        });

      fileInput.click();
    }

    Array.prototype.forEach.call(document.querySelectorAll("[data-avatar-trigger='1']"), function (avatarTrigger) {
      bindNodeOnce(avatarTrigger, "click", "avatarPicker", function (event) {
        event.preventDefault();
        openAvatarPicker();
      });
    });

    // Mark the rendered output so a hydration-fallback clobber (which swaps
    // in an unmarked server-rendered form) is detectable and recoverable.
    if (profileForm) {
      profileForm.setAttribute("data-profile-rendered", "1");
      scheduleRouteClobberRecovery({
        page: "profile",
        path: "/dashboard/profile",
        state: profileRenderState,
        isStillRendered: profileOutputStillRendered,
        rerender: renderProfile,
      });
    }
    }

    renderProfile();
  }

  function buildTalentCardElement(candidate) {
    var skills = (candidate.topSkills || []).slice(0, 2);
    var tools = (candidate.topTools || []).slice(0, 3);
    var projectCount = Math.max(1, Math.round((candidate.evidenceScore || 45) / 30));
    var candidateHandle = encodeURIComponent(String(candidate.handle || ""));
    var candidateName = String(candidate.name || "Candidate");
    var candidateRole = String(candidate.role || "AI-native professional");
    var candidateAvatar = sanitizeImageUrl(candidate.avatarUrl) || "/assets/avatar.png";
    var card = document.createElement("a");
    card.setAttribute("href", "/employers/talent/" + candidateHandle);
    card.className = "glass p-6 rounded-2xl hover:bg-white/5 transition border border-white/10 hover:border-emerald-500/40 group relative cursor-pointer";

    var top = document.createElement("div");
    top.className = "flex justify-between items-start mb-4";
    var avatar = document.createElement("img");
    avatar.setAttribute("src", candidateAvatar);
    avatar.setAttribute("width", "64");
    avatar.setAttribute("height", "64");
    avatar.setAttribute("alt", candidateName);
    avatar.className = "w-16 h-16 rounded-full object-cover border border-white/20";
    avatar.style.width = "64px";
    avatar.style.height = "64px";
    avatar.style.objectFit = "cover";
    avatar.setAttribute("loading", "lazy");
    avatar.setAttribute("decoding", "async");
    top.appendChild(avatar);

    var verified = document.createElement("div");
    verified.className = "bg-emerald-500/20 text-emerald-400 w-8 h-8 rounded-full flex items-center justify-center border border-emerald-500/50 shadow-[0_0_10px_rgba(34, 69, 232,0.3)]";
    verified.setAttribute("title", "Verified Human Builder");
    verified.innerHTML = '<i class="fa-solid fa-check text-sm font-bold"></i>';
    top.appendChild(verified);
    card.appendChild(top);

    var nameNode = document.createElement("h3");
    nameNode.className = "text-lg font-medium text-white group-hover:text-emerald-400 transition mb-1";
    nameNode.textContent = candidateName;
    card.appendChild(nameNode);

    var roleNode = document.createElement("p");
    roleNode.className = "text-gray-400 text-sm mb-4";
    roleNode.textContent = candidateRole;
    card.appendChild(roleNode);

    var details = document.createElement("div");
    details.className = "space-y-2 mb-6";
    var projectRow = document.createElement("div");
    projectRow.className = "flex items-center gap-2 text-xs";
    projectRow.innerHTML =
      '<i class="fa-solid fa-diagram-project text-gray-500 w-4"></i>' +
      '<span class="text-gray-300">' + projectCount + " Verified Projects built</span>";
    var toolsRow = document.createElement("div");
    toolsRow.className = "flex items-center gap-2 text-xs";
    toolsRow.innerHTML = '<i class="fa-solid fa-code text-gray-500 w-4"></i>';
    var toolsText = document.createElement("span");
    toolsText.className = "text-gray-300";
    toolsText.textContent = tools.join(", ");
    toolsRow.appendChild(toolsText);
    details.appendChild(projectRow);
    details.appendChild(toolsRow);
    card.appendChild(details);

    var chips = document.createElement("div");
    chips.className = "flex flex-wrap gap-2 mt-auto border-t border-white/10 pt-4";
    skills.forEach(function (skill) {
      var chip = document.createElement("span");
      chip.className = "text-[10px] bg-emerald-500/10 text-emerald-300 border border-emerald-500/20 rounded px-2 py-0.5";
      chip.textContent = String(skill);
      chips.appendChild(chip);
    });
    card.appendChild(chips);
    return card;
  }

  async function hydrateEmployerTalentPage() {
    captureEvent("employer_talent_viewed", { source: "page_load" });
    var header = document.querySelector("h2.text-xl.font-\\[Outfit\\].text-white");
    var grid = document.querySelector(".grid.md\\:grid-cols-2.lg\\:grid-cols-3.gap-6");
    var search = document.querySelector("header input[type='text']");

    if (!grid) return;

    var selectedSkill = null;
    var selectedStatus = "";
    var allRows = null;
    var facetsData = null;

    var skillSection = Array.prototype.find.call(document.querySelectorAll("aside .mb-6"), function (node) {
      return (node.textContent || "").indexOf("Filter by Skill") !== -1;
    });

    async function ensureTalentData() {
      if (allRows && facetsData) return;
      if (!grid.dataset.initialized) {
        grid.dataset.initialized = "1";
        grid.innerHTML =
          '<div class="glass p-6 rounded-2xl border border-white/10 text-gray-400">Loading talent profiles...</div>';
      }
      var baseData = await getJson("/api/employers/talent");
      allRows = baseData.rows || [];
      facetsData = baseData.facets || {};
    }

    function filteredRows() {
      var rows = (allRows || []).slice();
      var query = search && search.value ? search.value.trim().toLowerCase() : "";
      if (selectedSkill) {
        rows = rows.filter(function (candidate) {
          return Array.isArray(candidate.topSkills) && candidate.topSkills.indexOf(selectedSkill) !== -1;
        });
      }
      if (selectedStatus) {
        rows = rows.filter(function (candidate) {
          return candidate.status === selectedStatus;
        });
      }
      if (query) {
        rows = rows.filter(function (candidate) {
          var haystack = (
            String(candidate.handle || "") +
            " " +
            String(candidate.name || "") +
            " " +
            String(candidate.role || "") +
            " " +
            ((candidate.topSkills || []).join(" ")) +
            " " +
            ((candidate.topTools || []).join(" "))
          ).toLowerCase();
          return haystack.indexOf(query) !== -1;
        });
      }

      var isDefaultView = !selectedSkill && !selectedStatus && !query;
      if (isDefaultView) {
        rows = rows.slice(0, 20);
      }
      return rows;
    }

    async function loadRows() {
      await ensureTalentData();
      var rows = filteredRows();

      if (header) {
        header.textContent = rows.length + " Candidates Match Criteria";
      }
      captureEvent("employer_talent_loaded", {
        result_count: rows.length,
        has_search: Boolean(search && search.value.trim()),
        selected_skill: selectedSkill || "",
        selected_status: selectedStatus || "",
      });

      if (skillSection && facetsData.skills && facetsData.skills.length) {
        var list = skillSection.querySelector(".space-y-2");
        if (list && !list.dataset.hydrated) {
          list.dataset.hydrated = "1";
          list.innerHTML = "";
          facetsData.skills.slice(0, 8).forEach(function (skill, index) {
            var id = "skill-filter-" + index;
            var label = document.createElement("label");
            label.className = "flex items-center gap-3 text-gray-300 hover:text-white cursor-pointer group";
            label.innerHTML =
              '<input id="' +
              id +
              '" type="checkbox" class="rounded border-gray-600 bg-gray-800 text-emerald-500 focus:ring-emerald-500">' +
              '<span class="group-hover:underline"></span>';
            setText(label.querySelector("span"), skill);
            var checkbox = label.querySelector("input");
            checkbox.checked = false;
            checkbox.addEventListener("change", function () {
              selectedSkill = checkbox.checked ? skill : null;
              Array.prototype.forEach.call(list.querySelectorAll("input[type='checkbox']"), function (node) {
                if (node !== checkbox) node.checked = false;
              });
              captureEvent("employer_filter_changed", { filter_type: "skill", skill: selectedSkill || "" });
              void loadRows();
            });
            list.appendChild(label);
          });
        }
      }

      grid.innerHTML = "";
      if (!rows.length) {
        var empty = document.createElement("div");
        empty.className = "glass p-6 rounded-2xl border border-white/10 text-gray-400";
        empty.textContent = "No candidates matched the current filters.";
        grid.appendChild(empty);
        return;
      }

      rows.forEach(function (candidate) {
        var card = buildTalentCardElement(candidate);
        if (card) grid.appendChild(card);
      });
    }

    var radios = document.querySelectorAll("input[type='radio'][name='level']");
    var allCandidatesRadio = Array.prototype.find.call(radios, function (radio) {
      var label = radio.closest("label");
      var text = label ? (label.textContent || "").toLowerCase() : "";
      return text.indexOf("all") !== -1;
    });
    if (allCandidatesRadio) {
      allCandidatesRadio.checked = true;
      selectedStatus = "";
    } else if (radios.length > 1) {
      radios[1].checked = true;
      selectedStatus = "";
    }
    Array.prototype.forEach.call(radios, function (radio, index) {
      radio.addEventListener("change", function () {
        if (!radio.checked) return;
        selectedStatus = index === 0 ? "verified" : "";
        captureEvent("employer_filter_changed", { filter_type: "status", status: selectedStatus || "all" });
        void loadRows();
      });
    });

    if (search) {
      var timeout = null;
      search.addEventListener("input", function () {
        window.clearTimeout(timeout);
        timeout = window.setTimeout(function () {
          captureEvent("employer_filter_changed", { filter_type: "search", query_length: search.value.trim().length });
          void loadRows();
        }, 220);
      });
    }

    await loadRows();
  }

  if (currentPath === "/onboarding" && !document.getElementById("onboarding-react-root")) {
    var selectedResumeFilename = null;
    var uploadLabel = byText("p", "Upload Resume (PDF)");
    var uploadCard = uploadLabel ? uploadLabel.closest("div.border-2") : null;
    var careerPathSelect = document.getElementById("onboarding-career-path");
    var linkedinInput = document.getElementById("onboarding-linkedin-url");
    var situationSelect = document.getElementById("onboarding-situation");
    var beginButton = document.getElementById("onboarding-start-assessment");
    var scoreButtons = document.querySelectorAll("button.onboarding-score");
    var chosenScore = Number((ctx && ctx.aiKnowledgeScore) || 3);
    var signUpIntent = readSignUpIntent();

    captureEvent("onboarding_viewed", {
      entry_point: signUpIntent ? "clerk_sign_up" : "direct",
      has_existing_session: Boolean(ctx.sessionId),
      career_path_id: resolvedCareerPathId(null),
    });
    trackFunnelStep("onboarding_viewed", {
      entry_point: signUpIntent ? "clerk_sign_up" : "direct",
      has_existing_session: Boolean(ctx.sessionId),
      career_path_id: resolvedCareerPathId(null),
    });

    function applySelectedScore() {
      Array.prototype.forEach.call(scoreButtons, function (button) {
        var score = Number(button.getAttribute("data-ai-score") || "3");
        if (score === chosenScore) {
          button.classList.add("bg-emerald-500", "border-emerald-500/50", "text-white");
        } else {
          button.classList.remove("bg-emerald-500", "border-emerald-500/50", "text-white");
        }
      });
    }

    Array.prototype.forEach.call(scoreButtons, function (button) {
      button.addEventListener("click", function () {
        chosenScore = Number(button.getAttribute("data-ai-score") || "3");
        applySelectedScore();
        captureEvent("onboarding_ai_knowledge_selected", { ai_knowledge_score: chosenScore });
      });
    });
    applySelectedScore();

    if (uploadCard) {
      var uploader = document.createElement("input");
      uploader.type = "file";
      uploader.accept = ".pdf";
      uploader.style.display = "none";
      document.body.appendChild(uploader);

      uploadCard.addEventListener("click", function () {
        uploader.click();
      });

      uploader.addEventListener("change", async function () {
        var file = uploader.files && uploader.files[0];
        if (!file) return;
        selectedResumeFilename = file.name;
        var dot = file.name.lastIndexOf(".");
        var extension = dot >= 0 ? file.name.slice(dot + 1).toLowerCase() : "unknown";
        captureEvent("onboarding_resume_selected", { resume_attached: true, resume_extension: extension });
        var subtitle = uploadCard.querySelector("p.text-xs");
        if (subtitle) subtitle.textContent = "Selected: " + file.name;
      });
    }

    ensureSession()
      .then(function (bootstrap) {
        var options = (bootstrap && bootstrap.onboardingOptions) || [];
        if (!careerPathSelect) return;
        careerPathSelect.innerHTML = "";
        if (!options.length) {
          var fallbackCareerPathId = resolvedCareerPathId(null);
          options = fallbackCareerPathId ? [{ id: fallbackCareerPathId, name: "Selected Track" }] : [];
        }
        options.forEach(function (option) {
          var item = document.createElement("option");
          item.value = option.id;
          item.textContent = option.name;
          if (option.id === resolvedCareerPathId(null)) item.selected = true;
          careerPathSelect.appendChild(item);
        });

        if (linkedinInput && ctx.linkedinUrl) {
          linkedinInput.value = ctx.linkedinUrl;
        }
      })
      .catch(function (err) {
        toast(err instanceof Error ? err.message : "Unable to initialize onboarding", true);
      });

    if (careerPathSelect) {
      careerPathSelect.addEventListener("change", function () {
        var nextCareerPathId = careerPathSelect.value ? careerPathSelect.value : null;
        ctx.careerPathId = nextCareerPathId;
        saveCtx(ctx);
        captureEvent("career_track_selected", {
          location: "onboarding",
          career_path_id: nextCareerPathId,
        });
      });
    }

    if (beginButton) {
      beginButton.addEventListener("click", async function () {
        if (beginButton.dataset.busy === "1") return;
        beginButton.dataset.busy = "1";
        beginButton.setAttribute("disabled", "true");
        try {
          var goals = Array.prototype.map.call(
            document.querySelectorAll('input[name="onboarding-goal"]:checked'),
            function (node) {
              return node.value;
            },
          );
          if (!goals.length) {
            toast("Select at least one goal.", true);
            return;
          }
          var selectedCareerPath = careerPathSelect && careerPathSelect.value ? careerPathSelect.value : resolvedCareerPathId(null);
          if (!selectedCareerPath) {
            toast("Choose the track that best matches your role.", true);
            return;
          }
          captureEvent("onboarding_start_assessment_clicked", {
            selected_goals_count: goals.length,
            selected_goals: goals,
            career_path_id: selectedCareerPath,
          });
          trackFunnelStep("onboarding_start_assessment_clicked", {
            selected_goals_count: goals.length,
            selected_goals: goals,
            career_path_id: selectedCareerPath,
          });

          var selectedSituation = situationSelect && situationSelect.value ? situationSelect.value : "employed";
          var selectedLinkedIn = linkedinInput && linkedinInput.value ? linkedinInput.value.trim() : "";
          ctx.careerPathId = selectedCareerPath;
          ctx.situation = selectedSituation;
          ctx.aiKnowledgeScore = chosenScore;
          ctx.onboardingGoals = goals;
          if (selectedLinkedIn) ctx.linkedinUrl = selectedLinkedIn;
          saveCtx(ctx);

          var session = await ensureSession();
          await postJson("/api/onboarding/career-import", {
            sessionId: session.id,
            sessionToken: session.token,
            careerPathId: selectedCareerPath,
            linkedinUrl: selectedLinkedIn || null,
            resumeFilename: selectedResumeFilename,
          });
          captureEvent("onboarding_career_import_completed", {
            session_id: session.id,
            career_path_id: selectedCareerPath,
            has_linkedin_url: Boolean(selectedLinkedIn),
            resume_attached: Boolean(selectedResumeFilename),
            ai_knowledge_score: chosenScore,
          });
          trackFunnelStep("onboarding_career_import_completed", {
            session_id: session.id,
            career_path_id: selectedCareerPath,
            has_linkedin_url: Boolean(selectedLinkedIn),
            resume_attached: Boolean(selectedResumeFilename),
            resume_extension: selectedResumeFilename && selectedResumeFilename.indexOf(".") >= 0
              ? selectedResumeFilename.split(".").pop().toLowerCase()
              : null,
            ai_knowledge_score: chosenScore,
          });

          await postJson("/api/onboarding/situation", {
            sessionId: session.id,
            sessionToken: session.token,
            situation: selectedSituation,
            goals: goals,
          });
          captureEvent("onboarding_situation_completed", {
            session_id: session.id,
            situation: selectedSituation,
            selected_goals_count: goals.length,
            selected_goals: goals,
          });
          trackFunnelStep("onboarding_situation_completed", {
            session_id: session.id,
            situation: selectedSituation,
            selected_goals_count: goals.length,
            selected_goals: goals,
            career_path_id: selectedCareerPath,
          });
          captureEvent("onboarding_completed", {
            session_id: session.id,
            situation: selectedSituation,
            selected_goals_count: goals.length,
            selected_goals: goals,
            career_path_id: selectedCareerPath,
          });
          captureEvent("onboarding_assessment_redirected", { session_id: session.id });
          trackFunnelStep("onboarding_completed", {
            session_id: session.id,
            situation: selectedSituation,
            selected_goals_count: goals.length,
            selected_goals: goals,
            career_path_id: selectedCareerPath,
          });

          toast("Onboarding saved. Continue to assessment.", false);
          window.location.href = "/assessment/?sessionId=" + encodeURIComponent(session.id);
        } catch (err) {
          captureEvent("onboarding_submission_failed", {
            reason: err && err.message ? err.message : "unknown_error",
          });
          toast(err instanceof Error ? err.message : "Failed to complete onboarding", true);
        } finally {
          beginButton.dataset.busy = "0";
          beginButton.removeAttribute("disabled");
        }
      });
    }
  }

  if (currentPath === "/assessment") {
    captureEvent("assessment_viewed", {
      has_existing_session: Boolean(ctx.sessionId),
      entry_point: ctx && ctx.sessionId ? "onboarding" : "direct",
      career_path_id: resolvedCareerPathId(null),
    });
    trackFunnelStep("assessment_viewed", {
      has_existing_session: Boolean(ctx.sessionId),
      entry_point: ctx && ctx.sessionId ? "onboarding" : "direct",
      career_path_id: resolvedCareerPathId(null),
    });

    var assessmentCard = document.querySelector(".glass-panel");

    var continueLink = assessmentCard
      ? assessmentCard.querySelector(".flex.justify-between.items-center.pt-6 a.btn.btn-primary, .flex.justify-between.items-center.pt-6 a[href*='/onboarding']")
      : null;
    if (!continueLink) {
      continueLink = Array.prototype.find.call(document.querySelectorAll(".glass-panel a.btn.btn-primary"), function (node) {
        return ((node.textContent || "").toLowerCase().indexOf("continue") !== -1);
      });
    }
    if (continueLink) {
      continueLink.addEventListener("click", async function (event) {
        event.preventDefault();
        captureEvent("assessment_continue_clicked", {
          source: "assessment_page",
          career_path_id: resolvedCareerPathId(null),
        });
        trackFunnelStep("assessment_continue_clicked", {
          source: "assessment_page",
          career_path_id: resolvedCareerPathId(null),
        });
        try {
          var session = await ensureSession();
          var start = await postJson("/api/assessment/start", {
            sessionId: session.id,
            sessionToken: session.token,
          });
          captureEvent("assessment_started", {
            session_id: session.id,
            assessment_id: start.assessment.id,
            career_path_id: resolvedCareerPathId(null),
          });
          trackFunnelStep("assessment_started", {
            session_id: session.id,
            assessment_id: start.assessment.id,
            career_path_id: resolvedCareerPathId(null),
          });
          var checked = document.querySelector('input[name="goal"]:checked');
          var selectedValue = 3;
          var selectedGoal = "learn_foundations";
          if (checked) {
            var label = checked.closest("label");
            var text = label ? (label.textContent || "").toLowerCase() : "";
            if (text.indexOf("automate") !== -1) {
              selectedValue = 5;
              selectedGoal = "ship_ai_projects";
            }
            if (text.indexOf("showcase") !== -1 || text.indexOf("job") !== -1) {
              selectedValue = 4;
              selectedGoal = "showcase_for_job";
            }
          }

          await postJson("/api/assessment/submit", {
            assessmentId: start.assessment.id,
            answers: [{ questionId: "primary_goal", value: selectedValue }],
          });
          captureEvent("assessment_submitted", {
            session_id: session.id,
            assessment_id: start.assessment.id,
            primary_goal: selectedGoal,
            primary_goal_value: selectedValue,
            career_path_id: resolvedCareerPathId(null),
          });
          trackFunnelStep("assessment_submitted", {
            session_id: session.id,
            assessment_id: start.assessment.id,
            primary_goal: selectedGoal,
            primary_goal_value: selectedValue,
            career_path_id: resolvedCareerPathId(null),
          });

          var validGoalSet = {
            build_business: true,
            upskill_current_job: true,
            showcase_for_job: true,
            ship_ai_projects: true,
            learn_foundations: true,
          };
          var selectedGoals = Array.isArray(ctx.onboardingGoals)
            ? ctx.onboardingGoals.filter(function (entry) { return Boolean(validGoalSet[entry]); })
            : [];
          if (!selectedGoals.length) {
            selectedGoals = [selectedGoal];
          }
          var selectedSituation = typeof ctx.situation === "string" ? ctx.situation : "employed";

          await postJson("/api/onboarding/situation", {
            sessionId: session.id,
            sessionToken: session.token,
            situation: selectedSituation,
            goals: selectedGoals,
          });
          captureEvent("assessment_completed", {
            session_id: session.id,
            assessment_id: start.assessment.id,
            situation: selectedSituation,
            selected_goals_count: selectedGoals.length,
            selected_goals: selectedGoals,
            primary_goal: selectedGoal,
            primary_goal_value: selectedValue,
            career_path_id: resolvedCareerPathId(null),
          });
          trackFunnelStep("assessment_completed", {
            session_id: session.id,
            assessment_id: start.assessment.id,
            selected_goals_count: selectedGoals.length,
            selected_goals: selectedGoals,
            situation: selectedSituation,
            primary_goal: selectedGoal,
            primary_goal_value: selectedValue,
            career_path_id: resolvedCareerPathId(null),
          });
          captureEvent("assessment_dashboard_redirected", {
            session_id: session.id,
            assessment_id: start.assessment.id,
            situation: selectedSituation,
            career_path_id: resolvedCareerPathId(null),
          });
          trackFunnelStep("assessment_dashboard_redirected", {
            session_id: session.id,
            assessment_id: start.assessment.id,
            situation: selectedSituation,
            career_path_id: resolvedCareerPathId(null),
          });

          toast("Assessment submitted.", false);
          window.location.href = "/dashboard/?welcome=1";
        } catch (err) {
          if (isUnauthenticatedError(err)) {
            captureEvent("assessment_failed_auth_required", {
              reason: err && err.message ? err.message : "auth_required",
            });
            redirectToSignIn("/assessment/");
            return;
          }
          captureEvent("assessment_failed", {
            reason: err && err.message ? err.message : "unknown_error",
          });
          toast(err instanceof Error ? err.message : "Assessment failed", true);
        }
      });
    }
  }

  async function hydrateCurrentPath() {
    captureEvent("app_route_hydrate_started", { path: currentPath });
    if (currentPath === "/dashboard") {
      await hydrateDashboardHome();
      captureEvent("app_route_hydrate_completed", { path: currentPath });
      return;
    }

    if (currentPath === "/dashboard/projects") {
      await hydrateProjectsPage();
      captureEvent("app_route_hydrate_completed", { path: currentPath });
      return;
    }

    if (currentPath === "/dashboard/chat") {
      await hydrateChatPage();
      captureEvent("app_route_hydrate_completed", { path: currentPath });
      return;
    }

    if (currentPath === "/dashboard/social") {
      await hydrateSocialPage();
      captureEvent("app_route_hydrate_completed", { path: currentPath });
      return;
    }

    if (currentPath === "/dashboard/ai-news") {
      await hydrateAiNewsPage();
      captureEvent("app_route_hydrate_completed", { path: currentPath });
      return;
    }

    if (currentPath === "/dashboard/updates") {
      await hydrateUpdatesPage();
      captureEvent("app_route_hydrate_completed", { path: currentPath });
      return;
    }

    if (currentPath === "/dashboard/profile") {
      await hydrateProfilePage();
      captureEvent("app_route_hydrate_completed", { path: currentPath });
      return;
    }

    if (currentPath === "/employers/talent") {
      captureEvent("employer_talent_viewed", { source: "page_load" });
      captureEvent("app_route_hydrate_completed", { path: currentPath });
      return;
    }

    if (currentPath.indexOf("/dashboard/admin") === 0) {
      // Admin pages are fully server-rendered: known no-op hydration. Reveal
      // is already guaranteed by theme-script (admin paths never hold for
      // runtime); marking ready here too is belt-and-suspenders in case the
      // attribute was reset elsewhere.
      document.documentElement.setAttribute("data-runtime-ready", "1");
      captureEvent("app_route_hydrate_completed", { path: currentPath, mode: "admin_noop" });
      return;
    }

    if (
      currentPath === "/dashboard/map" ||
      currentPath.indexOf("/dashboard/map/") === 0 ||
      currentPath === "/dashboard/proof" ||
      currentPath.indexOf("/dashboard/proof/") === 0 ||
      currentPath === "/dashboard/course" ||
      currentPath.indexOf("/dashboard/course/") === 0
    ) {
      // Career Map and Proof Studio pages are server-rendered React (like the
      // admin pages): nothing to hydrate, just release the first-paint hold.
      document.documentElement.setAttribute("data-runtime-ready", "1");
      captureEvent("app_route_hydrate_completed", { path: currentPath, mode: "server_rendered_noop" });
      return;
    }

    if (
      currentPath.indexOf("/dashboard/") === 0 &&
      currentPath.indexOf("/dashboard/admin") !== 0
    ) {
      // Unknown /dashboard/* path (e.g. /dashboard/news): nothing hydrates it,
      // so the first-paint hold would never release. Mark the runtime ready
      // and send the user to the dashboard home instead of an infinite
      // spinner. Admin pages hydrate server-side and are excluded.
      captureEvent("app_route_unknown_dashboard_redirected", { path: currentPath });
      document.documentElement.setAttribute("data-runtime-ready", "1");
      window.location.replace("/dashboard/");
      return;
    }
  }

  function syncPathAttributes() {
    currentPath = normalizedPath(window.location.pathname);
    if (document && document.documentElement) {
      document.documentElement.setAttribute("data-path", currentPath);
    }
    if (document && document.body) {
      document.body.setAttribute("data-path", currentPath);
    }
  }

  function markRouteHydrated(pathname) {
    lastHydratedPath = normalizedPath(pathname || currentPath);
    if (typeof window !== "undefined") {
      window.__AITUTOR_LAST_HYDRATED_PATH = lastHydratedPath;
    }
  }

  function clearRouteHydratedGuard() {
    // Lets both the runtime skip-guard and the React DashboardRouteHydrator
    // (which reads __AITUTOR_LAST_HYDRATED_PATH) re-hydrate this route.
    lastHydratedPath = null;
    if (typeof window !== "undefined") {
      window.__AITUTOR_LAST_HYDRATED_PATH = null;
    }
  }

  function registerRouteRenderProbe(pathname, isStillRendered) {
    lastRouteRenderProbe = {
      path: normalizedPath(pathname),
      isStillRendered: isStillRendered,
    };
  }

  function hydratedOutputDetached() {
    if (!lastRouteRenderProbe || lastRouteRenderProbe.path !== currentPath) return false;
    try {
      return !lastRouteRenderProbe.isStillRendered();
    } catch {
      return false;
    }
  }

  // Shared self-healing recheck (pattern extracted from hydrateAiNewsPage's
  // 2026-07-08 live regression fix): after a hydrator renders, verify at
  // 1.5s/4s that its output is still attached; if React's hydration fallback
  // clobbered it, re-render once from the in-memory payload — no network.
  function scheduleRouteClobberRecovery(options) {
    var state = options.state || {};
    if (state.clobberRecheckScheduled) return;
    state.clobberRecheckScheduled = true;
    var pagePath = normalizedPath(options.path);
    registerRouteRenderProbe(pagePath, options.isStillRendered);
    [1500, 4000].forEach(function (delayMs) {
      window.setTimeout(function () {
        // The user may have navigated away before the timer fired — never
        // write this page's output into another page's container.
        if (currentPath !== pagePath) return;
        var stillRendered = true;
        try {
          stillRendered = Boolean(options.isStillRendered());
        } catch {
          stillRendered = true;
        }
        if (stillRendered) return;
        clearRouteHydratedGuard();
        captureEvent("dashboard_rerendered_after_clobber", {
          page: options.page,
          delay_ms: delayMs,
        });
        try {
          options.rerender();
        } catch {
          // Recovery must never throw out of the timer callback.
        }
      }, delayMs);
    });
  }

  function routeHydrate() {
    syncPathAttributes();
    if (routeHydrateInFlight) {
      if (routeHydrateInFlightPath === currentPath) return routeHydrateInFlight;
      // Fast tab switch (live 2026-12-09): the previous page was still
      // hydrating when this one rendered. Returning that promise used to mark
      // THIS path hydrated without hydrating it, leaving its loader up for
      // good. Wait for the old run, then hydrate the page now on screen.
      return routeHydrateInFlight
        .catch(function () {})
        .then(function () {
          return routeHydrate();
        });
    }
    if (lastHydratedPath === currentPath && document.documentElement.getAttribute("data-runtime-ready") === "1") {
      if (!hydratedOutputDetached()) {
        return Promise.resolve();
      }
      // The route looks hydrated but the rendered output was replaced by
      // React's hydration fallback — clear the guard and hydrate again.
      clearRouteHydratedGuard();
    }

    var hydratingPath = currentPath;
    routeHydrateInFlightPath = hydratingPath;
    routeHydrateInFlight = (async function () {
      wireThemeToggle();
      if (isDashboardPath) {
        document.documentElement.setAttribute("data-mobile-nav", "closed");
        var navBootstrap = readDashboardBootstrap();
        if (navBootstrap) {
          applyAuthData(navBootstrap, "server_bootstrap_nav");
        }
      }
      try {
        if (needsAuth() && (!hasAppliedAuthCtx || !readAuthSessionCache())) {
          await syncAuthContext();
        }
      } catch (err) {
        if (isDashboardPath) {
          renderDashboardHydrationError(err);
          markRouteHydrated(hydratingPath);
          return;
        }
        throw err;
      }
      try {
        await hydrateCurrentPath();
        bindDatasetAnalytics(document);
      } catch (err) {
        captureEvent("app_route_hydrate_failed", {
          path: currentPath,
          reason: err && err.message ? err.message : "unknown_error",
        });
        if (isDashboardPath) {
          renderDashboardHydrationError(err);
          markRouteHydrated(hydratingPath);
          return;
        }
        throw err;
      }
      clearDashboardSkeletons();
      persistDashboardSnapshot(currentPath);
      document.documentElement.setAttribute("data-runtime-ready", "1");
      markRouteHydrated(hydratingPath);
    })().finally(function () {
      routeHydrateInFlight = null;
      routeHydrateInFlightPath = null;
    });

    return routeHydrateInFlight;
  }

  window.__AITUTOR_ROUTE_HYDRATE = routeHydrate;
  window.__AITUTOR_INVALIDATE_CACHE = invalidateActiveUserDataCache;
  window.__AITUTOR_CLEAR_CACHES = function () {
    MEMORY_CACHE_BY_USER = {};
    SUMMARY_REVALIDATE_LISTENERS = {};
    resetCtxIdentity();
  };

  async function boot() {
    captureEvent("app_boot_started", { path: currentPath });
    markRouteHydrated(currentPath);
    var holdRevealUntilHydrated = false;
    try {
      applyAcquisitionLandingVariant();
      maybeTrackAuthEntryEvents();
      wireThemeToggle();
      if (!holdRevealUntilHydrated) {
        document.documentElement.setAttribute("data-runtime-ready", "1");
      }
      var dashboardBootstrap = readDashboardBootstrap();
      if (dashboardBootstrap) {
        applyAuthData(dashboardBootstrap, "server_bootstrap");
      }
      await trySyncLandingAuth();
      if (!dashboardBootstrap) {
        await syncOptionalAuthUi();
      }

      try {
        if (needsAuth() && (!hasAppliedAuthCtx || !readAuthSessionCache())) {
          await syncAuthContext();
        }
      } catch (err) {
        if (needsAuth()) {
          toast(err instanceof Error ? err.message : "Authentication required", true);
        }
      }

      try {
        await maybeClaimOnboardingSession();
      } catch {
        // Non-blocking; dashboard can continue loading.
      }

      maybeTrackDashboardWelcomeStep();
      ensureMobileDashboardNav();
      try {
        await hydrateCurrentPath();
        bindDatasetAnalytics(document);
      } catch (err) {
        captureEvent("app_route_hydrate_failed", {
          path: currentPath,
          reason: err && err.message ? err.message : "unknown_error",
        });
        if (isDashboardPath) {
          renderDashboardHydrationError(err);
        } else {
          throw err;
        }
      }
      captureEvent("app_boot_completed", { path: currentPath });
    } finally {
      if (!hasAppliedAuthCtx && !needsAuth()) {
        applyCtxImmediately();
      }
      clearDashboardSkeletons();
      persistDashboardSnapshot(currentPath);
      document.documentElement.setAttribute("data-runtime-ready", "1");
      markRouteHydrated(currentPath);
    }
  }

  void boot();
})();
