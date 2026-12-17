// USAJOBS exposes current and historical announcements through a bulk API.
// This index routes requests. Only a current public application on the
// matching announcement page can become an opening.
import {clean,digest,distance,locate} from "./jobs.mjs"
import {readLD} from "./programs.mjs"
import {jobFamily} from "./directory.mjs"

const day=86400000
const headers={"User-Agent":"MyAISkillTutor/1.0 (+https://www.myaiskilltutor.com/)"}
const api="https://data.usajobs.gov"
const page=id=>"https://www.usajobs.gov/job/"+id
const dateOf=ms=>new Date(ms).toISOString().slice(0,10)
const iso=s=>typeof s==="string"&&/^\d{4}-\d\d-\d\d$/.test(s)&&Number.isFinite(Date.parse(s))&&dateOf(Date.parse(s))===s
const idOK=id=>/^\d{8,11}$/.test(id)
const limited=/\b(?:military|title (?:10|32)|national guard|reservist|reserve component|internal (?:only|to)|agency employees only|student trainee|pathways internship|recent graduates? program|recruitment incentive only)\b/i
const active=(row,now)=>iso(row.date)&&iso(row.end)&&row.date<=dateOf(now)&&row.end>=dateOf(now)&&now-Date.parse(row.date)<30*day
const normalize=t=>clean(t,175).toLowerCase().replace(/[^a-z0-9]/g,"")
function place(city,state) {
 if(!city||!state)return
 try{
   const p=locate(city.trim()+", "+state.trim())
   if(p.city&&p.abbr&&normalize(p.city)===normalize(city))return p
 }catch{}
}
export function federalIndex(data,now=Date.now()){
 const rows=new Map()
 for(const item of data){
  const id=String(item.usajobsControlNumber)
  if(!idOK(id)||item.positionOpeningStatus!=="Accepting applications"||item.disableAppyOnline!=="N"||
    !item.hiringpaths?.some(x=>x.hiringPath==="The public")||
    limited.test(item.positionTitle)||/national guard|army reserve command/i.test(item.hiringAgencyName)||
    !["Not Required","Other"].includes(item.securityClearance))continue
  const title=clean(item.positionTitle,156),company=clean(item.hiringAgencyName,120)
  const date=item.positionOpenDate,end=item.positionCloseDate
  if(!title||!company||!active({date,end},now))continue
  const cities=new Set()
  for(const a of item.positionlocations||[]){
   if(a.positionLocationCountry!=="United States")continue
   const p=place(a.positionLocationCity,a.positionLocationState)
   if(p)cities.add(p.label)
  }
  if(!cities.size)continue
  const range=item.salaryType==="Per Hour"?"hour":item.salaryType==="Per Year"?"year":""
  const low=item.minimumSalary,high=item.maximumSalary
  const pay=range&&Number.isFinite(low)&&Number.isFinite(high)&&low<=high&&
    (range==="hour"?low>=7&&high<=500:low>=10000&&high<=1200000)?[low,high,range]:[]
  rows.set(id,{id,title,company,date,end,cities:[...cities],pay,hours:clean(item.workSchedule,36),term:clean(item.appointmentType,48)})
 }
 return {provider:"usajobs",slug:"public",asOf:dateOf(now),jobs:[...rows.values()]}
}
function nextPage(path){
 const u=new URL(path,api)
 if(u.origin!==api||u.username||u.password||u.hash||u.pathname.toLowerCase()!=="/api/historicjoa"||
    !u.searchParams.get("continuationtoken")||[...u.searchParams.keys()].some(k=>!/^(?:continuationtoken|(?:end|start)position(?:open|close)date)$/i.test(k)))
   throw Error("Invalid continuation")
 return u
}
// An update reads a few days at a time, preserving other recent references.
// No single failed request is allowed to replace the previous snapshot.
export async function collectFederal({now=Date.now(),request=fetch,previous}={}){
 const cutoff=iso(previous?.asOf)?Math.max(now-29*day,Math.min(Date.parse(previous.asOf)-day,now-day)):now-29*day
 const label=ms=>dateOf(ms).replace(/(\d{4})-(\d\d)-(\d\d)/,"$2-$3-$1")
 let url=new URL("/api/historicjoa",api)
 url.search=new URLSearchParams({StartPositionOpenDate:label(cutoff),EndPositionOpenDate:label(now),StartPositionCloseDate:label(now)})
 const stop=AbortSignal.timeout(80000),seen=new Set(),loaded=[]
 let total
 for(let n=0;n<32;n++){
  if(seen.has(url.href))throw Error("Repeated page")
  seen.add(url.href)
  const r=await request(url,{redirect:"error",headers:{...headers,Accept:"application/json"},signal:stop})
  if(!r.ok||Number(r.headers.get("content-length"))>6000000)throw Error("Public job index unavailable")
  const chunk=await r.json()
  if(!Array.isArray(chunk.data)||chunk.data.length>500)throw Error("Invalid announcement list")
  if(!n)total=chunk.paging?.metadata?.totalCount??chunk.data.length
  loaded.push(...chunk.data)
  if(!chunk.paging?.next){
    if(!Number.isInteger(total)||loaded.length!==total||loaded.length!==new Set(loaded.map(j=>j.usajobsControlNumber)).size)
      throw Error("Incomplete public job index")
    const fresh=federalIndex(loaded,now)
    const prior=previous?.jobs?.filter(row=>row.date<dateOf(cutoff)&&active(row,now))||[]
    fresh.jobs=[...new Map([...prior,...fresh.jobs].map(row=>[row.id,row])).values()]
    return fresh
  }
  if(!chunk.data.length)throw Error("Empty page")
  url=nextPage(chunk.paging.next)
  if(request===fetch)await new Promise(resolve=>setTimeout(resolve,550))
 }
 throw Error("Too many announcement pages")
}

