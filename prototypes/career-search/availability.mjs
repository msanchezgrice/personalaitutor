// Fetch only the specific public requisition. Never send user text, cookies or
// tokens to an employer, follow redirects, or resolve arbitrary listing URLs.
import {readLD,programUrl} from "./programs.mjs"
import {clean} from "./jobs.mjs"
const norm=s=>String(s||"").toLowerCase().replace(/[^a-z0-9]/g,"")
const state=(status,method,at=Date.now())=>({status,method,at})
const uncertain=()=>state("unknown","Employer confirmation needed")
const removed=()=>state("closed","Applications unavailable")
const open=()=>state("open","Employer application available")
const cache=new Map()
const flatten=html=>clean(String(html||"").replace(/&lt;/gi,"<").replace(/&gt;/gi,">").replace(/<[^>]+>/g," ").replace(/&(nbsp|#xa0);/gi," ").replace(/&amp;/gi,"&"),8500)
const hostPatterns=[
 /^([a-z0-9-]+)\.wd\d+\.myworkdayjobs\.com$/,
 /^wd\d+\.myworkdaysite\.com$/,
 /^([a-z0-9-]+)\.icims\.com$/,
 /^(?:recruiting|recruiting2)\.ultipro\.com$/,
 /^(?:leagueapps|synergenx)\.applytojob\.com$/,
 /^jobs\.gusto\.com$/,
 /^jobs\.smartrecruiters\.com$/,
 /^jobs\.lever\.co$/,
 /^jobs\.ashbyhq\.com$/,
 /^(?:job-boards|boards)\.greenhouse\.io$/
]
export function probeTarget(input){
 try{
  const u=new URL(input)
  if(u.protocol!=="https:"||u.port||u.username||u.password||!hostPatterns.some(re=>re.test(u.hostname)))return null
  if(/greenhouse\.io$/.test(u.hostname)){
   const m=u.pathname.match(/^\/([a-zA-Z0-9_-]+)\/jobs\/(\d+)\/?$/)
   return m?"https://boards-api.greenhouse.io/v1/boards/"+m[1]+"/jobs/"+m[2]+"?questions=true&pay_transparency=true":null
  }
  if(!/^\/(?:[a-z0-9._~-]+\/){1,12}[a-z0-9._~-]+\/?$/i.test(u.pathname))return null
  if(/myworkday/.test(u.hostname)&&!u.pathname.includes("/job/"))return null
  if(u.hostname.endsWith(".icims.com")&&!/^\/jobs\/\d+\//.test(u.pathname))return null
  if(u.hostname.endsWith(".ultipro.com")&&!/^\/[\w-]+\/JobBoard\/[\w-]+\/OpportunityDetail$/i.test(u.pathname))return null
  const id=u.searchParams.get("opportunityId")
  u.hash="";u.search=""
  if(u.hostname.endsWith(".ultipro.com")){
   if(!/^[a-f0-9-]{36}$/i.test(id))return null
   u.searchParams.set("opportunityId",id)
  }
  return u.href
 }catch{return null}
}
export async function inspect(j,request=fetch){
 const url=probeTarget(j.url)
 if(!url)return uncertain()
 try{
  const res=await request(url,{redirect:"manual",signal:AbortSignal.timeout(3700)})
  if(res.status===410||res.status===404)return removed()
  if(!res.ok||Number(res.headers.get("content-length"))>1750000)return uncertain()
  const body=await res.text()
  if(body.length>2000000)return uncertain()
  const city=norm(j.location?.split(",")[0])
  if(!city||!j.title)return uncertain()
  if(url.startsWith("https://boards-api.greenhouse.io/")){
   const p=JSON.parse(body)
   if(Date.parse(p.application_deadline)<=Date.now())return removed()
   if(!p.questions?.length||probeTarget(p.absolute_url)!==url||norm(p.title)!==norm(j.title)||!norm(p.location?.name).includes(city))return uncertain()
   return {...open(),requirements:flatten(p.content)}
  }
  const raw=readLD(body)
  const visible=flatten(body.replace(/<(?:script|style)\b[^>]*>[\s\S]*?<\/(?:script|style)>/gi," "))
  if(/posting (?:is |has )?(?:closed|expired)|job (?:is )?no longer (?:open|available|posted)|no longer accepting applications|position has been filled|job not found|page you are looking for doesn.t exist/i.test(visible.slice(0,1400)))return removed()
  if(raw&&Date.parse(raw.validThrough)<=Date.now())return removed()
  // Workday renders the application control client-side. An exact recent
  // published posting is a lead. Do not promote it to an open application.
  if(raw&&/myworkday/.test(new URL(url).hostname)){
   const id=raw.identifier?.value
   const age=Date.now()-Date.parse(raw.datePosted)
   const addr=[raw.jobLocation].flat().map(x=>x?.address?.addressLocality).join(" ")
   const slug=new URL(url).pathname.split("/job/")[1]||""
   if(typeof id==="string"&&/^[a-z0-9_-]{4,48}$/i.test(id)&&
      (slug.endsWith("_"+id)||slug.replace(/-\d+$/,"").endsWith("_"+id))&&
      [norm(j.title),norm(j.title+" at "+j.location.split(",")[0])].includes(norm(raw.title))&&
      age>=-86400000&&age<=30*86400000&&norm(addr+" "+slug.split("/")[0]).includes(city)&&raw.description?.length>=550)
     return {...state("posted","Published employer listing"),requirements:flatten(raw.description)}
  }
  const controls=body.replace(/<(?:script|style)\b[^>]*>[\s\S]*?<\/(?:script|style)>/gi," ").replace(/<(?:a|button|input)\b[^>]*(?:\bdisabled\b|aria-disabled=["']true["'])[^>]*>/gi," ")
  const apply=/<(?:a|button|input)\b[^>]{0,900}(?:>\s*(?:<[^>]+>\s*){0,3}(?:apply\b|submit application|start application)|value=["'](?:apply|submit application))/i.test(controls)
  if(!apply||visible.length<550||!norm(visible).includes(city)||!norm(visible).includes(norm(j.title)))return uncertain()
  if(raw?.title&&norm(raw.title)!==norm(j.title))return uncertain()
  return {...open(),requirements:raw?.description?flatten(raw.description):visible}
 }catch{return uncertain()}
}
export async function checkEmployer(j,fresh=false){
 if(j.availability?.status==="open"&&(j.board||programUrl(j.url)||["Greenhouse","Greenhouse Direct","Ashby","Lever"].includes(j.source)))return j.availability
 const k=JSON.stringify([j.url,j.location,j.title])
 const prev=cache.get(k)
 if(!fresh&&prev?.until>Date.now())return prev.result
 const result=inspect(j)
 if(cache.size>=130)cache.delete(cache.keys().next().value)
 cache.set(k,{until:Date.now()+120000,result})
 return result
}
export async function attachChecks(rows,fresh=false){
 const hosts=new Set()
 const possible=rows.filter(j=>!j.availability&&probeTarget(j.url))
 const active=possible.filter(j=>{
   const h=new URL(j.url).hostname
   if(hosts.has(h))return false
   hosts.add(h);return true
 }).slice(0,8)
 await Promise.all(active.map(async j=>{
  const {requirements,...availability}=await checkEmployer(j,fresh)
  j.availability=availability
  if(requirements)j.employerText=requirements
 }))
 for(const j of rows)if(!j.availability)j.availability=uncertain()
}
