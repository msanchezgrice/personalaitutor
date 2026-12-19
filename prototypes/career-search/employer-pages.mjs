// A browser receipt is evidence of an enabled Apply control on a particular
// public posting. It cannot establish that a job is still available by itself.
import {officeCandidate,officeMatch} from "./office-boards.mjs"
import pages from "./data/employer-pages.json" with {type:"json"}
import {locate,distance,matchesTitle,idFor,clean} from "./jobs.mjs"
import {probeTarget,checkEmployer} from "./availability.mjs"
import {startingRate,mergeRate,refinePosting} from "./posting.mjs"
const day=86400000
const words=s=>String(s).toLowerCase().replace(/[^a-z0-9]+/g," ").trim()
export function pageRecord(j,info,at){
 if(!Number.isFinite(at)||!j.title||!j.location||!j.company||!info?.text||info.text.length<520||
    !probeTarget(j.url)||probeTarget(info.url)!==probeTarget(j.url)&&info.url!==probeTarget(j.url)||
    !info.buttons?.some(t=>/^(?:apply(?: now| for (?:this )?(?:job|position))?|submit application|start application)(?: »)?$/i.test(t))||
    /no longer accepting applications|position has been filled|posting has expired|hiring for this position has been put on hold/i.test(info.text))return
 const p=locate(j.location),header=" "+words(info.text.slice(0,1450))+" "
 if(!p.city||!header.includes(" "+words(j.title)+" ")||
    ![p.state,p.abbr].some(region=>header.includes(" "+words(p.city+" "+region)+" "))&&
    !(["careers.dufry.com","jobs.ashbyhq.com"].includes(new URL(j.url).hostname)&&words(info.text).includes(" "+words(p.city)+" "))&&
    !(new URL(j.url).hostname.endsWith(".myworkdayjobs.com")&&words(info.text).includes(" "+words(p.city+" "+p.abbr)+" ")))return
 // Only store public identifiers, time and any literal pay range. No applicant
 // history, tracking data, page HTML or copied job descriptions in the index.
 const {url,title,company,location,date}=j
 const price=startingRate(info.text)
 return {url,title,company,location,date,at,...(price?{pay:price.pay}:{})}
}
export async function readPage(row,fresh=false,check=checkEmployer){
 const {url,title,company,location,date,at}=row
 if(!probeTarget(url)||!Number.isFinite(at)||at>Date.now()||Date.now()-at>=30*day)return
 const {status,requirements,band,method,...details}=await check({url,title,company,location},fresh)
 if(!requirements||!["open","posted"].includes(status))return
 // HTML from these boards is only a shell. Require both a fresh browser
 // observation and a live public requisition with matching title, ID and city.
 if(status==="posted"&&Date.now()-at>=day)return
 const availability=status==="open"?{status,method,...details}:
  {...details,status:"open",method:"Application seen on employer site",at}
 const job={url,title,company,location,date,id:idFor(url),source:"Employer posting",availability,
   desc:requirements,employerText:requirements,summary:clean(requirements,245),requirements:clean(requirements,1350),
   checked:Date.now(),pay:[],listed:false,estimated:false}
 // Never reuse cached pay. A conflicting visible amount blocks the claim.
 const live=refinePosting(mergeRate(job,band))
 return live.listed&&row.pay&&Date.now()-at<day?mergeRate(live,row.pay):live
}
// A postal city can differ from the municipality in a job title. Prefer
// the explicitly posted ZIP and isolate records we cannot geocode.
export function postingPoint(row){
 try{
   if(!row.location)return
   if(!row.postal)return locate(row.location)
   if(!/^\d{5}$/.test(row.postal))return
   const point=locate(row.postal)
   if([point.state,point.abbr].some(x=>words(row.location).endsWith(" "+words(x))))return point
 }catch(error){
   if(error.status!==400)throw error
 }
}
export async function pageSearch(p,r,terms,fresh,emit){
 if(!p.city)return {jobs:[],sources:[]}
 const near=[]
 for(const row of pages){
   if(!terms.some(t=>matchesTitle(t,row.title)||officeCandidate(t,row.title)))continue
   const point=postingPoint(row)
   if(!point)continue
   const d=distance(p,point.lat,point.lng)
   if(d!==null&&d<=r)near.push({row,d})
 }
 const candidates=near.sort((a,b)=>Number(!!b.row.pay)-Number(!!a.row.pay)||a.d-b.d).slice(0,12)
 const rows=await Promise.allSettled(candidates.map(async ({row,d})=>{
   const item=await readPage(row,fresh)
   if(!item||!terms.some(t=>matchesTitle(t,item.title)||officeMatch(t,item)))return
   const job={...item,distance:Math.round(d),exactMiles:d}
   emit?.([job])
   return job
 }))
 const jobs=rows.map(r=>r.value).filter(Boolean)
 return {jobs,sources:jobs.length?["Employer posting"]:[]}
}
export async function recheckPage(job){
 const row=pages.find(p=>p.url===job.url&&p.location===job.location&&p.title===job.title&&p.company===job.company)
 const live=row&&await readPage(row,true)
 if(live&&live.id===job.id)return {...live,distance:job.distance,exactMiles:job.exactMiles}
}