const plain=value=>clean(String(value||"").replace(/<[^>]*>/g," ").replace(/&amp;/gi,"&").replace(/&(?:nbsp|#160);/gi," ").replace(/&(?:#39|#x27);/gi,"'").replace(/\S+@\S+|https?:\/\/\S+|\b\d{3}[-. ]\d{3}[-. ]\d{4}\b/g,""),6200)
function officialPay(row,ld,html){
 const {pay}=row
 if(!pay.length||ld.baseSalary?.currency!=="USD")return []
 const {value,unitText}=ld.baseSalary.value||{}
 if(value!==pay[0]||unitText!==pay[2].toUpperCase())return []
 const text=plain(html.replace(/<(script|style)\b[^>]*>[\s\S]*?<\/\1>/ig," "))
 const rate=text.match(/\bSalary\s*\$\s*([\d,.]+)\s*(?:to|[-–])\s*\$([\d,.]+)\s+per\s+(year|hour)\b/i)
 if(!rate||rate[3].toLowerCase()!==pay[2]||[1,2].some(n=>Number(rate[n].replaceAll(",",""))!==pay[n-1]))return []
 // Multiple duty stations can have different locality rates.
 if(/[Ss]alary (?:is |will be )?(?:based on|dependent on|adjusted for|determined by) (?:the )?(?:duty|geographic|location|locality)/i.test(text))return []
 return pay
}
export function federalPosting(row,html,p,r,now=Date.now()){
 if(!idOK(row?.id)||!active(row,now)||!p?.city||typeof html!=="string")return
 const ld=readLD(html.replace(/application\/ld&#x2b;json/gi,"application/ld+json"))
 const posted=String(ld?.datePosted||"").replace(/^(\d\d)\/(\d\d)\/(\d{4})$/,"$3-$1-$2")
 if(!ld||normalize(ld.title)!==normalize(row.title)||ld.validThrough!==row.end||posted!==row.date)return
 const activePage=html.replace(/<(script|style)\b[^>]*>[\s\S]*?<\/\1>/ig," ")
 const apply=activePage.match(/<a\b[^>]*\bid="joa-apply-button"[^>]*>/i)?.[0]||""
 if(!apply.includes('data-document-id="'+row.id+'"')||!apply.includes('href="https://www.usajobs.gov/Applicant/Application/ApplyStart/'+row.id+'"')||
   !/>\s*Accepting applications\s*</i.test(activePage)||!/<h3[^>]*>\s*The public\s*<\/h3>/i.test(activePage)||
   normalize(plain(activePage.match(/<h1\b[^>]*>([\s\S]*?)<\/h1>/i)?.[1]))!==normalize(row.title))return
 const visible=new Set([...activePage.matchAll(/data-location-text="([^"]+)"/ig)].map(m=>
   normalize(m[1].match(/^([^,]+,\s*[a-z]{2})(?:\s|$)/i)?.[1]||"")))
 const confirmed=[]
 for(const {address:a} of [ld.jobLocation].flat().filter(Boolean)){
   if(!a||a.addressCountry&&!/^(us|usa|united states)$/i.test(a.addressCountry))continue
   const point=place(a.addressLocality,a.addressRegion)
   if(!point||!row.cities.includes(point.label)||!visible.has(normalize(point.label)))continue
   const miles=distance(p,point.lat,point.lng)
   if(miles!=null&&miles<=r)confirmed.push({point,miles})
 }
 if(!confirmed.length)return
 const {point,miles}=confirmed.sort((a,b)=>a.miles-b.miles)[0]
 const req=plain(ld.qualifications),duty=plain(ld.responsibilities),summary=plain(ld.description)
 if(req.length<25||(!duty&&!summary))return
 const desc=clean([row.hours,row.term,duty||summary,req,plain(ld.educationRequirements)].join(". "),11500)
 const note=plain(activePage.match(/<h3[^>]*>Clarification from the agency<\/h3>([\s\S]{0,1150}?)<\/div>/i)?.[1])
 if(/(?:this (?:job|position) is only open to|open only to current|must be a (?:current )?member of (?:the |a )?(?:national guard|military|reserve)|requires? (?:current |active )?military membership)/i.test(desc+" "+note))return
 if(/open to current\b/i.test(note)&&!/\b(?:and the public|all (?:other )?(?:qualified )?u\.?s\.? citizens?)\b/i.test(note))return
 const pay=officialPay(row,ld,html)
 const url=page(row.id)
 return {id:digest(url).slice(0,32),remoteId:row.id,source:"USAJOBS",federal:true,url,title:row.title,company:row.company,
  location:point.label,exactMiles:miles,distance:Math.round(miles),kind:[row.hours,row.term].filter(Boolean).join(" · "),
  date:row.date,ends:row.end,listed:!!pay.length,estimated:false,pay,
  requirements:req.slice(0,2400),desc,employerText:desc,summary:clean(duty||summary,245),
  checked:now,availability:{status:"open",at:now,method:"USAJOBS announcement and application"}}
}
const groups=[
 [/medical support|patient service|health technician|medical records/i,["Patient care","Scheduling","Recordkeeping"]],
 [/food service|cook|kitchen/i,["Food service"]],
 [/program support assistant|office automation|secretary|clerk|administrative (?:support|specialist)/i,["Office support","Scheduling","Recordkeeping"]],
 [/supply (?:technician|clerk)|materials handler/i,["Inventory","Orders & shipping"]],
 [/contact representative|claims assistant/i,["Customer service","Phone support","Claims"]],
 [/visual information|graphic design/i,["Design"]],
 [/\bit (?:specialist|support)|information technology|computer assistant/i,["Systems & networks","Troubleshooting"]],
 [/human resources|human resource /i,["HR operations","Recruiting","Employee benefits"]]
]
const restricted=[
 [/\b(?:law clerk|attorney|psychologist|radiologic|clinical laboratory|pharmacy supervisor|vocational nurse|licensed practical nurse|dental assistant|health science specialist|dietetic)\b/i,[]],
 [/\b(?:nurse|registered nurse|nursing)\b/i,["Clinical education"]],
 [/\b(?:sales clerk|sales associate)\b/i,["Cash handling","Retail sales"]],
 [/\bfinancial clerk\b/i,["Accounting","Payroll"]],
 [/\b(?:it specialist|information technology|computer assistant)\b/i,["Systems & networks","Troubleshooting","Security analysis","Cloud operations"]],
 [/\b(?:medical support|health technician)\b/i,["Patient care","Office support","Scheduling"]],
 [/\b(?:supply (?:clerk|technician)|materials handler)\b/i,["Inventory","Orders & shipping"]]
]
const familyCache=new WeakMap()
function functionsFor(row){
 if(!familyCache.has(row)){
  const title=row.title.split(/[\s(/-]+(?:recruitment|relocation|retention) (?:incentive|bonus)/i)[0]
  const policy=restricted.find(([re])=>re.test(title))
  familyCache.set(row,new Set(policy?policy[1]:[...groups.flatMap(([re,skills])=>re.test(title)?skills:[]),...jobFamily(title)]))
 }
 return familyCache.get(row)
}
export function selectFederal(index,{p,r,labels,now=Date.now()}){
 if(!p?.city||!index?.jobs||!labels?.length)return []
 const candidates=[],today=dateOf(now),oldest=dateOf(now-30*day)
 for(const row of index.jobs){
   if(!idOK(row.id)||row.date>today||row.date<=oldest||row.end<today)continue
   const family=functionsFor(row)
   const hits=labels.filter(s=>family.has(s))
   if(!hits.length||/\b(?:physician|dentist|advanced practice|clinical psychologist|director|surgeon|attorney|police|counsel|veterinarian|officer|executive|supervisory)\b/i.test(row.title))continue
   let dist=Infinity
   for(const label of row.cities){
     try{
       const point=locate(label),m=distance(p,point.lat,point.lng)
       if(m!==null&&m<=r)dist=Math.min(dist,m)
     }catch{}
   }
   if(!Number.isFinite(dist))continue
   candidates.push({row,score:hits.length*10-dist*0.5+(row.hours==="Full-time"?10:0)+(Date.parse(row.date)-now)/day/2})
 }
 return candidates.sort((a,b)=>b.score-a.score).slice(0,3).map(x=>x.row)
}
export async function readFederal(row,p,r,now=Date.now(),request=fetch){
 if(!idOK(row.id)||!active(row,now))return
 const response=await request(page(row.id),{headers,redirect:"error",signal:AbortSignal.timeout(5600)})
 if([404,410].includes(response.status))return
 if(!response.ok||Number(response.headers.get("content-length"))>1500000)throw Error("Announcement unavailable")
 const html=await response.text()
 if(!/<h1\b/i.test(html))throw Error("Could not check announcement")
 return federalPosting(row,html,p,r,now)
}
export async function federalSearch(index,options){
 const {p,r,now=Date.now(),request}=options
 const refs=selectFederal(index,options)
 const parts=await Promise.allSettled(refs.map(x=>readFederal(x,p,r,now,request)))
 return {jobs:parts.flatMap(x=>x.value?[x.value]:[]),sources:refs.length?["USAJOBS"]:[],
   partial:parts.some(x=>x.status==="rejected")||!iso(index?.asOf)||now-Date.parse(index.asOf)>3*day}
}
