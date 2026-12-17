import {clean,locate,distance,digest,data} from "./jobs.mjs"
import {readLD} from "./programs.mjs"
import {inRoute,routeId} from "./paths.mjs"

// Only company-controlled indexes are read. No profile, prior answers, search
// terms or pay leave this server. A sitemap entry alone is never an opening.
const regional={
 kitchen:/-(?:line-cook|prep-cook|cook|chef|food-service-worker|kitchen-helper|catering-attendant|grill-cook)-/,
 uniform:/-(?:customer-service|warehouse-associate|office-support|administrative-support|service-sales-representative|management-trainee|inventory-control)-/,
 freight:/-(?:customer-service|freight-operations-clerk|operations-assistant|dispatch|logistics|inventory|warehouse-associate)-/,
 build:/-(?:construction-laborer|laborer|production-laborer|construction-helper|construction-worker|construction-trainee|apprentice|yard-worker|maintenance-helper)-/,
 shop:/-(?:beauty-advisor|sales-and-service|operations-associate|sales-associate)-/,
 access:/-(?:patient-access|patient-services?|patient-(?:care-)?(?:representative|coordinator|tech|support)|associate-patient|clinical-administrative|clinical-support|customer-service|central-scheduling|medical-(?:assistant|receptionist|office)|registration-representative|admitting-representative|claims-(?:representative|associate|clerk)|scheduling-coordinator|front-office|referral-coordinator)/,
 store:/-(?:full-time-store-associate|store-associate|full-time-assistant-store-manager|store-manager-trainee|full-time-warehouse-associate)/,
 clinic:/-(?:administrative-assistant|patient-access|patient-service|patient-care|scheduler|medical-assistant|clinical-nurse-educator|clinical-educator|phlebotomist)/,
 supply:/-(?:warehouse|customer-service|inventory|distribution-center|branch-sales|branch-operations|operations-coordinator|administrative-assistant|service-representative)/
}
const sourceId=id=>id==="service"||Object.hasOwn(regional,id)||routeId(id)
const sources=[
 ["kitchen","Compass Group","jobs.compassgroupcareers.com","job_sitemap.xml"],
 ["uniform","Cintas","careers.cintas.com","job_sitemap.xml"],
 ["freight","XPO","jobs.xpo.com","job_sitemap.xml"],
 ["build","CRH","jobs.crh.com","job_sitemap.xml"],
 ["shop","Sephora","jobs.sephora.com","job_sitemap.xml"],
 ["access","Tenet Healthcare","jobs.tenethealth.com"],
 ["access","UnitedHealth Group","careers.unitedhealthgroup.com"],
 ["store","ALDI","careers.aldi.us"],
 ["clinic","Northwestern Medicine","jobs.nm.org"],
 ["supply","Grainger","jobs.grainger.com"],
 ["supply","State of Florida","jobs.myflorida.com"],
 ["service","Spectrum","jobs.spectrum.com"],
 ["service","Charles Schwab","www.schwabjobs.com"],
 ["service","Comcast","jobs.comcast.com"],
 ["bank","Citizens","jobs.citizensbank.com"],
 ["bank","Bank of America","careers.bankofamerica.com","sitemap_main.xml"],
 ["bank","Everwise Credit Union","ecu.wd12.myworkdayjobs.com","Everwise_Careers/siteMap.xml"],
 ["bank","KeyBank","keybank.wd5.myworkdayjobs.com","External_Career_Site/siteMap.xml"],
 ["bank","Fifth Third","fifththird.wd5.myworkdayjobs.com","53careers/siteMap.xml"],
 ["bank","U.S. Bank","usbank.wd1.myworkdayjobs.com","US_Bank_Careers/siteMap.xml"],
 ["claims","Farmers Insurance","jobs.farmersinsurance.com"],
 ["claims","Erie Insurance","jobs.erieinsurance.com"],
 ["claims","Aflac","careers.aflac.com"],
 ["claims","Zurich","www.careers.zurich.com"],
 ["claims","Sedgwick","sedgwick.wd1.myworkdayjobs.com","Sedgwick/siteMap.xml"],
 ["logistics","GXO Logistics","jobs.gxo.com"],
 ["logistics","DSV","jobs.dsv.com"],
 ["logistics","CEVA Logistics","jobs.cmacgm-group.com"],
 ["health","Quest Diagnostics","careers.questdiagnostics.com"],
 ["health","BioLife Plasma Services","jobs.biolifeplasma.com"],
 ["health","DaVita","davita.wd1.myworkdayjobs.com","DKC_External/siteMap.xml"]
].map(([id,name,host,path="sitemap.xml"])=>({id,name,host,url:"https://"+host+"/"+path}))
const registry=new Map(sources.map(x=>[x.host,x]))
const sap=/^(?:careers\.cintas|jobs\.(?:crh|compassgroupcareers|xpo|sephora|grainger|myflorida|gxo|dsv|cmacgm-group|farmersinsurance|erieinsurance)|careers\.aflac|www\.careers\.zurich)\.com$/
function resolveSource(url,id){
 try{
  const u=new URL(url),s=registry.get(u.hostname)
  if(!s||s.id!==id||u.origin!=="https://"+s.host||u.search||u.hash||u.username||u.password||url.length>550||url!==u.href)return
  const path=u.pathname
  if(s.host==="jobs.sephora.com")return /^\/USA\/job\/[\w%&+.,()-]+\/\d{6,14}\/?$/.test(path)?s:undefined
  if(s.host==="jobs.compassgroupcareers.com")return /^\/United_States\/job\/[\w%&+.,()-]+\/\d{6,14}\/?$/.test(path)?s:undefined
  if(sap.test(s.host))return /^\/(?:CEVALogistics\/)?job\/[\w%&+.,()-]+\/\d{6,14}\/?$/.test(path)?s:undefined
  if(s.host.endsWith(".myworkdayjobs.com"))return path.startsWith("/"+s.url.split("/")[3]+"/job/")&&/^\/[\w-]+\/job\/[\w.,%-]+\/[\w.,%()-]{3,}$/.test(path)?s:undefined
  if(s.host==="careers.bankofamerica.com")return /^\/en-us\/job-detail\/\d{6,12}\/[\w-]+\/?$/.test(path)?s:undefined
  return /^\/job\/[\w-]+\/[\w-]+\/\d+\/\d+\/?$/.test(path)?s:undefined
 }catch{return}
}
const plain=s=>clean(String(s||"").replace(/&lt;/gi,"<").replace(/&gt;/gi,">").replace(/<[^>]*>/g," ").replace(/&nbsp;|&#160;/g," ").replace(/&amp;/g,"&").replace(/&(?:bull|#8226|#x2022);/gi," ").replace(/&#(?:39|x27);/gi,"'").replace(/&(?:ndash|mdash);/g,"–"),15000)
const slug=t=>String(t||"").normalize("NFKD").toLowerCase().replace(/[^a-z0-9]+/g,"-").replace(/^-|-$/g,"")
function addressCandidates(p,r){
 const names=new Map()
 if(!p.city)return names
 for(const [,city,, ,lat,lng] of data("zip")){
  if(!city||Math.abs(p.lat-lat)>r/65)continue
  const d=distance(p,+lat,+lng),n=slug(city)
  if(d!==null&&d<=r&&d<(names.get(n)??Infinity))names.set(n,d)
 }
 names.set(slug(p.city),0)
 return names
}
export function nearbyEmployerLinks(links,p,r,id,towns=addressCandidates(p,r)){
 if(!sourceId(id)||!p.city)return []
 const matches=[]
 for(const url of new Set(links)){
  if(!resolveSource(url,id))continue
  let path
  try{path="-"+slug(decodeURIComponent(new URL(url).pathname))+"-"}catch{continue}
  if(["shop","uniform","build","freight","kitchen"].includes(id)&&/-(?:licensed|senior|manager|supervisor|director|lead|foreman|intern|cdl|seasonal)-/.test(path))continue
  if(id==="access"&&/-(?:lpn|lvn|rn|nurse|lead|supervisor|director|manager|physician|senior|sr)-/.test(path))continue
  if(!inRoute(id,path)||regional[id]&&!regional[id].test(path))continue
  if(id==="service"&&!/-(?:sales-rep|retail-sales|customer-service|client-service|call-center|financial-services-rep|technical-support|customer-support|customer-care|service-rep|customer-experience|field-tech)/.test(path))continue
  const town=url.match(/\.com\/job\/([\w-]+)\/[\w-]+\/\d+\/\d+/)?.[1]
  if(town&&!towns.has(slug(town)))continue
  let miles=Infinity
  for(const [n,d] of towns)if(d<miles&&path.includes("-"+n+"-"))miles=d
  if(miles<Infinity)matches.push({url,miles})
 }
 return matches.sort((a,b)=>a.miles-b.miles).map(x=>x.url)
}
function sapPosting(html,url){
 const attr=k=>html.match(new RegExp('itemprop="'+k+'"\\s+content="([^"]+)"','i'))?.[1]
 const field=k=>html.match(new RegExp('itemprop="'+k+'"[^>]*>([\\s\\S]*?)(?=</span>\\s*(?:</div>|</section>|$))','i'))?.[1]
 return {title:plain(html.match(/itemprop="title"[^>]*>([^<]+)/i)?.[1]),identifier:{value:new URL(url).pathname.split("/").filter(Boolean).at(-1)},
  jobLocation:{address:{addressLocality:attr("addressLocality"),addressRegion:attr("addressRegion"),addressCountry:attr("addressCountry")}},
  datePosted:attr("datePosted"),validThrough:attr("validThrough"),description:field("description")||html.match(/itemprop="description"[^>]*>([\s\S]*?)<\/span>/i)?.[1]}
}
function payFor(text,j){
 if(/(?:after|following|upon) (?:complet(?:ing|ion of) )?(?:the )?(?:training|licensing|certification)/i.test(text))return []
 const base=j.baseSalary,v=base?.value
 const money=(low,high,period)=>{
  const min=Number(low),max=Number(high||min)
  if(!(min>= (period==="hour"?7:14000)&&max>=min&&max<=(period==="hour"?500:950000)))return []
  return [min,max,period]
 }
 const stated=text.match(/starting salary\s*:?\s*\$([\d.]+)/i),bands=text.match(/(?:pay|salary) range for this position is \$([\d.]+)/i)
 if(stated&&bands&&+stated[1]!==+bands[1])return []
 if(base?.currency==="USD"&&/^(HOUR|YEAR)$/i.test(v?.unitText)&&v.minValue)return money(v.minValue,v.maxValue,v.unitText.toLowerCase())
 const source=text.replaceAll(",","")
 const annual=source.match(/annual (?:base )?salary range\s*:?\s*\$(\d+)\s*[-–]\s*\$?(\d+)/i)
 if(annual)return money(annual[1],annual[2],"year")
 const rate=source.match(/(?:base pay|compensation|starting (?:hourly )?(?:pay|rate|salary|wage)|pay range|salary range|hourly (?:wage|rate|pay))\s*(?:is|of|:)?\s*(?:minimum of\s*)?\$([\d.]+)\+?(?:\s*(?:to|[-–—])\s*\$?([\d.]+))?\s*(?:per\s*|an?\s+|\/\s*)?(hourly|hour|hr|annually|year|yr)\b/i)
 if(rate)return money(rate[1],rate[2],/^h/i.test(rate[3])?"hour":"year")
 const hourly=source.match(/starting hourly (?:rate|wage|pay)\s*:?\s*\$(\d+(?:\.\d{1,2})?)\b/i)
 if(hourly)return money(hourly[1],null,"hour")
 return []
}
export function readEmployer(url,html,p,r,id){
 const src=resolveSource(url,id)
 if(!src||!p.city||html.length>2300000)return
 const isSap=sap.test(src.host),ld=isSap?sapPosting(html,url):readLD(html)
 const released=Date.parse(ld?.datePosted),deadline=Date.parse(ld?.validThrough)
 if(!ld?.title||!ld.description||!Number.isFinite(released)||released>Date.now()+86400000||Date.now()-released>30*86400000||deadline<=Date.now()||!inRoute(id,ld.title))return
 if(ld.url&&ld.url!==url)return
 const rid=String(ld.identifier?.value||"")
 if(!/^[\w-]{3,42}$/.test(rid))return
 const workday=src.host.endsWith(".myworkdayjobs.com"),boa=src.host==="careers.bankofamerica.com"
 if(workday&&!new RegExp("_"+rid+"(?:-\\d+)?$","i").test(url)||boa&&!url.includes("/job-detail/"+rid+"/"))return
 const fields=[ld.jobLocation].flat().map(x=>x?.address).filter(Boolean)
 const places=[]
 for(const a of fields){
   if(!/^(US|USA|United States(?: of America)?)$/i.test(a.addressCountry)){
      // Some Tenet locations omit country but include a full postal address.
      if(src.host!=="jobs.tenethealth.com"||a.addressCountry||!/^\d{5}$/.test(a.postalCode))continue
      try{
       const point=locate(a.postalCode)
       if(slug(point.city)!==slug(a.addressLocality)||![point.abbr,point.state].includes(a.addressRegion))continue
      }catch{continue}
   }
   let point
   try{
    if(workday&&!a.addressRegion){
      const town=url.split("/job/")[1].split("/")[0]
      const zip=town.match(/(?:^|-)(\d{5})(?:-|$)/)?.[1]
      point=locate(zip||town.replace(/-([A-Z]{2})$/,", $1").replaceAll("-"," "))
    }else point=locate(a.addressLocality+", "+a.addressRegion)
   }catch{continue}
   const d=distance(p,point.lat,point.lng)
   if(point.city&&d!==null&&d<=r)places.push({point,d})
 }
 if(!places.length)return
 const {point,d}=places.sort((a,b)=>a.d-b.d)[0]
 const text=plain(ld.description)
 if(text.length<85||/internal (?:candidates|applicants) only|open only to current/i.test(text)||
 /this (?:position|job|posting) (?:is no longer|has (?:been filled|closed|expired))|no longer accepting applications/i.test(plain(html.replace(/<(?:style|script)\b[^>]*>[\s\S]*?<\/(?:script|style)>/gi," "))))return
 const links=Array.from(html.matchAll(/(?:href|data-apply-url)=["']([^"' ]{5,560})["']/gi),m=>m[1])
 const open=links.some(u=>id==="access"?(
   src.host==="jobs.tenethealth.com"?
     new RegExp("^https://eodr\\.fa\\.us2\\.oraclecloud\\.com/hcmUI/CandidateExperience/en/sites/CX_\\d+/job/"+rid+"/apply(?:/email)?$").test(u):
     new RegExp("^https://uhg\\.taleo\\.net/careersection/\\d+/jobapply\\.ftl\\?job="+rid+"$").test(u)
  ):id==="store"?
   /^https:\/\/recruiting2\.ultipro\.com\/ALD1001ALDII\/JobBoard\/[a-f0-9-]{36}\/OpportunityDetail\?opportunityId=[a-f0-9-]{36}(?:&|$)/i.test(u):
   id==="clinic"?/^https:\/\/jobs\.smartrecruiters\.com\/NorthwesternMedicine\/\d{8,20}-/i.test(u)&&slug(u.split("?")[0]).endsWith("-"+slug(ld.title)):
   id==="service"?(
  src.name==="Comcast"?u.startsWith("https://comcast.wd115.myworkdayjobs.com/Comcast_Careers/job/")&&new RegExp("_"+rid+"(?:-\\d+)?/apply$").test(u):
  u.startsWith("https://"+(src.name==="Spectrum"?"careers-charter":"career-schwab")+".icims.com/jobs/"+rid.split("-").at(-1)+"/")&&u.endsWith("/login")
 ):isSap?u.startsWith("/talentcommunity/apply/"+rid+"/"):
  boa?u.startsWith("https://ghr.wd1.myworkdayjobs.com/Lateral-US/job/")&&u.endsWith("_"+rid):
  /^https:\/\/(?:hcgn\.fa\.us2|hdox\.fa\.us6)\.oraclecloud\.com\/hcmUI\/CandidateExperience\//.test(u)&&new RegExp("/"+rid+"/apply(?:/email)?$").test(u)||
  /^https:\/\/takeda\.wd\d+\.myworkdayjobs\.com\//.test(u)&&new RegExp("_"+rid+"(?:-\\d+)?/apply$").test(u))
 const desc=plain([ld.employmentType,text].join(" ").replace(/(?:FULL|PART)_TIME/g,s=>s.replace("_","-")))
 const pay=payFor(text,ld)
 const numbers=!pay.length&&text.match(/(?:salary|pay) range(?: for this position is)?\s*:?\s*(\$[\d,.]+)\s*(?:to|[-–])\s*(\$[\d,]+(?:\.\d+)?)/i)
 const rateNote=numbers?"Posted range "+numbers[1]+"–"+numbers[2]+". Confirm the pay period and starting rate with the employer.":""
 const start=text.search(/\b(?:minimum (?:requirements|qualifications)|what you need|what we need|your qualifications|requirements|what you.ll need|qualifications|what you need to succeed|required skills|basic qualifications)\b/i)
 const req=start>=0?text.slice(start,start+2800):""
 return {id:digest(url).slice(0,32),source:"Local employer",employerRoute:id,url,company:src.name,remoteId:rid,title:clean(ld.title,155),
  location:point.label,exactMiles:d,distance:Math.round(d),kind:/part[- ]?time/i.test(ld.title+" "+desc.slice(0,30))?"Part-time · On site":/hybrid/i.test(desc)?"Hybrid":"On site",date:new Date(released).toISOString().slice(0,10),listed:!!pay.length,pay,rateNote,estimated:false,
  availability:{status:open?"open":"posted",method:open?"Employer posting and application link":"Published employer listing",at:Date.now()},
  checked:Date.now(),requirements:req,desc,employerText:text,summary:clean(req||text,210)}
}
const cache=new Map(),cooldown=new Map()
async function page(url,fresh){
 const old=cache.get(url)
 if(!fresh&&old?.until>Date.now())return old.value
 const host=new URL(url).hostname
 if(cooldown.get(host)>Date.now())throw Error("Employer temporarily unavailable")
 const value=(async()=>{
   const res=await fetch(url,{redirect:"error",signal:AbortSignal.timeout(5200)})
   if([403,429].includes(res.status))cooldown.set(host,Date.now()+Math.max(300000,Math.min(86400000,(Number(res.headers.get("retry-after"))||0)*1000)))
   if([404,410].includes(res.status))return ""
   if(!res.ok||Number(res.headers.get('content-length'))>6500000)throw Error("Employer unavailable")
   const s=await res.text()
   if(s.length>6500000)throw Error("Oversized employer page")
   return s
 })()
 if(cache.size>94)cache.delete(cache.keys().next().value)
 cache.set(url,{value,until:Date.now()+300000})
 try{return await value}catch(err){if(cache.get(url)?.value===value)cache.delete(url);throw err}
}
export async function recheckEmployer(j){
 const id=j.employerRoute
 if(!resolveSource(j.url,id))return
 const cur=readEmployer(j.url,await page(j.url,true),locate(j.location),25,id)
 return cur&&cur.title===j.title&&cur.id===j.id&&cur.location===j.location?{...cur,distance:j.distance}:undefined
}
const jobNumber=url=>Number(url.match(/\/(\d{6,14})\/?$/)?.[1]||0)
export async function employerSearch({transition,p,r,fresh=false}){
 if(!sourceId(transition)||!p.city)return {jobs:[],sources:[]}
 const towns=addressCandidates(p,r)
 const tasks=sources.filter(s=>s.id===transition).map(async s=>{
  // Share the routing index briefly between users. Always recheck the
  // actual requisition on refresh, including the job-specific apply link.
  const xml=await page(s.url,false)
  const urls=Array.from(xml.matchAll(/<loc>\s*(?:<!\[CDATA\[)?(https:\/\/[^<\]\s]+)(?:\]\]>)?\s*<\/loc>/ig),m=>m[1].replaceAll("&amp;","&")).filter(u=>u.startsWith("https://"+s.host+"/"))
  if(!urls.length)throw Error("No index")
  if(s.url.endsWith("/job_sitemap.xml"))urls.sort((a,b)=>jobNumber(b)-jobNumber(a))
  const near=nearbyEmployerLinks(urls,p,r,transition,towns).slice(0,4)
  const list=[]
  let partial=false
  for(const url of near){
    try{const row=readEmployer(url,await page(url,fresh),p,r,transition)
     if(row)list.push(row)
     if(list.length>=2)break
    }catch{partial=true;break}
  }
  return {jobs:list,source:s.name,partial}
 })
 const result=await Promise.allSettled(tasks)
 return {jobs:result.flatMap(o=>o.value?.jobs||[]),sources:result.flatMap(o=>o.value?[o.value.source]:[]),partial:result.some(o=>!o.value||o.value.partial)}
}
