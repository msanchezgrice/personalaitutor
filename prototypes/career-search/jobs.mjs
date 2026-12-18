import initialDirectory from "./data/employer-index.json" with {type:"json"}
import initialFederal from "./data/federal-index.json" with {type:"json"}
import {federalSearch,readFederal} from "./federal.mjs"
let publicJobs=initialFederal
export const publicDirectory=()=>publicJobs
export const firstOpenings=(query,emit,lookup=namedOpenings)=>{
  const route=query.entry===true&&routeId(query.transition)
  const terms=route?[...new Set([query.title,...routeQueries[route]])]:titles(query.title)
  return lookup(directory,locate(query.location),query.radius,terms,emit)
}
let directory=initialDirectory
export function useBoards(boards){
 const updated=boards.find(b=>b.provider==="usajobs"&&b.slug==="public"&&Array.isArray(b.jobs))
 publicJobs=updated?.asOf>=initialFederal.asOf?updated:initialFederal
 const byKey=new Map([...initialDirectory,...boards.filter(b=>b.provider!=="usajobs")].map(b=>[b.provider+":"+b.slug,b]))
 directory=[...byKey.values()]
}
import {directorySearch,readBoardJob,namedOpenings} from "./directory.mjs"
import {employerSearch as searchEmployers,recheckEmployer} from "./employers.mjs"
import {routeQueries,routeId} from "./paths.mjs"
export {readEmployer,nearbyEmployerLinks} from "./employers.mjs"
import {refinePosting,mergeRate} from "./posting.mjs"
import {pageSearch,recheckPage,searchCareers,recheckCareers} from "./employer-pages.mjs"
import {checkEmployer} from "./availability.mjs";
import {skillPlan,sharedSkills} from "./reverse.mjs";
import {localSearch} from "./local.mjs";
import {programSearch,programUrl,fetchProgram} from "./programs.mjs";
import {entryEvidence,entryTitles,unrelatedAmount} from "./entry.mjs";
import {extraFeeds,mergeOpenings} from "./feeds.mjs";
import atlas from "./data/atlas.json" with {type:"json"};
import map from "./data/map.json" with {type:"json"};
import cityData from "./data/cities.json" with {type:"json"};
import zipData from "./data/zip.json" with {type:"json"};
import verified from "./data/verified.json" with {type:"json"};
import { createHash } from "node:crypto";
import { isIP } from "node:net";
export const data = name => ({map:{...map,atlas},zip:zipData,verified})[name];
export const digest = (s) => createHash("sha256").update(s).digest("hex");
export function fail(status, message) {
  throw Object.assign(new Error(message), { status });
}
export function clean(t, n = 120) {
  return typeof t === "string"
    ? t
        .replace(/[\u0000-\u001f]/g, " ")
        .replace(/\s+/g, " ")
        .trim()
        .slice(0, n)
    : "";
}
const flat = (t) =>
  clean(t)
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "");
const postal = new Map(),
  cities = new Map(),
  regions = new Map();
