// Public employer boards by occupation and market. Never send a profile or a
// personal salary to a board. An open requisition and eligibility are separate.
import {locate, clean, distance, matchesTitle, digest} from "./jobs.mjs"
import {pipeSearch,mergeOpenings} from "./feeds.mjs"
import {entryEvidence} from "./entry.mjs"

const groups=[
 [/dispatch|inventory|ship|receiv|warehouse|logistic|transport|delivery driver|fleet/i,
  ["Inventory Coordinator","Shipping Coordinator","Logistics Specialist","Transportation Coordinator","Dispatch Assistant","Import Agent","Freight Coordinator","Operations Agent","Dispatcher","Operations Clerk"],["Expeditors","RRDonnelley","AveryDennison"]],
 [/customer|representative|client service|cashier|retail|banker|teller|claims|reception|front desk|hotel|store manager|sales associate/i,
  ["Customer Service","Member Services","Banker","Financial Service Representative","Patient Services","Client Support","Customer Care","Claims Trainee","Claims Adjuster Trainee","Management Trainee","Personal Banker","Branch Associate","Rental Sales Agent","Customer Experience Representative"],["PublicStorage","SIXT","Sutherland","Expeditors","SonicAutomotive"]],
 [/administrative|office |secretary|executive assistant|scheduler|clerk|support assistant/i,
  ["Operations Trainee","Claims Adjuster Trainee","Office Associate","Administrative Coordinator","Front Desk","Program Assistant","Administrative Specialist","Customer Service","Patient Services","Scheduling Coordinator","Office Administrator","Operations Coordinator","Office Manager","Executive Assistant","Dispatch Coordinator","Logistics Coordinator"],["Expeditors","RRDonnelley","PublicStorage","KIPP"]],
 [/nurs|clinical|patient|medical|phlebotom|emergency department|^EMT|pharmacy|paramedic/i,
  ["Phlebotomist Trainee","Patient Care Technician","Dialysis Patient Care Technician","Pharmacy Technician Trainee","Medical Office Assistant","Patient Access","Patient Service","Medical Assistant","Clinical Educator","Clinical Trainer","Nursing Professional Development Specialist"],["NorthwesternMedicine","Eurofins","Sutherland"]],
 [/IT support|technical support|help desk|desktop|service desk|computer support/i,
  ["Service Desk Analyst","IT Specialist","IT Technician","IT Support","Technical Support","Support Engineer","IT Analyst","Help Desk","Technical Support Engineer","Application Support"],["LinkSolutionsInc","RRDonnelley","Expeditors","Sutherland"]],
 [/cloud|system|engineer|infrastructure|security|technology|network|risk analyst/i,
  ["Systems Engineer","Systems Administrator","System Administrator","Network Engineer","Cybersecurity Analyst","Infrastructure Engineer","System Engineer","IT Risk Analyst","Cloud Engineer","Security Engineer"],["LinkSolutionsInc","BoschGroup","Expeditors","Eurofins"]],
 [/teacher|educat|training manager|instructional|program director|learning|director of marketing/i,
  ["Program Manager","Program Director","Director of Communications","Learning and Development","Director of Marketing","Training Manager","Director of Operations","Instructional Designer","Training Specialist","Executive Director","Teacher"],["UncommonSchools","KIPP","RRDonnelley"]],
 [/design|creative|marketing|art director/i,
  ["Graphic Designer","Graphic Artist","Creative Manager","Art Director","Production Artist","Brand Designer","Visual Designer","Marketing Designer","Multimedia Designer","Creative Director"],["RRDonnelley","BoschGroup","AveryDennison"]],
 [/benefits|human resource|recruit|hr |talent/i,
  ["HR Generalist","Human Resources","Benefits Analyst","Benefits Specialist","HR Business Partner","Recruiter","Talent Acquisition","Leave Specialist","Benefits Manager","Total Rewards"],["KIPP","BoschGroup","Eurofins","RRDonnelley"]],
 [/business analyst|product|project manager|data analyst|business systems/i,
  ["Business Analyst","Business Systems Analyst","Product Owner","Product Manager","Implementation Manager","Process Analyst","IT Project Manager","Applications Analyst"],["BoschGroup","Expeditors","RRDonnelley","AveryDennison"]],
 [/account|bookkeep|billing|payroll/i,["Accounts Payable","Accounts Receivable","Payroll Specialist","Billing Specialist","Bookkeeper","Staff Accountant"],["RRDonnelley","Expeditors","KIPP"]],
 [/repair|mechanic|maintenance|technician trainee|construction|electrician|carpenter|installer/i,["Auto Glass Installation Technician Trainee","Technician Trainee","Apprentice","Field Technician","Maintenance Technician","Maintenance Apprentice"],["ChristianBrothersAutomotive","BoschGroup","SonicAutomotive"]],
 [/restaurant|kitchen|food|cook|chef/i,["Restaurant Manager","Food Service Manager","Sous Chef","Kitchen Manager","Catering Manager","Assistant Restaurant Manager"],["Dominos","KIPP"]]
]
const cities={NY:"CityOfNewYork",NJ:"CityOfNewYork",CA:"CityAndCountyOfSanFrancisco1",PA:"CityOfPhiladelphia",TX:"CityOfSanAntonio"}
const civic=new Set(Object.values(cities))
import boards from "./data/board-sources.json" with {type:"json"}
const employers=new Set([...boards.smart,...civic,...groups.flatMap(g=>g[2])])
export const localTerms=q=>groups.find(g=>g[0].test(q))?.[1]||[]
const memo=new Map()
async function cached(k,fn,fresh){
 const old=memo.get(k)
 if(!fresh&&old?.until>Date.now())return old.promise
 const promise=fn()
 if(memo.size>190)memo.delete(memo.keys().next().value)
 memo.set(k,{promise,until:Date.now()+300000})
 try{return await promise}catch(e){if(memo.get(k)?.promise===promise)memo.delete(k);throw e}
}
const origin='https://api.smartrecruiters.com/v1/companies/'
async function board(slug,endpoint,fresh){
 if(!employers.has(slug))throw Error('Unknown board')
 const key=origin+slug+'/postings'+endpoint
 return cached(key,async()=>{
  const r=await fetch(key,{redirect:'error',signal:AbortSignal.timeout(4100)})
  if(!r.ok)throw Error("Employer unavailable")
  return r.json()
 },fresh)
}
function placeOf(j,p,r){
 const l=j.location
 if(!l||l.country?.toLowerCase()!=='us'||l.remote||!l.city||!l.region)return null
 try{
  const place=locate(l.city+', '+l.region)
  if(!place.city)return null
  const miles=distance(p,place.lat,place.lng)
  if(p.city?miles===null||miles>r:place.abbr!==p.abbr)return null
  return {...place,exactMiles:miles,miles:miles===null?null:Math.round(miles)}
 }catch{return null}
}
const plain=s=>clean((s||"").replace(/<[^>]*>/g," ").replace(/&#(?:xa0|160);/gi," ").replace(/&amp;/g,"&").replace(/&nbsp;/g," ").replace(/&#(?:39|x27);/gi,"'").replace(/&(?:ndash|mdash);/g,"–"),12500)
const liveDate=s=>Number.isFinite(Date.parse(s))&&Date.parse(s)<=Date.now()+86400000&&Date.parse(s)>=Date.now()-30*86400000
export function smartJob(slug,j,p,r){
 if(!employers.has(slug)||j.active!==true||j.visibility!=="PUBLIC"||!liveDate(j.releasedDate)||!j.company?.name||!j.name||!/^\d{8,20}$/.test(j.id))return
 const same=u=>typeof u==="string"&&u.toLowerCase().startsWith("https://jobs.smartrecruiters.com/"+slug.toLowerCase()+"/"+j.id+"-")
 if(!same(j.postingUrl)||!same(j.applyUrl))return
 const place=placeOf(j,p,r),sections=j.jobAd?.sections
 if(!place||!sections?.jobDescription?.text)return
 const req=plain(sections.qualifications?.text),more=plain(sections.additionalInformation?.text)
 const desc=plain([req,sections.jobDescription.text,more,sections.companyDescription?.text].join(' '))
 if(!desc||/internal (?:applicants|candidates) only|only open to (?:current|permanent)|posting has closed/i.test(desc))return
 const c=j.compensation
 const hourly=desc.match(/(?:pay(?:s| range)?|earn|location is|rate(?: of)?|wage|compensation|salary|this position is)\s*:?\s*\$([\d]+(?:\.\d{1,2})?)(?:\s*(?:to|[-–])\s*\$?([\d]+(?:\.\d{1,2})?))?\s*(?:per |an |\/\s*)?(?:hour|hr)\b/i)
 const quoted=hourly&&+hourly[1]>=7&&+hourly[1]<500&&(!hourly[2]||+hourly[2]>=+hourly[1]&&+hourly[2]<=500)?[+hourly[1],+(hourly[2]||hourly[1]),"hour"]:[]
 // A monthly or missing unit cannot be treated as an annual salary. Keep
 // employer-reported hourly ranges even if the text omits dollar signs.
 const period=c?.period==="YEARLY"?"year":c?.period==="HOURLY"?"hour":""
 const typed=period&&c.currency==="USD"&&Number.isFinite(c.min)&&Number.isFinite(c.max)&&c.max>=c.min&&
   (period==="year"?c.min>=10000&&c.max<2000000:c.min>=7&&c.max<=500)?[c.min,c.max,period]:[]
 const conflict=!!(typed.length&&quoted.length&&(typed[0]!==quoted[0]||typed[2]!==quoted[2]))
 const pay=conflict?[]:typed.length?typed:quoted
 const hours=clean(j.typeOfEmployment?.label||"",40)
 const url=j.postingUrl
 return {id:digest(url).slice(0,32),remoteId:j.id,url,board:slug,company:clean(j.company.name),title:clean(j.name,156),location:place.label,
   date:j.releasedDate.slice(0,10),exactMiles:place.exactMiles,distance:place.miles,kind:[j.location.hybrid?"Hybrid":"On site",hours].filter(Boolean).join(" · "),source:civic.has(slug)?"City careers":"SmartRecruiters",
   pay,listed:!!pay.length,...(conflict?{rateNote:"The employer’s stated rates differ. Confirm the starting pay first."}:{}),estimated:false,requirements:req.slice(0,2400),summary:clean(req||desc,245),desc:clean((j.typeOfEmployment?.label||'')+' '+desc,8500),
   checked:Date.now(),availability:{status:"open",at:Date.now(),method:"Active employer requisition"}}
}
async function localBoard(slug,p,r,terms,fresh){
 const state=slug==="CityOfNewYork"?"NY":p.abbr
 const region=slug==="CityOfNewYork"?'&q='+encodeURIComponent(terms[0].split(" ")[0]):''
 const raw=await board(slug,"?limit=100&country=us&region="+state+region,fresh)
 if(!Array.isArray(raw.content))throw Error('Incomplete board')
 const found=raw.content.filter(j=>liveDate(j.releasedDate)&&placeOf(j,p,r)&&terms.some(q=>matchesTitle(q,j.name))&&/^\d{8,20}$/.test(j.id))
 const top=found.sort((a,b)=>Number(matchesTitle(terms[0],b.name))-Number(matchesTitle(terms[0],a.name))||placeOf(a,p,r).miles-placeOf(b,p,r).miles).slice(0,3)
 const out=await Promise.allSettled(top.map(async j=>{
  const raw=await board(slug,"/"+j.id,fresh)
  if(raw.id!==j.id)return
  return smartJob(slug,raw,p,r)
 }))
 return {source:civic.has(slug)?"City careers":"SmartRecruiters",partial:out.some(x=>x.status==="rejected"),jobs:out.map(v=>v.value).filter(Boolean)}
}
export async function localSearch({title,p,r,token,fresh=false,expand=false}){
 if(!p?.abbr)return {jobs:[],sources:[]}
 const group=groups.find(g=>g[0].test(title)),terms=[title,...(expand&&group?group[1]:[])]
 const slugs=[...(group?.[2]||[]),cities[p.abbr]].filter(Boolean)
 const calls=slugs.map(slug=>localBoard(slug,p,r,terms,fresh))
 if(group&&expand&&token)calls.push(pipeSearch(token,p,r,group[1],40).then(jobs=>({source:"JobsPipe",jobs})))
 const results=await Promise.allSettled(calls),ok=results.map(v=>v.value).filter(Boolean)
 const jobs=mergeOpenings(ok.flatMap(v=>v.jobs)).map(j=>{
  if(matchesTitle(title,j.title))return j
  const entry=entryEvidence(j)
  // Different occupations need evidence of a possible entry route.
  return {...j,adjacent:true,exploreOnly:!entry}
 })
 return {jobs,partial:ok.length!==calls.length||ok.some(v=>v.partial),sources:[...new Set(ok.map(v=>v.source))]}
}
