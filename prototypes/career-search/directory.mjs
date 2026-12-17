import {clean,locate,distance,digest,matchesTitle} from "./jobs.mjs"
import {boardJob} from "./feeds.mjs"
import {smartJob} from "./local.mjs"
import {skillsFrom} from "./reverse.mjs"

// This is a routing index, never an assertion that the employer is hiring,
// pays a particular rate or accepts a particular background.
const families=[
 [/service (?:agent|rep|specialist)|customer|front desk|reception|teller|banker|guest services|retail|counter sales|management trainee|store associate|member service|call center|contact center|client support/i,["Customer service","Cash handling","Phone support","Retail sales"]],
 [/inventory|shipping|receiving|warehouse|logistics|dispatcher|freight|supply chain|transportation coordinator|export|import/i,["Inventory","Orders & shipping"]],
 [/claims|insurance service|adjuster/i,["Claims","Phone support","Customer service"]],
 [/office|executive assistant|administrative|scheduler|clerical|records|coordinator|reception|data entry/i,["Office support","Scheduling","Recordkeeping"]],
 [/patient|clinical|nurs(?:e|ing)|care coordinator|phlebotom|lab assistant|medical assistant|dialysis/i,["Patient care","Clinical education"]],
 [/help desk|service desk|systems? (?:engineer|administrator)|network engineer|technical support|IT support|computer support/i,["Troubleshooting","Systems & networks"]],
 [/cloud|devops|site reliability|platform engineer|cyber|security (?:analyst|engineer)|infrastructure/i,["Systems & networks","Cloud operations","Security analysis"]],
 [/marketing|creative|graphic design|production artist|visual design|brand design|art director/i,["Design","Marketing"]],
 [/human resources|benefits|HR |recruiting|recruiter|payroll|people operations|talent acquisition/i,["HR operations","Employee benefits","Recruiting","Payroll"]],
 [/product (?:owner|manager|management)|business (?:systems )?analyst|project (?:coordinator|manager)|program manager/i,["Product development","Business analysis","Project delivery"]],
 [/education|instruct|teacher|learning|curriculum|trainer|training specialist/i,["Staff training","Instruction"]],
 [/bookkeep|accountant|accounts payable|accounts receivable|billing|accounting|finance associate/i,["Accounting","Payroll"]],
 [/maintenance|field technician|installer|equipment technician|construction/i,["Maintenance","Construction"]],
 [/restaurant|chef|cook|catering|kitchen|food service/i,["Food service"]]
]
export const jobFamily=t=>[...new Set([...skillsFrom(t),...families.flatMap(([re,s])=>re.test(t)?s:[])])]
const recent=(d,now)=>Date.parse(d)>now-30*864e5&&Date.parse(d)<=now+864e5
const valid=(provider,slug,id)=>["smart","greenhouse"].includes(provider)&&/^[a-zA-Z0-9_-]{1,84}$/.test(slug)&&/^\d{4,20}$/.test(id)
function city(value){
 for(let token of String(value).split(/[;|]/)){
  if(/\b(remote|anywhere)\b/i.test(token))continue
  try{
   const p=locate(token.replace(/, (?:US|USA|United States(?: of America)?)$/i,"").trim())
   if(p.city&&p.abbr)return p
  }catch{}
 }
}
export function buildDirectory(records,now=Date.now()){
 const index=[],seen=new Set()
 for(const {provider,slug,name,openings} of records){
  const jobs=[]
  for(const {id,title,location,date} of openings){
   if(!valid(provider,slug,id)||!title||!name||!recent(date,now)||title.length>156)continue
   const point=city(location),key=provider+":"+slug.toLowerCase()+":"+id
   if(!point||seen.has(key))continue
   seen.add(key)
   jobs.push([String(id),clean(title,156),point.label,new Date(date).toISOString().slice(0,10)])
  }
  if(jobs.length)index.push({provider,slug,name:clean(name,100),jobs})
 }
 return index
}
const rankTitle=/trainee|apprentice|entry.level|training provided|no experience|paid training/i
export function selectJobs(index,p,r,skills,now=Date.now()){
 if(!p.abbr)return []
 const groups=[]
 for(const {provider,slug,name,jobs} of index){
  const rows=[]
  for(const [id,title,location,date] of jobs){
   if(!recent(date,now))continue
   const point=city(location)
   if(!point)continue
   const d=distance(p,point.lat,point.lng)
   if(p.city?d==null||d>r:point.abbr!==p.abbr)continue
   const match=jobFamily(title).filter(k=>skills.includes(k))
   if(!match.length)continue
   const score=(rankTitle.test(title)?100:0)+match.length*10-(d||0)/2+(Date.parse(date)-now)/864e5/3
   rows.push({provider,slug,name,id,title,location,score})
  }
  if(rows.length)groups.push(rows.sort((a,b)=>b.score-a.score).slice(0,24))
 }
 return groups.flatMap(group=>group.map((row,i)=>({...row,score:row.score-i*22}))).sort((a,b)=>b.score-a.score)
}
const directoryKey=({provider,slug,id})=>digest([provider,slug,id].join("/")).slice(0,32)
export async function readBoardJob(rec,p,r,request=fetch){
 const {provider,slug,name,id,title,location}=rec
 if(!valid(provider,slug,id))return
 const url=provider==="greenhouse"?"https://boards-api.greenhouse.io/v1/boards/"+slug+"/jobs/"+id+"?pay_transparency=true":
   "https://api.smartrecruiters.com/v1/companies/"+slug+"/postings/"+id
 const response=await request(url,{redirect:"error",signal:AbortSignal.timeout(4500)})
 if([404,410].includes(response.status))return
 if(!response.ok||Number(response.headers.get("content-length"))>1000000)throw Error("Board unavailable")
 const j=await response.json()
 if(String(j.id)!==id||clean(j.name||j.title,156)!==title)return
 const job=provider==="greenhouse"?boardJob({slug,company:name,source:"Greenhouse"},j,p,r,null):smartJob(slug,j,p,r)
 if(!job||job.location!==location||job.company!==name)return
 return {...job,employerText:job.desc,indexed:true,directoryKey:directoryKey(rec)}
}
export function dailySelection(index,p,r,labels,now=Date.now(),recover=false){
 return selection(index,p,r,labels,now,recover,selectJobs(index,p,r,labels,now))
}
// After a full missed day, retry at most one extra rotation. Reconstruct the
// prior ordering from today's inventory without adding new or expired rows.
// These are lookup candidates only. Every posting still needs a fresh check.
function selection(index,p,r,labels,now,recover,sorted){
 const today=rotate(sorted,now)
 if(!recover)return today
 const prior=now-86400000
 const earlier=index.map(board=>({...board,jobs:board.jobs.filter(row=>
   Date.parse(row[3])<=prior&&recent(row[3],now))}))
 const retry=rotate(selectJobs(earlier,p,r,labels,prior),prior)
 return uniqueRefs([...today,...retry])
}
function uniqueRefs(rows){
 const seen=new Set()
 return rows.filter(row=>{
  const key=directoryKey(row)
  if(seen.has(key))return false
  seen.add(key)
  return true
 })
}
function rotate(sorted,now){
 if(sorted.length<=12)return sorted
 const rest=sorted.slice(4)
 const start=Math.floor(now/86400000)*8%rest.length
 return [...sorted.slice(0,4),...rest.slice(start),...rest.slice(0,start)].slice(0,12)
}
export async function directorySearch(index,p,r,labels,follow=[],request=fetch,recover=false,now=Date.now()){
 const sorted=selectJobs(index,p,r,labels,now)
 const wanted=new Set(follow.filter(id=>typeof id==="string"&&/^[a-f0-9]{32}$/.test(id)).slice(-8))
 // Use only already eligible rows from our own inventory. A client cannot
 // supply a URL, change markets or cause unbounded extra employer lookups.
 const repeat=wanted.size?sorted.filter(row=>wanted.has(directoryKey(row))):[]
 const refs=uniqueRefs([...repeat,...selection(index,p,r,labels,now,recover,sorted)])
 const found=await Promise.allSettled(refs.map(row=>readBoardJob(row,p,r,request)))
 const rechecked=repeat.filter((_,i)=>found[i].status==="fulfilled").map(directoryKey)
 return {jobs:found.flatMap(r=>r.value?[r.value]:[]),sources:refs.length?["Employer directory"]:[],partial:found.some(r=>r.status==="rejected"),rechecked}
}

// Only use the routing index to find employer APIs to ask. Emit the live
// posting as soon as the employer confirms it, never the historical row.
export async function namedOpenings(index,p,r,queries,emit,read=readBoardJob,now=Date.now()){
  const candidates=[]
  for(const {provider,slug,name,jobs} of index){
    for(const [id,title,location,date] of jobs){
      if(!recent(date,now)||!valid(provider,slug,id)||!queries.some(q=>matchesTitle(q,title)))continue
      const point=city(location)
      if(!point)continue
      const miles=distance(p,point.lat,point.lng)
      if(p.city?(miles==null||miles>r):p.abbr&&p.abbr!==point.abbr)continue
      candidates.push({provider,slug,name,id,title,location,date,miles})
    }
  }
  candidates.sort((a,b)=>b.date.localeCompare(a.date)||(a.miles||0)-(b.miles||0))
  const checked=await Promise.allSettled(candidates.slice(0,6).map(async rec=>{
    const job=await read(rec,p,r)
    if(job?.availability?.status!=="open")return
    emit?.(job)
    return job
  }))
  return checked.flatMap(result=>result.value?[result.value]:[])
}
