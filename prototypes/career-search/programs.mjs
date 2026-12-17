import {clean,digest,distance,locate} from "./jobs.mjs"

const hosts=[
 /^https:\/\/jobs\.walgreens\.com\/en\/job\/[a-z0-9-]+\/pharmacy-technician-pharm-tech-apprenticeship\/1242\/\d+$/,
 /^https:\/\/careers\.safelite\.com\/auto-glass-installation-technician-trainee\/job\/[0-9A-F]{32}$/,
 /^https:\/\/jobs\.citi\.com\/job\/[a-z0-9-]+\/(?:personal-banker|universal-banker|teller|customer-service)[a-z0-9-]*\/\d+\/\d+$/
]
export function programUrl(url){return typeof url==="string"&&hosts.some(re=>re.test(url))}
export function readLD(body){
 for(const script of body.matchAll(/<script\b[^>]*?type\s*=\s*["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi)){
  try{
   const o=JSON.parse(script[1])
   const post=(Array.isArray(o)?o:o?.["@graph"]||[o]).find(x=>x?.["@type"]==="JobPosting")
   if(post)return post
  }catch{}
 }
}
export function programJob(url,html){
 if(!programUrl(url))return
 const j=readLD(html),tech=hosts[1].test(url),pharm=hosts[0].test(url)
 if(!j||j.url!==url||!j.identifier?.value||!j.title||!j.description)return
 const targets=Array.from(html.matchAll(/(?:href|data-apply-url)=["'](https:\/\/[^"'<> ]+)["']/gi),m=>m[1])
 const available=targets.some(u=>pharm?
   /^https:\/\/sjobs\.brassring\.com\/[^"']+[?&]jobid=\d+/i.test(u):
   (tech?j.directApply===true&&/^https:\/\/belron\.wd\d+\.myworkdayjobs\.com\//i.test(u):/^https:\/\/citi\.wd\d+\.myworkdayjobs\.com\//i.test(u))&&
   u.endsWith("_"+j.identifier.value+"/apply"))
 const age=Date.now()-Date.parse(j.datePosted)
 if(!available||!Number.isFinite(age)||age< -86400000||age>30*86400000||Date.parse(j.validThrough)<=Date.now())return
 const a=[j.jobLocation].flat()[0]?.address
 if(!a||(a.addressCountry!=="US"&&!(pharm&&a.addressCountry===""&&/^\d{5}/.test(a.postalCode)))||!a.addressLocality||!a.addressRegion)return
 let place
 try{place=locate(a.addressLocality+', '+a.addressRegion)}catch{return}
 if(!place?.city)return
 const desc=clean((j.employmentType||"")+" "+j.description.replace(/<[^>]+>/g," ").replace(/&nbsp;/g," ").replace(/&amp;/g,"&"),12000)
 const numbers=pharm?desc.match(/Salary Range:\s*\$([\d.]+)\s*[-–]\s*\$([\d.]+)\s*\/\s*Hourly/i):tech?desc.match(/(?:pay )?starting at \$([\d.]+)\s*(?:\/|per )hour/i):desc.replaceAll(",","").match(/Full Time Salary Range:\s*\$([\d.]+)\s*[-–]\s*\$([\d.]+)/i)
 const pay=numbers&&!/part[ _-]?time/i.test(j.title+" "+j.employmentType)?pharm?[+numbers[1],+numbers[2],"hour"]:tech?[+numbers[1],+numbers[1],"hour"]:[+numbers[1],+numbers[2],"year"]:[]
 const requirements=desc.match(/(?:Basic Qualifications|Qualifications:|What you.ll need|What you need|What you.ll bring|Education Qualifications)\s*(.{15,1500})/i)?.[1]||""
 return {id:digest(url).slice(0,32),remoteId:String(j.identifier.value),company:pharm?"Walgreens":tech?"Safelite":"Citi",title:clean(j.title,155),source:"Employer careers",
    location:place.label,url,kind:/part.time/i.test(j.employmentType)?"Part-time · On site":"On site",date:j.datePosted.slice(0,10),checked:Date.now(),requirements,summary:clean(requirements||desc,220),desc,
    availability:{status:"open",at:Date.now(),method:"Employer posting and application link"},listed:!!pay.length,pay,estimated:false}
}
export async function fetchProgram(url){
 if(!programUrl(url))return
 const res=await fetch(url,{redirect:"error",signal:AbortSignal.timeout(5300)})
 if([404,410].includes(res.status))return
 if(!res.ok)throw Error("Employer unavailable "+res.status)
 return programJob(url,await res.text())
}


import locations from "./data/locations.json" with {type:"json"}
const cache=new Map()
async function cached(key,fresh,fn){
 const prev=cache.get(key)
 if(!fresh&&prev?.expires>Date.now())return prev.value
 const value=fn()
 if(cache.size>128)cache.delete(cache.keys().next().value)
 cache.set(key,{value,expires:Date.now()+300000})
 try{return await value}catch(e){if(cache.get(key)?.value===value)cache.delete(key);throw e}
}
export function programTypes(title){
 const types=[]
 if(/educator|director|senior|manager|lead |registered nurse|physician|engineer|specialist nurse/i.test(title))return types
 if(/pharm|medical|patient|health|cashier|bank teller|customer service|retail|reception|claims|nurs|clinical/i.test(title))types.push("Walgreens")
 if(/technician trainee|construction|installer|fleet|repair|maintenance|apprentice|driver|automotive|mechanic/i.test(title))types.push("Safelite")
 if(/bank|customer|cashier|retail|member service|financial service|branch|teller/i.test(title))types.push("Citi")
 return types
}
const cityKey=s=>s.toLowerCase().replace(/[^a-z0-9]+/g,"-").replace(/^-|-$/g,'')
async function regionalLinks(company,p,r,fresh,places){
 if(company==="Safelite"){
  return locations.flatMap(([area,date,url])=>{
   try{
    const t=locate(area),d=distance(p,t.lat,t.lng)
    return d!==null&&d<=r&&programUrl(url)&&Date.now()-Date.parse(date)<=30*86400000?[{url,d}]:[]
   }catch{return []}
  })
 }
 const host=company==="Citi"?"jobs.citi.com":"jobs.walgreens.com"
 const urls=await cached(host,fresh,async()=>{
   const r=await fetch("https://"+host+(company==="Walgreens"?"/en/sitemap.xml":"/sitemap.xml"),{redirect:"error",signal:AbortSignal.timeout(4600)})
   if(!r.ok)throw Error("No employer inventory")
   return Array.from((await r.text()).matchAll(/<loc>([^<]{1,340})<\/loc>/g),m=>m[1]).filter(programUrl)
 })
 return urls.flatMap(url=>{
  const city=url.match(/\/job\/([a-z0-9-]+)\//)?.[1]
  if(!city||!places.has(city))return []
  return [{url,d:places.get(city)}]
 })
}
export async function programSearch(title,p,r,zip,fresh=false){
 const types=programTypes(title)
 if(!types.length||!p.city)return {jobs:[],sources:[]}
 const places=new Map()
 for(const [,city,, ,lat,lng] of zip){
   if(!city||Math.abs(p.lat-lat)>r/65)continue
   const d=distance(p,+lat,+lng),name=cityKey(city)
   if(d!==null&&d<=r&&(!places.has(name)||places.get(name)>d))places.set(name,d)
 }
 const checks=await Promise.allSettled(types.map(async type=>{
   const candidates=await regionalLinks(type,p,r,fresh,places)
   const selected=[],towns=new Set()
   for(const item of candidates.sort((a,b)=>a.d-b.d)){
    const k=item.url.split("/job/")[1].split('/')[0]
    if(towns.has(k))continue
    towns.add(k);selected.push(item)
    if(selected.length===3)break
   }
   const rows=await Promise.allSettled(selected.map(({url})=>cached(url,fresh,()=>fetchProgram(url))))
   return {partial:rows.some(o=>o.status==="rejected"),jobs:rows.flatMap(({value:j})=>{
    if(!j||j.company!==type)return []
    const point=locate(j.location),d=distance(p,point.lat,point.lng)
    return d!==null&&d<=r?[{...j,exactMiles:d,distance:Math.round(d),program:type!=="Citi",adjacent:true}]:[]
   })}
 }))
 return {jobs:checks.flatMap(c=>c.value?.jobs||[]),partial:checks.some(c=>c.status==="rejected"||c.value.partial),sources:types.filter((t,i)=>checks[i].status==="fulfilled")}
}