for (const [zip, city, abbr, state, lat, lng] of data("zip")) {
  if (!abbr || ["MH", "FM"].includes(abbr)) continue;
  const p = { city, abbr, state, lat: Number(lat), lng: Number(lng) };
  postal.set(zip, p);
  for (const name of [abbr, state]) {
    const k = flat(city + name);
    if (!cities.has(k)) cities.set(k, p);
    regions.set(flat(name), { state, abbr });
  }
}
// A city's first ZIP can be well outside its center. Override only city
// lookups. Postal searches must keep the coordinates of the supplied ZIP.
for (const [city, abbr, lat, lng] of cityData) {
  const previous = cities.get(flat(city + abbr));
  if (!previous || previous.city.toLowerCase() !== city.toLowerCase()) continue;
  const point = { ...previous, lat, lng };
  for (const region of [abbr, previous.state]) cities.set(flat(city + region), point);
}
export function locate(input) {
  const loc = clean(input, 80);
  if (!loc || ["usa", "us", "nationwide", "unitedstates"].includes(flat(loc)))
    return { label: "United States" };
  const p = postal.get(loc) || cities.get(flat(loc)) || regions.get(flat(loc));
  if (!p)
    fail(
      400,
      "Enter a five-digit US ZIP, city and state, or a state. Leave it blank for nationwide results.",
    );
  return { ...p, label: p.city ? p.city + ", " + p.abbr : p.state };
}
export function distance(p, a, b) {
  if (!Number.isFinite(a) || !Number.isFinite(b) || !Number.isFinite(p.lat))
    return null;
  const rad = (x) => (x * Math.PI) / 180;
  const k =
    Math.sin(rad(a - p.lat) / 2) ** 2 +
    Math.cos(rad(a)) * Math.cos(rad(p.lat)) * Math.sin(rad(b - p.lng) / 2) ** 2;
  return 7918 * Math.asin(Math.min(1, Math.sqrt(k)));
}
export function safeLink(s) {
  try {
    const u = new URL(s);
    if (
      u.protocol !== "https:" ||
      u.username ||
      u.password ||
      u.port ||
      !u.hostname.includes(".") ||
      isIP(u.hostname) ||
      /\.(local|internal|localhost|test)$/.test(u.hostname)
    )
      return null;
    return u.href;
  } catch {
    return null;
  }
}
const text = (t) =>
  clean(
    String(t || "")
      .replace(/&amp;(?=(?:amp|nbsp|quot|#39|gt|lt);)/gi,"&")
      .replace(/<[^>]*>/g, " ")
      .replace(/&amp;/g, "&")
      .replace(/&nbsp;/g, " ")
      .replace(/&#39;/g, "'")
      .replace(/&quot;/g, '"')
      .replace(/&lt;|&gt;/g, " "),
    8500,
  );
const registry = data("verified");
const tidyURL = (u) => {
  let url = new URL(u);
  for (const k of [...url.searchParams.keys()])
    if (/^utm_|^gh_src$|^source$/i.test(k)) url.searchParams.delete(k);
  url.hash = "";
  url.searchParams.sort();
  return url.href.replace(/\/$/, "");
};
export const idFor = (url) => digest(tidyURL(url)).slice(0, 32);
const names = {
  "receptionist":["Front Desk Receptionist","Medical Receptionist","Scheduling Coordinator"],
  "medical receptionist":["Medical Office Receptionist","Patient Access Representative","Patient Services Representative"],
  "customer support specialist":["Customer Success Representative","Customer Service Coordinator","Client Support Specialist"],
  "patient services representative":["Patient Scheduler","Patient Service Representative","Patient Coordinator"],
  "customer service representative":["Customer Care Representative","Customer Service Specialist","Customer Support Representative"],
  "warehouse associate":["Warehouse Worker","Order Picker","Shipping and Receiving Clerk"],
  "retail sales associate":["Retail Associate","Retail Sales Consultant","Store Associate"],
  "hotel front desk agent":["Front Desk Agent","Guest Service Agent","Front Desk Clerk"],
  "accounts payable specialist":["Accounts Payable Clerk","Accounts Payable Coordinator","Accounts Payable Associate"],
  "technical support technician":["Help Desk Technician","Desktop Support Technician","IT Support Specialist"],
  "kitchen cook":["Line Cook","Prep Cook","Restaurant Cook"],
  "line cook":["Prep Cook","Restaurant Cook"],
  "warehouse inventory clerk":["Inventory Clerk","Inventory Specialist","Inventory Control Clerk"],
  "lead business systems analyst":["Senior Business Systems Analyst","Business Systems Analyst"],
  "administrative support assistant":["Administrative Assistant","Office Assistant"],
  "customer service specialist":["Customer Service Representative","Customer Service Associate"],
  "hotel receptionist":["Front Desk Agent","Guest Service Agent"],
  "benefits specialist":["Benefits Coordinator","Benefits Administrator"],
  "cloud infrastructure engineer":["Cloud Engineer","Cloud Operations Engineer"],
  "clinical nurse educator":["Nurse Educator","Clinical Educator"],
  "learning and development manager":["Training and Development Manager","Learning Development Manager"],
  "help desk analyst":["Service Desk Analyst","IT Support Analyst","Help Desk Technician"],
  "it support specialist":["Desktop Support Specialist","Help Desk Technician","Service Desk Technician"],
  "accounts payable clerk":["Accounts Payable Specialist","Accounts Payable Assistant","AP Clerk"],
  "administrative assistant":["Administrative Coordinator","Office Assistant","Office Coordinator"],
  "patient access representative":["Patient Registration Representative","Patient Access Specialist","Patient Services Representative"],
  "emergency medical technician":["EMT","Emergency Department Technician","ER Technician"],
  "nurse educator":["Clinical Nurse Educator","Clinical Educator","Nursing Educator"],
  "hr specialist":["Human Resources Specialist","HR Generalist","Human Resources Generalist"],
  "human resources specialist":["HR Specialist","HR Generalist","Human Resources Generalist"],
  "graphic designer":["Production Designer","Visual Designer","Brand Designer"],
  "business systems analyst":["IT Business Analyst","Business Analyst","Systems Analyst"],
  "learning and development specialist":["Training Specialist","Learning Specialist","Training Coordinator"],
  "cloud engineer":["Cloud Infrastructure Engineer","Cloud Systems Engineer","Cloud Administrator"],
  "bank teller":["Teller","Relationship Banker","Member Service Representative"],
  "emergency department technician":["ER Technician","ED Technician","Emergency Room Technician"],
  "patient care coordinator":["Patient Services Coordinator","Patient Access Coordinator","Care Coordinator"],
  "office coordinator":["Office Assistant","Administrative Assistant","Administrative Coordinator"],
  "member service representative":["Member Services Representative","Branch Associate","Member Service Specialist"],
  "benefits analyst":["Benefits Administrator","Benefits Specialist","Employee Benefits Analyst"],
  "education program manager":["Education Program Coordinator","Education Manager","Program Manager, Education"],
  "clinical education manager":["Manager of Clinical Education","Manager, Clinical Education","Clinical Education Director"],
  "director of learning and development":["Learning and Development Director","Director of Training","Training Director"],
  "branch operations manager":["Branch Manager","Assistant Branch Manager","Banking Center Manager"],
  "claims supervisor":["Claims Team Lead","Claims Manager","Claims Team Leader"],
  "ems supervisor":["EMS Coordinator","Emergency Medical Services Supervisor","Field Supervisor, EMS"],

  "logistics coordinator":["Transportation Coordinator","Shipping Coordinator","Logistics Specialist"],
  "inventory control specialist": [
    "Inventory Control Clerk",
    "Warehouse Support Specialist",
    "Inventory Specialist",
  ],
  "shipping clerk": [
    "Shipping and Receiving Clerk",
    "Shipping & Receiving Clerk",
    "Shipping Coordinator",
  ],
  "dispatch coordinator": ["Logistics Coordinator", "Dispatcher"],
  "registered nurse": ["Staff Nurse", "RN"],

};
const titleIndex = new Map();
for (const f of data("map").families)
  titleIndex.set(f.titles[0].toLowerCase(), f.titles.slice(1, 3));
// Expand only a catalog label, never reinterpret a free-form or senior title.
const commonTitles=new Map();
for(const {titles:[canonical,...aliases]} of Object.values(map.occupations)){
  const senior=/\b(senior|director|chief|lead|executive|supervisor|manager|partner|principal|president|intern|trainee)s?\b/i;
  const termsOfLabel=new Set(terms(canonical).map(s=>s.replace(/s$/,"")));
  const filtered=aliases.filter(name=>name.length<=65&&name.length>3&&!/[(),/@]/.test(name)&&
    (!senior.test(name)||senior.test(canonical))&&terms(name).some(t=>termsOfLabel.has(t.replace(/s$/,""))));
  commonTitles.set(clean(canonical,92).toLowerCase(),filtered)
}
export function titles(t) {
  let q = clean(t, 92);
  if (q.length < 2 || /https?:|@|[\r\n]/i.test(String(t)) || !/\p{L}/u.test(q))
    fail(400, "Enter a job title without contact information.");
  // Plural occupation labels are often poor exact queries.
  const variants =
    names[q.toLowerCase()] ||
    (titleIndex.get(q.toLowerCase()) || []).filter((a) =>
      terms(q).every((t) => terms(a).includes(t)),
    );
  const single = q.replace(
    /(ers|ants|ors|ians|sts|ives|des|rks|ses|les|ics|ges|ces|rds|tes)$/i,
    (m) => m.slice(0, -1),
  );
  return [...new Set([q, ...variants, single, ...(commonTitles.get(q.toLowerCase())||[])])].slice(0, 4);
}
function money(x) {
  if (!x || x.currency !== "USD") return [];
  const unit = {
    hourly: "hour",
    hour: "hour",
    yearly: "year",
    annual: "year",
    annually: "year",
    year: "year",
  }[x.period];
  const a = Number(x.min) || null,
    b = Number(x.max) || null;
  return unit &&
    (a === null || a > 0) &&
    (b === null || b > 0) &&
    (a > 0 || b > 0) &&
    !(a && b && a > b)
    ? [a, b, unit]
    : [];
}
function terms(q) {
  return q
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter(
      (x) =>
        x.length > 1 && !["and", "of", "the", "in", "for", "to"].includes(x),
    );
}
// Word-bag matches can turn “Engineer, Google Cloud” into “Cloud Engineer”.
// Keep the role order, allowing short specializations, and explicit inversions.
export function matchesTitle(query,title) {
  const wanted=terms(query),actual=terms(title);
  if(!wanted.length)return false;
  if(actual.some((word,start)=>{
    if(word!==wanted[0])return false;
    let index=start;
    for(const part of wanted.slice(1)){
      const next=actual.indexOf(part,index+1);
      if(next<0||next-index>3)return false;
      index=next;
    }
    return true;
  }))return true;
  const [head,topic]=title.split(/[,–—:]/).map(terms);
  if(!topic&&wanted.length===2&&/^(engineer|analyst|specialist)$/i.test(wanted[1])){
    return actual.length===2&&actual[0]===wanted[1]&&actual[1]===wanted[0];
  }
  if(!topic||wanted.length<2||head.at(-1)!==wanted.at(-1))return false;
  if(head.length===1&&wanted.length===2&&topic.length===2&&topic[1]===wanted[0])return true;
  return wanted.slice(0,-1).every((word,i)=>topic[i]===word);
}
export function normalize(j, p, r, queries) {
  const url = safeLink(j.application_link),
    title = clean(j.job_title),
    company = clean(j.company_name);
  if (!url || !title || !company || !j._id || !Array.isArray(j.locations))
    return null;
  if (!queries.some(q=>matchesTitle(q,title)))return null;
  const queryWords = queries[0]?.toLowerCase();
  if (
    queryWords?.endsWith("product manager") &&
    /\bproduct (pr|marketing|public relations) manager\b/i.test(title)
  )
    return null;
  if (queryWords === "office assistant" && /executive assistant/i.test(title))
    return null;
  const places = j.locations
    .filter((x) => x.country === "United States")
    .map((x) => {
      const [lon, lat] = x.coordinates?.coordinates || [];
      const city = x.city || x.address?.split(",")[0] || "";
      const town =
        /\b(high school|middle school|elementary school|shopping center)\b/i.test(
          city,
        )
          ? ""
          : city;
      return {
        label: clean([...new Set([town, x.region].filter(Boolean))].join(", ")),
        region: x.region,
        d: distance(p, lat, lon),
      };
    })
    .filter((x) =>
      p.city ? x.d !== null && x.d <= r : p.state ? x.region === p.state : true,
    )
    .sort((a, b) => (a.d ?? 1e6) - (b.d ?? 1e6));
  if (!places.length) return null;
  const place = places[0],
    desc = text(j.description);
  if (!desc) return null;
  return {
    id: idFor(url),
    remoteId: String(j._id),
    url,
    title,
    company,
    location: place.label || clean(j.location_raw),
    exactMiles:place.d, distance: place.d === null ? null : Math.round(place.d),
    kind: clean(j.location_type),
    ...(/\bdaytime hours\b/i.test(desc)
      ? {
          shift: ["Daytime hours", clean(j.location_type)]
            .filter(Boolean)
            .join(" · "),
        }
      : {}),
    date: clean(j.date_posted, 10),
    pay: money(j.salary_range),
    minYears: Number.isFinite(j.yoe_range?.min) ? j.yoe_range.min : null,
    education: clean(j.education_level,90),
    estimated: /estimated (?:salary|pay)|salary estimate|typical pay|ote only|on.target earnings/i.test(desc),
    listed: !!money(j.salary_range)[0] && !unrelatedAmount(desc,money(j.salary_range)[0]) && (desc.replace(/,/g,"").match(/\$\s*\d+(?:\.\d+)?[kK]?/g)||[]).some(t=>Math.abs(parseFloat(t.slice(1))*(/k$/i.test(t)?1000:1)-money(j.salary_range)[0])<0.001),
    requirements: text(j.description?.split(/<h2[^>]*>Requirements<\/h2>/i)[1]?.split(/<h2/i)[0] || j.requirements_summary || "").slice(0,1350),
    desc,
    summary: text(j.requirements_summary || desc).slice(0, 245),
    source: "Hirebase",
    checked: Date.now(),
  };
}
export async function publicListing(rec, p, r) {
  const { board, id, city, version } = rec;
  const [lat, lng] = registry.places[city];
  const d = distance(p, lat, lng);
  if (p.city ? d > r : p.state && p.abbr !== "IL") return;
  const res = await fetch(
    "https://boards-api.greenhouse.io/v1/boards/" +
      board +
      "/jobs/" +
      id +
      "?questions=true&pay_transparency=true",
    { signal: AbortSignal.timeout(20000) },
  );
  if (!res.ok) return;
  const raw = await res.json(),
    url = "https://job-boards.greenhouse.io/" + board + "/jobs/" + id;
  const desc = text(
    raw.content?.replaceAll("&lt;", "<").replaceAll("&gt;", ">"),
  );
  if (
    raw.absolute_url !== url ||
    raw.updated_at !== version ||
    raw.title.trim() !== rec.title ||
    !raw.location.name.includes(city) ||
    !rec.anchors.every((k) => desc.toLowerCase().includes(k.toLowerCase())) ||
    !raw.questions?.length
  )
    return;
  return {
    id: idFor(url),
    remoteId: id,
    url,
    company: rec.company,
    title: rec.title,
    location: city + ", IL",
    exactMiles:d, distance: d === null ? null : Math.round(d),
    kind: "On site",
    pay: rec.pay.length ? [rec.pay[0], rec.pay[1], rec.pay[2] || "hour"] : [],
    date: raw.first_published.slice(0, 10),
    summary: rec.what,
    desc: rec.what + " " + rec.need + " " + rec.shift + " " + rec.note,
    need: rec.need,
    note: rec.note,
    shift: rec.shift,
    weight: rec.weight,
    question: rec.check,
    source: "Greenhouse",
    availability:{status:"open",method:"Employer application available",at:Date.now()},
    fields: raw.questions
      .filter((q) => q.required && q.label.length < 65)
      .map((q) => q.label),
    checked: Date.now(),
  };
}
export const summarize = ({ desc, employerText, remoteId, query, exactMiles, directoryKey, ...j }) => ({
  ...j,
});
export function makeSearch({ token, supplementToken, directOnly = false, dedicated = false, request = fetch, maxRecords = 500, pageSize = 60, supplement = false, extras = extraFeeds, local = extras===extraFeeds, employerSearch=searchEmployers }) {
  let used = 0, resumeAt = 0;
  if(dedicated)pageSize=Math.min(16,pageSize);
  const cache = new Map();
  async function invoke(payload) {
    if (resumeAt>Date.now()) fail(429, "The national index is temporarily limited.");
    if (!token) fail(503, "The national jobs account is unavailable.");
    if (used + payload.limit > maxRecords)
      fail(
        429,
        "Search volume is high. Try again shortly. Existing results are still available.",
      );
    used += payload.limit;
    const res = await request("https://treg.to/call/hirebase.jobs.search", {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-Treg-Token": token },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(30000),
    });
    if (res.status===429){
      const daily=/daily usage limit|daily.call.cap/i.test(await res.text())
      resumeAt=Date.now()+(daily?900000:Math.min(900,Number(res.headers.get("retry-after"))||60)*1000)
      fail(429,"The national index is temporarily limited.")
    }
    if (!res.ok)
      fail(502, "Job search is temporarily unavailable. Please try again.");
    const obj = await res.json();
    if (!Array.isArray(obj.jobs))
      fail(502, "Job results could not be verified.");
    return obj;
  }
  async function run(q, p, r, page = 1, fresh=false, override=null, announce) {
    const queries = override||titles(q),
      payload = {
        job_titles: queries,
        geo_locations: [
          {
            country: "United States",
            ...(p.state ? { region: p.state } : {}),
            ...(p.city ? { city: p.city } : {}),
          },
        ],
        ...(p.city
          ? { geofilter_params: { mode: "auto", radius: r, unit: "mi" } }
          : {}),
        days_ago: 30,
        limit: pageSize,
        page,
      };
    const direct = registry.jobs.filter(
      (j) =>
        supplement && page === 1 &&
        queries.some(
          (x) =>
            x.toLowerCase() === j.title.split(" (")[0].toLowerCase() ||
            j.title.toLowerCase().includes(x.toLowerCase()),
        ),
    );
    // Let the interactive caller check the fastest feed while the other
    // providers are still responding. Only public rows enter the shared cache.
    const national=directOnly?Promise.resolve(null):invoke(payload)
    const nearby=page===1?extras({token:dedicated?supplementToken:token,p,r,queries,fresh}):Promise.resolve({jobs:[],sources:[]})
    if(announce){
      national.then(obj=>announce((obj?.jobs||[]).map(row=>normalize(row,p,r,queries)).filter(Boolean))).catch(()=>{})
      nearby.then(part=>announce(part.jobs)).catch(()=>{})
    }
    const [provider, extra, ...boards] = await Promise.allSettled([
      national, nearby,
      ...direct.map((j) => publicListing(j, p, r)),
    ]);
    const jobs = boards.map((o) => o.value).filter(Boolean),
      obj = provider.value;
    if(!obj&&!jobs.length&&(!extra.value||page>1))throw provider.reason;
    const primary=(obj?.jobs||[]).map(row=>normalize(row,p,r,queries)).filter(Boolean);
    return {
      jobs:mergeOpenings([...jobs,...(extra.value?.jobs||[]),...primary]),
      sources:[...(obj?["Hirebase"]:[]),...(extra.value?.sources||[])],
      national:obj?"available":resumeAt>Date.now()?"limited":"unavailable",
      partial:(!directOnly&&!obj)||!extra.value||!!extra.value.partial,
      more: page < Math.min(8, obj?.total_pages || 1),
      place: p.label,
      queries,
    };
  }
  return async ({ title, location, radius, page = 1, entry=false,transition="",discovery }, fresh = false, follow = [], recover = false, announce) => {
    const p = locate(location),
      r = Number(radius || 25);
    if (
      ![5, 10, 15, 20, 25, 35, 50, 100].includes(r) ||
      !Number.isInteger(page) ||
      page < 1 ||
      page > 8
    )
      fail(400, "Check search radius and page.");
    // Scan the local board inventory before filtering by title. The employer
    // adapters receive only geography or controlled occupation names. There
    // is no third metered query and no shared cache of applicant evidence.
    if(Array.isArray(discovery)){
      const {terms,routes}=skillPlan(discovery)
      const calls=[extras({p,r,queries:null,fresh})]
      if(local&&p.abbr){
        calls.push(directorySearch(directory,p,r,discovery,follow,request,recover))
        if(p.city)calls.push(federalSearch(publicJobs,{p,r,labels:discovery}))
        if(discovery.includes("Food service"))calls.push(employerSearch({transition:"kitchen",p,r,fresh}))
        if(discovery.includes("Construction"))calls.push(employerSearch({transition:"build",p,r,fresh}))
        if(discovery.some(x=>["Retail sales","Cash handling"].includes(x)))calls.push(employerSearch({transition:"shop",p,r,fresh}))
        if(discovery.some(x=>["Inventory","Orders & shipping","Phone support"].includes(x)))calls.push(employerSearch({transition:"freight",p,r,fresh}))
        if(discovery.some(x=>["Inventory","Orders & shipping","Customer service","Office support"].includes(x)))calls.push(employerSearch({transition:"uniform",p,r,fresh}))
        if(discovery.some(x=>["Retail sales","Cash handling","Inventory","Customer service"].includes(x)))calls.push(employerSearch({transition:"store",p,r,fresh}))
        if(discovery.some(x=>["Patient care","Office support","Scheduling","Recordkeeping","Clinical education"].includes(x)))calls.push(employerSearch({transition:"clinic",p,r,fresh}))
        if(discovery.some(x=>["Patient care","Claims","Office support","Scheduling","Recordkeeping","Phone support"].includes(x)))calls.push(employerSearch({transition:"access",p,r,fresh}))
        if(discovery.some(x=>["Inventory","Orders & shipping","Customer service","Office support"].includes(x)))calls.push(employerSearch({transition:"supply",p,r,fresh}))
        for(const title of terms.slice(0,2))calls.push(localSearch({title,p,r,token:null,fresh,expand:true}))
        if(discovery.some(label=>["Customer service","Retail sales","Cash handling","Phone support","Troubleshooting"].includes(label)))calls.push(employerSearch({transition:"service",p,r,fresh}))
        if(discovery.some(label=>["Customer service","Retail sales","Cash handling","Patient care"].includes(label)))calls.push(programSearch("Customer Service",p,r,zipData,fresh))
        for(const id of routes)calls.push(employerSearch({transition:id,p,r,fresh}))
      }
      const settled=await Promise.allSettled(calls)
      const parts=settled.flatMap(v=>v.value?[v.value]:[])
      const jobs=mergeOpenings(parts.flatMap(part=>part.jobs).filter(j=>sharedSkills(j,discovery).length))
      return {jobs,place:p.label,queries:terms,more:false,requireLive:true,refresh:fresh,
        ...(follow.length?{rechecked:parts.flatMap(o=>o.rechecked||[])}:{}),
        sources:[...new Set(parts.flatMap(part=>part.sources))],
        partial:parts.length!==calls.length||parts.some(part=>part.partial)}
    }
    transition=page===1?routeId(transition):""
    const q = clean(title, 92),
      aliases=transition?routeQueries[transition]:entry===true&&page===1 ? entryTitles(q) : [],
      key = JSON.stringify([q.toLowerCase(), p, r, page, aliases,entry===true,transition]);
    const prev = cache.get(key);
    if (!fresh && prev && prev.until > Date.now()) return prev.value;
    // One metered request per track. Keep the more specific title first.
    const family=titles(q)
    const grouped=dedicated&&transition?[...new Set([...family,...aliases])]:null
    const primary=run(q,p,r,page,fresh,grouped,announce);
    // Related titles get their own page budget. Only actual employer language
    // can bring a different title into the list. Recheck with the original query.
    const standard = dedicated||!aliases.length?primary:Promise.allSettled([primary,run(q,p,r,1,fresh,aliases)]).then(([main,other])=>{
      const a=main.value,b=other.value;
      const leads=(b?.jobs||[]).filter(j=>transition||entryEvidence(j)).map(j=>({...j,adjacent:true}));
      if(!a&&!leads.length)throw main.reason;
      return {...(a||b),jobs:mergeOpenings([...(a?.jobs||[]),...leads]),
        sources:[...new Set([...(a?.sources||[]),...(b?.sources||[])])],more:!!a?.more,
        partial:!a||!b||!!a.partial||!!b.partial};
    });
    const value=!local&&!transition?standard:page>1||!p.abbr?standard.then(part=>({...part,requireLive:true,refresh:fresh})):Promise.allSettled([
      standard,local?pageSearch(p,r,titles(q),fresh,announce):{jobs:[],sources:[]},
      local?searchCareers(p,titles(q),fresh,announce,undefined,undefined,r):{jobs:[],sources:[]},
      local?localSearch({title:q,p,r,token:transition||dedicated?null:token,fresh,expand:entry===true}):{jobs:[],sources:[]},
      transition?employerSearch({transition,p,r,fresh}):{jobs:[],sources:[]},
      local&&entry===true&&(!transition||["bank","health"].includes(transition))?programSearch(q,p,r,zipData,fresh):Promise.resolve({jobs:[],sources:[]})
    ]).then(parts=>{
      const successful=parts.map(v=>v.value).filter(Boolean)
      if(!successful.some(d=>d.sources?.length||d.jobs.length))throw parts[0].reason||new Error("No source available")
      const all=successful.flatMap(d=>d.jobs)
      // Prefer a current employer record over a duplicate from an index.
      const jobs=mergeOpenings(all.sort((a,b)=>Number(!!b.availability)-Number(!!a.availability)))
      return {place:p.label,queries:titles(q),more:false,national:resumeAt>Date.now()?"limited":"unavailable",...parts[0].value,jobs,
        sources:[...new Set(successful.flatMap(d=>d.sources||[]))],
        partial:parts.some(v=>!v.value||v.value.partial),requireLive:true,refresh:fresh}
    })
    if (cache.size>=96) cache.delete(cache.keys().next().value);
    cache.set(key, { until: Date.now() + 600000, value });
    try {
      return await value;
    } catch (err) {
      cache.delete(key);
      throw err;
    }
  };
}
// Pasted listings are owner-scoped documents. No remote fetch, public
// indexing, or validation of the applicant's link takes place here.
export function pastedJob(input){
 const company=clean(input.company,120),title=clean(input.title,140)
 const raw=typeof input.description==="string"?input.description.trim():""
 if(company.length<2||title.length<2||/[<>]|https?:|@/i.test(company+title))
    fail(400,"Add the job title and employer as they appear in the posting.")
 if(raw.length>12000)fail(400,"Keep the responsibilities, qualifications and pay. Leave out the company boilerplate.")
 const desc=clean(raw.replace(/<[^>]*>/g," ").replace(/https?:\/\/\S+|[^\s@]+@[^\s@]+/gi," "),12000)
 if(desc.split(/\s+/).length<10||desc.length<55)fail(400,"Paste a few sentences about the duties and qualifications from the listing.")
 const link=typeof input.url==="string"?input.url.trim():""
 const url=link&&safeLink(link)
 if(link&&(!url||link.length>1500||/[\s<>]/.test(link)))fail(400,"Use the full https link to the job or leave the link blank.")
 const id=digest(JSON.stringify(["provided",company.toLowerCase(),title.toLowerCase(),desc,url])).slice(0,32)
 // Preserve line boundaries when extracting the qualifications. Compound
 // headings and repeated "requirements" should not split a sentence in two.
 const lines=raw.replace(/<[^>]*>/g," ").replace(/https?:\/\/\S+|[^\s@]+@[^\s@]+/gi," ")
  .split(/\r?\n/).map(s=>clean(s,1200).replace(/^[•*–-]\s*/,"")).filter(Boolean)
 const heading=/^(?:(?:required |minimum |preferred |key )?(?:qualifications|requirements)|what you(?: will)? bring|what we.re looking for)\s*:?$/i
 const start=lines.findIndex(s=>heading.test(s))
 const details=[]
 for(const line of start<0?[]:lines.slice(start+1)){
  if(/^(?:benefits|about us|compensation|total rewards|how to apply|equal opportunity)\s*:?$/i.test(line))break
  if(heading.test(line)||/^(?:educational?\/training requirements\/experience|minimum skills, knowledge & ability requirements)/i.test(line))continue
  details.push(line.replace(/([^.!?;:])$/,"$1."))
 }
 const requirements=details.join(" ")||desc.split(/\b(?:required qualifications|requirements|what you bring)\s*:\s*/i).slice(1).join(" ")||desc
 const job=refinePosting({id,company,title,desc,url,pasted:true,source:"Your posting",location:"Pasted job",
   employerText:desc,requirements:requirements.slice(0,1200),summary:desc.slice(0,260),
   checked:Date.now(),availability:{status:"provided",method:"Provided by you"},pay:[],listed:false,estimated:false})
 return job
}
export async function verifyJob(job,search){
  if(job.pasted===true&&job.source==="Your posting")return job
  const live=await fetchJob(job,search)
  if(!live)return
  if(live.source==="Local employer"&&live.availability?.status==="posted"&&live.url.includes(".myworkdayjobs.com/")){
    const {requirements,...availability}=await checkEmployer(live,true)
    if(availability.status==="closed")return
    if(availability.status==="open")return refinePosting({...live,availability,employerText:requirements||live.employerText})
  }
  return refinePosting(live)
}
async function fetchJob(job, search) {
  if(job.source==="Employer careers API")return recheckCareers(job)
  if(job.source==="Employer posting")return recheckPage(job)
  if(job.federal){
    const rec=publicJobs.jobs.find(row=>row.id===job.remoteId&&row.title===job.title&&row.company===job.company)
    if(!rec)return
    const row=await readFederal(rec,locate(job.location),5)
    return row?.id===job.id&&row.url===job.url&&row.location===job.location?{...row,distance:job.distance,exactMiles:job.exactMiles}:undefined
  }
  if(job.indexed){
    const employer=directory.find(b=>b.name===job.company&&b.jobs.some(([id])=>id===job.remoteId))
    if(!employer)return
    const {provider,slug,name}=employer
    const row=await readBoardJob({provider,slug,name,id:job.remoteId,title:job.title,location:job.location},locate(job.location),25)
    return row?.id===job.id&&row.url===job.url?{...row,distance:job.distance}:undefined
  }
  if(job.source==="Local employer")return recheckEmployer(job)
  if (job.source === "Greenhouse") {
    const rec = registry.jobs.find((j) => j.id === job.remoteId);
    return rec && (await publicListing(rec, {}, 100));
  }
  if(job.source==="Employer careers"&&programUrl(job.url)){
    const current=await fetchProgram(job.url)
    return current?.id===job.id&&current.location===job.location&&current.title===job.title?{...current,distance:job.distance}:undefined
  }
  const fresh = await search(job.query, true);
  const record=fresh.jobs.find(
    (o) =>
      o.id === job.id && o.title === job.title && o.company === job.company && o.location===job.location,
  )
  if(!record||!fresh.requireLive)return record
  const {requirements,band,...availability}=await checkEmployer(record,true)
  if(availability.status==="closed")return
  return {...mergeRate(record,band),availability,employerText:requirements||record.employerText||(job.employerText===job.desc?record.desc:undefined)}
}
export {wageArea,outlooks,marketFor,benchmarkFor} from "./market.mjs";
export {pipeJob,boardJob,mergeOpenings} from "./feeds.mjs";