// Independent, city-specific queries of public employer boards. Send only
// the city, never a worker's answers or typed search terms. Follow up on
// matching requisitions only, using the existing Workday validation.
const boards=[
 [/shipping|receiving|inventory|warehouse|clerk/i,"McLane Company","mclaneco.wd5","McLaneCareers"],
 [/customer service|shipping|logistics|operations/i,"RXO","rxo.wd501","rxojobs"],
 [/administrative|accounts payable|IT support|service desk/i,"Habitat For Humanity","habitat.wd12","External"],
 [/customer service|administrative|coordinator/i,"Invitation Homes","invitationhomes.wd503","INVH"],
 [/patient|receptionist|front desk/i,"CenterWell Senior Primary Care","humana.wd5","CenterWell_External_Career_Site"],
 [/warehouse|stock|inventory|receiving/i,"Ferguson","ferguson.wd1","Ferguson_Experienced"],
 [/teller|banker|member services|accounts payable/i,"Ameris Bank","amerisbank.wd108","Ameris_Bank_Careers"],
 [/medical|patient|scheduling|administrative|IT support/i,"Children’s Healthcare of Atlanta","choa.wd12","externalcareers"],
 [/accounting|accounts payable|billing|office assistant/i,"Cherry Bekaert","cbh.wd12","CherryBekaert"],
 [/administrative|office assistant|IT support|accounting/i,"Technical College System of Georgia","georgia.wd5","TGC"],
 [/warehouse|inventory|material handler|receiving|shipping|logistics/i,"Ryder System, Inc.","ryder.wd5","RyderCareers"],
 [/administrative|inventory|customer service|warehouse|IT support/i,"The Home Depot","homedepot.wd5","CareerDepot"],
 [/billing|accounts payable|administrative|IT support/i,"OneDigital","onedigital.wd504","OneDigital"],
 [/teller|banker|member services|accounts payable/i,"PNC","pnc.wd5","External"],
 [/teller|banker|member services/i,"Fifth Third Bank","fifththird.wd5","53careers"],
 [/teller|banker|member services|accounts payable/i,"Truist","truist.wd1","Careers"],
 [/teller|banker|member services/i,"Bank of America","ghr.wd1","US-EMPLSV"],
 [/medical|patient|scheduling|accounts payable|help desk|desktop support/i,"Wellstar Health System","wellstar.wd1","wellstarcareers"],
 [/medical (?:office )?reception|patient services|scheduling coordinator/i,"LifeStance Health","lifestance.wd5","Careers"],
 [/retail|sales associate|sales consultant|customer service/i,"Verizon","verizon.wd12","verizon-careers"],
 [/retail|sales associate|store associate/i,"EZCORP","ezcorp.wd12","ezcorp"],
 [/customer service|reception|administrative|sales|accounting|technician/i,"Lithia & Driveway","lithia.wd504","LithiaCareers"],
 [/accounting|audit|accounts payable|tax|administrative/i,"Novogradac","novoco.wd108","Novogradac"],
 [/warehouse|inventory|order picker/i,"WORLDPAC","worldpac.wd108","Worldpac_careers"],
 [/hvac|plumb|technician|dispatch|customer service/i,"Service Experts","serviceexperts.wd108","SE"]
]
const endpoint=([,,host,site])=>"https://"+host+".myworkdayjobs.com/"+site
async function careerJob(job,fresh,check){
 const {status,requirements,band,...proof}=await check(job,fresh)
 if(status!=="open"||!requirements)return
 return refinePosting(mergeRate({...job,id:idFor(job.url),source:"Employer careers API",
   availability:{...proof,status},desc:requirements,employerText:requirements,summary:clean(requirements,245),
   requirements:clean(requirements,1350),pay:[],listed:false,estimated:false,checked:Date.now()},band))
}
export async function recheckCareers(job){
 if(!boards.some(b=>b[1]===job.company&&job.url.startsWith(endpoint(b)+"/job/"))||!probeTarget(job.url)||idFor(job.url)!==job.id)return
 const {title,location,company,url,distance,exactMiles}=job
 return careerJob({title,location,company,url,distance,exactMiles},true,checkEmployer)
}
const retryAt = new Map()
// Related titles share one identical city lookup per employer. Remove the
// promise on settlement so failures and old listings are never cached.
const boardRequests=new Map()
async function readBoard(api,city,host,request){
 const key=JSON.stringify([api,city])
 if(request===fetch&&boardRequests.has(key))return boardRequests.get(key)
 const get=async()=>{
    const res=await request(api,{method:"POST",redirect:"manual",signal:AbortSignal.timeout(2400),
     headers:{"content-type":"application/json",accept:"application/json"},
     body:JSON.stringify({appliedFacets:{},limit:20,offset:0,searchText:city})})
    if(request===fetch&&res.status===429){
      const value=res.headers.get("retry-after")
      const wait=Number(value)*1000 || (Date.parse(value)-Date.now())
      retryAt.set(host,Date.now()+Math.max(60000,wait||300000))
    }
    if(!res.ok||Number(res.headers.get("content-length"))>1000000)return []
    const response=await res.text()
    if(response.length>1000000)return []
    return JSON.parse(response).jobPostings
 }
 if(request!==fetch)return get()
 const result=get()
 boardRequests.set(key,result)
 try{return await result}finally{boardRequests.delete(key)}
}
// Workday can return suburbs in a city search. Accept a single known city
// and state, or a ZIP verified against both. Reject ambiguous multi-site rows.
export function boardPlace(raw,p,host){
 const text=String(raw||"").trim()
 const parts=/^(?:USA - )?([A-Za-z .'-]+?),?\s+([A-Z]{2}|[A-Z][a-z]+(?: [A-Z][a-z]+)?)(?: (\d{5}))?$/.exec(text)
 if(parts&&[p.abbr,p.state].includes(parts[2])){
   try{
     const point=locate(parts[3]||parts[1]+", "+parts[2])
     if(point.abbr===p.abbr&&point.city&&words(point.city)===words(parts[1]))return point
   }catch(error){if(error.status!==400)throw error}
   return
 }
 if(host==="amerisbank.wd108"&&words(text).startsWith(words(p.abbr+" "+p.city)+" "))return locate(p.city+", "+p.abbr)
}
export async function searchCareers(p,terms,fresh,emit,request=fetch,check=checkEmployer,radius=25){
 if(!p.city)return {jobs:[],sources:[]}
 const parts=await Promise.allSettled(boards.filter(([category])=>terms.some(t=>category.test(t))).map(async b=>{
   const [,company,host,site]=b
   const api=new URL(endpoint(b)).origin+"/wday/cxs/"+host.split(".")[0]+"/"+site+"/jobs"
   if(request===fetch && retryAt.get(host)>Date.now())return []
   const posts=await readBoard(api,p.city,host,request)
   const hits=posts.flatMap(item=>{
    if(!/^\/job\/[\w.~-]+\/[\w.~-]+$/.test(item.externalPath)||!terms.some(t=>matchesTitle(t,item.title)))return []
    const point=boardPlace(item.locationsText,p,host)
    if(!point)return []
    const d=distance(p,point.lat,point.lng)
    return d===null||d>radius?[]:[{item,point,d}]
   }).sort((a,b)=>a.d-b.d).slice(0,3)
   return Promise.all(hits.map(async ({item,point,d})=>{
    const url=endpoint(b)+item.externalPath
    if(!probeTarget(url))return
    const job=await careerJob({company,title:item.title,url,location:point.label,distance:Math.round(d),exactMiles:d},fresh,check)
    if(job)emit?.([job])
    return job
   }))
 }))
 const jobs=parts.flatMap(q=>q.value||[]).filter(Boolean)
 return {jobs,sources:jobs.length?["Employer careers API"]:[]}
}
