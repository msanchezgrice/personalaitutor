import { CAREER_MAP_TITLES, getCareerMapTitle } from "@aitutor/shared";
import { RemapSiteHeader } from "@/components/remap/site-chrome";
import { practiceUser, practiceWork } from "@/lib/practice-store";
import { findCareerMapByToken, getLatestCareerMapForProfile, isCareerMapBrowserOwner } from "@/lib/career-map/store";
import { linkCareerMapsForLearner, readCareerMapCookieToken, readCareerMapOwnerCookie } from "@/lib/career-map-linking";
import { Practice } from "./practice";

export const dynamic = "force-dynamic";
export const metadata = {
  title: "Free AI practice | My AI Skill Tutor",
  description: "Spot an AI mistake, check it against the facts and keep a corrected brief.",
  robots: { index: false, follow: false },
};

async function ownedMap(id?: string) {
  const [token, ownerKey] = await Promise.all([readCareerMapCookieToken(), readCareerMapOwnerCookie()]);
  if (token && ownerKey) {
    const row = await findCareerMapByToken(token);
    if (
      row?.map &&
      (!row.learnerProfileId || row.learnerProfileId === id) &&
      isCareerMapBrowserOwner(row, { token, ownerKey })
    ) {
      if (id && !row.learnerProfileId)
        await linkCareerMapsForLearner({ learnerProfileId: id, cookieToken: token, ownerKey });
      return row;
    }
  }
  return id ? getLatestCareerMapForProfile(id) : null;
}

export default async function Page({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;
  const user = await practiceUser();
  const [saved, record] = await Promise.all([
    user ? practiceWork(user.id).catch(() => null) : [],
    ownedMap(user?.id).catch(() => null),
  ]);
  const choices = CAREER_MAP_TITLES.map(({ id, title }) => ({ id, title })).sort((a, b) =>
    a.title.localeCompare(b.title),
  );
  const suggestions = record?.map
    ? [record.map.primary, ...record.map.alternates].map((r) => getCareerMapTitle(r.titleId)?.familyId || r.titleId)
    : [];
  const requested = typeof params.role === "string" ? getCareerMapTitle(params.role) : null;
  const role = requested?.familyId || saved?.[0]?.role || suggestions[0] || "retail-sales-associate";
  const number = params.task === "3" ? 3 : params.task === "2" ? 2 : params.task === "1" ? 1 : null;
  const task = number ?? [1, 2, 3].find((n) => !saved?.some((x) => x.role === role && x.task === n)) ?? 1;
  const mail =
    params.utm_source === "email" || params.utm_source === "lifecycle_email" || params.utm_medium === "email";
  return (
    <div className="rm">
      <RemapSiteHeader signedIn={!!user} hidePrimaryAction />
      <Practice
        key={role + ":" + task}
        role={role}
        task={task}
        choices={choices}
        suggestions={suggestions}
        signedIn={!!user}
        paid={!!user?.paid}
        saved={saved ?? []}
        unavailable={!saved}
        mapPath={record?.map ? "/map/" + encodeURIComponent(record.token) : null}
        email={mail}
        emailRef={mail && typeof params.ref === "string" && /^[a-f0-9]{24}$/.test(params.ref) ? params.ref : null}
        resume={params.resume === "1"}
        direct={!number && !requested && !user}
      />
    </div>
  );
}
