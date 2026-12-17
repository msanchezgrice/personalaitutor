import {boardRate} from "./posting.mjs";
import {unrelatedAmount} from "./entry.mjs";
// All providers receive occupational terms and an approximate market only.
// Links and text remain untrusted. Reuse the same URL and job title filters.
import {clean,locate,distance,data,matchesTitle,safeLink,digest} from "./jobs.mjs";

const norm=s=>String(s||"").toLowerCase().replace(/[^a-z0-9]/g,"");
const tidy=s=>clean(String(s||"").replace(/&amp;(?=(?:amp|nbsp|lt|gt|quot|#39|#160);)/gi,"&").replace(/&#160;/gi," ").replace(/&lt;/gi,"<").replace(/&gt;/gi,">").replace(/<[^>]*>/g," ").replace(/&nbsp;/g," ").replace(/&amp;/g,"&").replace(/&#39;/g,"'").replace(/&quot;/g,'"'),8500);
const geo=s=>{try{return locate(s)}catch{return null}};
function nearby(p,place,r){
  if(!place?.abbr)return false;
  if(!p.city)return !p.abbr||place.abbr===p.abbr;
  const miles=distance(p,place.lat,place.lng);
  return miles!==null&&miles<=r;
}
function canonical(url){
  const u=new URL(url);
  for(const k of [...u.searchParams.keys()])if(/^(utm_|gh_src|source$|ref$|tracking)/i.test(k))u.searchParams.delete(k);
  u.hash="";u.searchParams.sort();
  return u.href.replace(/\/$/,"");
}
export function mergeOpenings(rows){
  const urls=new Set(), keys=new Set(),unique=[];
  for(const j of rows.filter(Boolean)){
    if(!safeLink(j.url))continue;
    const city=geo(j.location);
    const key=[norm(j.company.replace(/(?:,?\s+(inc\.?|llc|corp\.?|ltd\.?))$/i,"")),norm(j.title),norm(city?.label||j.location)].join("|");
    const url=canonical(j.url);
    if(urls.has(url)||keys.has(key))continue;
    urls.add(url);keys.add(key);unique.push(j);
  }
  return unique;
}
function posting(p,r,queries,{company,title,desc,date,url,source,place,remoteId,pay=[],kind="On site",terms=""}){
  const age=Date.now()-Date.parse(date);
  const link=safeLink(url);
  if(!Number.isFinite(age)||age< -86400000||age>30*86400000||!nearby(p,place,r)||
    !link||!title||!company||!desc||(queries!==null&&!queries.some(q=>matchesTitle(q,title))))return null;
  const miles=distance(p,place.lat,place.lng);
  const text=tidy(terms+" "+desc);
  // Greenhouse often leaves the workplace type in an introductory sentence.
  // A product or infrastructure description containing "hybrid" isn't enough.
  if(kind==="On site"&&/\b(?:(?:this|the) (?:role|position|job) (?:is|will be) (?:a )?hybrid(?! (?:cloud|product|system|vehicle|solution))\b|hybrid (?:work (?:schedule|arrangement|model)|schedule|role|position)\b)/i.test(text.slice(0,1800)))kind="Hybrid"
  const summary=clean(text,245);
  const required=text.match(/(?:minimum qualifications|what you need|requirements|what you bring|qualifications)(?:\s|:)+(.{20,1200})/i)?.[1]||"";
  return {id:digest(canonical(link)).slice(0,32),remoteId:String(remoteId),url:link,title:clean(title,156),
    company:clean(company,120),location:place.label,exactMiles:miles,distance:miles===null?null:Math.round(miles),kind,
    date:new Date(date).toISOString().slice(0,10),pay,listed:!!pay.length,estimated:false,
    minYears:null,education:"",requirements:required,desc:text,summary,source,checked:Date.now()};
}
function wage(lo,hi,period){
  return Number.isFinite(lo)&&Number.isFinite(hi)&&hi>=lo&&
    ((period==="hour"&&lo>=5&&hi<800)||(period==="year"&&lo>=10000&&hi<=2000000))?[lo,hi,period]:[];
}
function observed(j){
  const raw=j.salary_string||"";
  if(j.salary_currency!=="USD"||j.salary_type!=="observed"||/monthly|weekly|biweekly|month|week|bonus|estimate|commission|up to|\bote\b/i.test(raw))return [];
  const sums=Array.from(raw.replaceAll(",","").matchAll(/(?:^|\$|\s|–|-)(\d+(?:\.\d+)?)(k)?/gi),v=>Number(v[1])*(v[2]?1000:1));
  const lo=sums[0],hi=sums[1]||lo;
  if(!lo||sums.length>2)return [];
  const amounts=Array.from((j.description||"").replaceAll(",","").matchAll(/\$\s*(\d+(?:\.\d+)?)(k)?/ig),m=>Number(m[1])*(m[2]?1000:1));
  if(!amounts.includes(lo)||unrelatedAmount(j.description,lo))return [];
  const period=/hour|\bhrs?\b/i.test(raw)?"hour":/annual|year|\byr\b/i.test(raw)||Number(j.min_annual_salary)===lo?"year":"";
  return wage(lo,hi,period);
}
export function pipeJob(j,p,r,queries){
  if(j.status!=="active"||j.closed_at||j.remote||j.country_code!=="US"||j.has_blurred_data||!j.description)return null;
  const city=j.normalized_city||j.cities?.[0];
  const place=geo([city,j.state_code].filter(Boolean).join(", "));
  if(!place?.city)return null;
  if(Number.isFinite(j.latitude)&&Number.isFinite(j.longitude))Object.assign(place,{lat:j.latitude,lng:j.longitude});
  return posting(p,r,queries,{source:"JobsPipe",title:j.job_title,company:j.company,url:j.final_url||j.url,
    desc:j.description,terms:(j.employment_statuses||[]).map(t=>String(t).replaceAll("_"," ")).join(" "),
    date:j.date_posted,place,remoteId:j.id,kind:j.hybrid?"Hybrid":"On site",pay:observed(j)});
}
export function pipeRequest(p,r,queries,limit=20){
  const filter={job_title_or:queries,job_country_code_or:["US"],status:"active",posted_at_max_age_days:30,limit};
  if(p.abbr)filter.region_or=["US-"+p.abbr];
  if(p.city){
    const towns=new Map(),states=new Set(filter.region_or);
    for(const [,city,state,,lat,lng] of data("zip")){
      if(!state||Math.abs(p.lat-lat)>r/65)continue;
      const d=distance(p,Number(lat),Number(lng));
      if(d!==null&&d<=r){towns.set(city,(towns.get(city)||0)+1);states.add("US-"+state);}
    }
    filter.region_or=[...states];
    filter.city_or=[...new Set([p.city,...[...towns].sort((a,b)=>b[1]-a[1]).map(([name])=>name)])].slice(0,15);
  }
  return filter;
}
export async function pipeSearch(token,p,r,queries,limit=20){
  const res=await fetch("https://treg.to/call/jobspipe.jobs.search",{method:"POST",
    headers:{"Content-Type":"application/json","X-Treg-Token":token},signal:AbortSignal.timeout(9000),
    body:JSON.stringify(pipeRequest(p,r,queries,limit))});
  if(!res.ok)throw Error("JobsPipe "+res.status);
  const out=await res.json();
  if(!Array.isArray(out.data))throw Error("Invalid JobsPipe response");
  return out.data.map(j=>pipeJob(j,p,r,queries)).filter(Boolean);
}

export function boardJob(spec,j,p,r,queries){
  const ash=spec.source==="Ashby",lever=spec.source==="Lever";
  const title=lever?j.text:j.title;
  if(!title||(queries!==null&&!queries.some(q=>matchesTitle(q,title))))return null;
  const url=ash?j.jobUrl:lever?j.hostedUrl:j.absolute_url;
  if(!safeLink(url))return null;
  const u=new URL(url);
  if(ash&&(!j.isListed||j.isRemote||u.hostname!=="jobs.ashbyhq.com"))return null;
  if(lever&&(j.country!=="US"||j.workplaceType==="remote"||u.hostname!=="jobs.lever.co"))return null;
  if(!lever&&!ash&&(!/^(?:job-boards|boards)\.greenhouse\.io$/.test(u.hostname)||Date.parse(j.application_deadline)<Date.now()))return null;
  if(u.pathname.split("/")[1].toLowerCase()!==spec.slug.toLowerCase())return null;
  const label=ash?j.location:lever?j.categories?.location:j.location?.name;
  if(!label||/\b(remote|anywhere)\b/i.test(label))return null;
  const place=label.split(/[;|]/).map(v=>geo(v.trim().replace(/^([A-Z]{2})-(.+)$/,"$2, $1").replace(/, (US|USA|United States)$/,""))).find(x=>x?.city&&nearby(p,x,r));
  if(!place)return null;
  const range=j.salaryRange;
  const pay=lever&&range?.currency==="USD"?wage(range.min,range.max,({"per-hour-wage":"hour","per-year-salary":"year"})[range.interval]):!lever&&!ash?boardRate(j)||[]:[];
  const desc=lever?[j.descriptionPlain,...(j.lists||[]).map(l=>l.text+" "+l.content),j.additionalPlain].filter(Boolean).join(" "):ash?j.descriptionPlain:j.content;
  const result=posting(p,r,queries,{company:spec.company,title,desc,date:ash?j.publishedAt:lever?new Date(j.createdAt):j.first_published,
    url,source:lever||ash?spec.source:"Greenhouse Direct",place,remoteId:j.id,pay,
    terms:lever?j.categories?.commitment||"":ash?j.employmentType||"":"",kind:/hybrid/i.test(j.workplaceType||label)?"Hybrid":"On site"});
  return result&&{...result,availability:{status:"open",at:Date.now(),method:"Active employer board"}};
}

// Focus first-party lookups on employers active in the searched market.
// The national feeds remain available in every state.
const boards=[
  ["Greenhouse","chime","Chime","CA NY IL"],
  ["Greenhouse","robinhood","Robinhood","CA NY DC CO WA"],
  ["Greenhouse","affirm","Affirm","CA NY"],
  ["Greenhouse","doordashusa","DoorDash","NY GA AZ CA FL"],
  ["Greenhouse","purestorage","Pure Storage","IL CO CA NY OH WA GA"],
  ["Greenhouse","rocketlab","Rocket Lab","CA CO DC"],
  ["Greenhouse","natera","Natera","TX CA OH FL DC CO"],
  ["Greenhouse","justworks","Justworks","NY NJ"],
  ["Greenhouse","fairlife","fairlife","AZ IL"],
  ["Greenhouse","oldsecondnationalbank","Old Second National Bank","IL IN WI"],
  ["Greenhouse","onemedical","One Medical","AZ CA NY NJ IL TX WA MA DC CO GA OR NC VA MD"],
  ["Greenhouse","cargomatic","Cargomatic","CA NJ GA NY IL TX"],
  ["Greenhouse","shipmonk","ShipMonk","PA NV TX CA FL KY"],
  ["Greenhouse","flexport","Flexport","IL TX OH PA CA NY NJ WA GA"],
  ["Greenhouse","oscar","Oscar Health","NY NJ AZ CA TX FL"],
  ["Greenhouse","pieinsurance","Pie Insurance","CO IL CA TX NY"],
  ["Greenhouse","sidecarhealth","Sidecar Health","OH GA CA FL"],

  ["Greenhouse","compeerfinancial","Compeer Financial","IL IA WI MN"],
  ["Greenhouse","inspiraeducation","Inspira Education","NY NJ"],
  ["Greenhouse","successacademycharterschool","Success Academy","NY NJ"],
  ["Greenhouse","figs15","FIGS","CA AZ"],
  ["Greenhouse","habitathealth","Habitat Health","CA"],
  ["Greenhouse","strategichr","strategic HR","OH KY IN"],
  ["Greenhouse","shipbobinc","ShipBob","IL NC PA TX"],
  ["Greenhouse","coreone","Core One","DC VA MD"],
  ["Lever","threattec","Threat Tec","VA TX DC"],
  ["Lever","bfsaulhotels","B. F. Saul Hospitality","DC MD VA"],
  ["Lever","CesiumAstro","CesiumAstro","TX CO CA"],
  ["Lever","wearedream","DREAM","NY"],
  ["Ashby","saronic","Saronic","TX"],
  ["Ashby","appfolio","AppFolio","CA TX"],
  ["Ashby","buspatrol","BusPatrol","VA NY PA NC"],
  ["Ashby","nest-health","Nest Health","AZ LA"],
  ["Greenhouse","centralreach","CentralReach","NJ FL"],
  ["Greenhouse","industrialElectricManufacturing".toLowerCase(),"Industrial Electric Mfg","FL CA OR"],
  ["Greenhouse","dlrgroup","DLR Group","AZ WA OR CO MN"]
].map(([source,slug,company,states])=>({source,slug,company,states:states.split(" ")}));
const cache=new Map();
async function fetchBoard(spec,fresh){
  const key=spec.slug,record=cache.get(key);
  if(!fresh&&record?.until>Date.now())return record.value;
  const url=spec.source==="Lever"?"https://api.lever.co/v0/postings/"+key+"?mode=json":
    spec.source==="Ashby"?"https://api.ashbyhq.com/posting-api/job-board/"+key:
    "https://boards-api.greenhouse.io/v1/boards/"+key+"/jobs?content=true";
  const pending=fetch(url,{signal:AbortSignal.timeout(5500)}).then(async r=>{
    if(!r.ok)throw Error("Employer board unavailable");
    const body=await r.json();
    const rows=body.jobs||body;
    if(!Array.isArray(rows))throw Error("No inventory");
    return rows.filter(j=>Date.parse(j.first_published||j.publishedAt||new Date(j.createdAt))>Date.now()-30*86400000)
      .map(({id,title,text,location,first_published,application_deadline,absolute_url,content,createdAt,hostedUrl,descriptionPlain,lists,country,workplaceType,salaryRange,categories,jobUrl,isListed,isRemote,publishedAt,employmentType})=>({
        id,title,text,location,first_published,application_deadline,absolute_url,content:content&&tidy(content),createdAt,hostedUrl,descriptionPlain:descriptionPlain&&tidy(descriptionPlain),lists,country,workplaceType,salaryRange,categories,jobUrl,isListed,isRemote,publishedAt,employmentType
      }));
  });
  cache.set(key,{value:pending,until:Date.now()+600000});
  try{return await pending}catch(err){if(cache.get(key)?.value===pending)cache.delete(key);throw err}
}
export async function extraFeeds({token,p,r,queries,fresh=false}){
  const active=boards.filter(b=>b.states.includes(p.abbr));
  const lookups=active.map(async b=>{
    const raw=await fetchBoard(b,fresh);
    return {source:b.source,jobs:raw.map(j=>boardJob(b,j,p,r,queries)).filter(Boolean)};
  });
  if(token)lookups.push(pipeSearch(token,p,r,queries).then(jobs=>({source:"JobsPipe",jobs})));
  const checks=await Promise.allSettled(lookups);
  const ok=checks.flatMap(o=>o.status==="fulfilled"?[o.value]:[]);
  if(!ok.length)throw Error("Supplemental search unavailable");
  return {jobs:mergeOpenings(ok.flatMap(x=>x.jobs)),sources:[...new Set(ok.map(o=>o.source))],partial:ok.length!==checks.length};
}
