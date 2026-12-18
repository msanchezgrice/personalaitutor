import {reusableSkills} from "./posting.mjs"
import engine from './web/engine.js'
import {data} from './jobs.mjs'
import {inRoute} from "./paths.mjs"
import {locate,clean,titles,matchesTitle,digest,fail,makeSearch,summarize} from './jobs.mjs'
import {knownSkills,skillsFrom} from './reverse.mjs'
import {compareJobs,currentOccupation,routeCriteria} from './matching.mjs'
const day=86400000
const {confirmed,comparisons}=engine(data("map"))
function rate(c,key){
 const v=c[key]
 if(v==null||v==="")return null
 if(!["hour","year"].includes(c.unit)||!/^\d+(\.\d{1,2})?$/.test(String(v))||!number(v,c.unit==="hour"?2000:10000000)||c.unit==="year"&&+v<100)
   fail(400,"Check your pay amounts and choose per hour or per year.")
 return +v
}
const number=(x,max=10000000)=>Number.isFinite(+x)&&+x>0&&+x<=max?+x:null
function role(s){
 const v=clean(s,92)
 if(v.length<2||!/\p{L}/u.test(v)||/[@<>\n]|https?:|www\.|\d{5}/i.test(v))fail(400,"Use a job title only to save this search.")
 return v
}
export function watchSpec(q){
 const c=q.criteria||{},radius=Number(q.radius),place=locate(q.location)
 if(![5,10,15,20,25,35,50,100].includes(radius))fail(400,"Choose a search distance.")
 const {answers,transition,office,hours}=routeCriteria({...q,entry:true},c)
 return {title:role(q.title),...(q.precise===true?{precise:true}:{}),related:q.related===true,currentTitle:currentOccupation(q.currentTitle)?role(q.currentTitle):"",location:place.label,radius,transition,
  skills:c.history?skillsFrom(c.history):knownSkills(q.skills),
  criteria:{floor:rate(c,"floor"),currentPay:rate(c,"currentPay"),capabilities:confirmed(c.capabilities).map(x=>x.id),unit:c.unit==="year"?"year":"hour",hours,office,answers,
    education:/^[0-5]$/.test(String(c.education))?String(c.education):"",years:c.years===0||c.years==="0"?0:number(c.years,80)??""}}
}
export const watchKey=q=>digest(JSON.stringify(watchSpec(q))).slice(0,32)
const ids=a=>Array.isArray(a)?[...new Set(a.filter(x=>typeof x==="string"&&/^[a-f0-9]{32}$/.test(x)))].slice(-512):[]
export function baseline(spec,jobs,now=Date.now()){
 const q=watchSpec(spec)
 return {id:watchKey(q),spec:q,seen:ids(jobs.filter(j=>eligible(j,q,now)).map(j=>j.id)),unread:[],muted:[],days:[],checked:now,paused:false}
}
function sameField(j,q){
 return q.transition?inRoute(q.transition,j.title):titles(q.title).some(t=>matchesTitle(t,j.title))
}
// A general overlap such as customer service is not a reason to interrupt
// someone. A priority alert needs a starting rate and a concrete path in.
// None of these conditions implies an employer has confirmed eligibility.
function priority(j,q){
 if(j.federal)return false
 const s=j.screen
 if(s?.scheduleCheck||!j.listed||!s?.advertised||!j.pay?.[0]||!["hour","year"].includes(j.pay[2]))return false
 if(s.questions?.some(item=>["clearance","civil","degree","diploma","supportTwo","brokerage3","customsProcess","corporateYear","executive","bls","spanish"].includes(item.key)))return false
 if(s.verify?.some(message=>/Confirm experience in |Check required credentials|Check seniority|Confirm your high school|Confirm the bachelor|Check the language requirement/i.test(message)))return false
 if(/(?:must (?:already )?(?:possess|hold|have)|requires?) (?:an? )?(?:active|current) (?:DoD )?(?:secret|TS\/SCI) clearance/i.test(j.employerText||j.requirements||""))return false
 if(s.experienceFit||sameField(j,q))return true
 if(knownSkills(j.bridge?.skills).length>=3)return true
 if(q.currentTitle&&matchesTitle(q.currentTitle,j.title))return true
 const a=s.access
 if(a?.quote&&["paid","related","exception"].includes(a.kind))return true
 return !!(s.entry?.evidence&&["paid","transfer","beginner"].includes(s.entry.kind))
}
function eligible(j,q,now,includeOther=false){
 const {floor,currentPay,unit,hours}=q.criteria,s=j.screen
 if(!q.related&&!sameField(j,q))return false
 if(q.precise&&!includeOther&&!priority(j,q))return false
 const date=Date.parse(j.date),distance=j.exactMiles??j.distance
 if(!Number.isFinite(date)||date<now-day*30||date>now+day||j.outside||s?.gaps?.length||j.rateNote||j.estimated||s?.unrelatedPay||s?.fit?.status==="missing")return false
 if(locate(q.location).city&&(!Number.isFinite(distance)||distance>q.radius||distance<0))return false
 if(j.availability?.status!=="open"||!(Math.abs(now-Number(j.availability.at))<day))return false
 if(hours==="full"&&/part.time|per diem|temporary|seasonal/i.test(j.kind)||hours==="part"&&!/part.time/i.test(j.kind))return false
 if(floor||currentPay)return !!(j.listed&&s?.advertised&&j.pay?.[2]===unit&&j.pay[0]>currentPay&&j.pay[0]>=floor)
 return true
}
// Persist counts, never descriptions. A retry updates the same day without
// counting already-seen jobs. Unavailable days must not look like zero supply.
function activity(days,now,status,active,added=0,supported=0){
 const date=new Date(now).toISOString().slice(0,10)
 const history=Array.isArray(days)?days.slice(-7).filter(d=>/^\d{4}-\d\d-\d\d$/.test(d?.date)&&d.date<=date&&Date.parse(d.date)>Date.parse(date)-day*7)
   .map(d=>({date:d.date,status:["failed","partial"].includes(d.status)?d.status:"ok",active:d.active===null?null:count(d.active),added:count(d.added),review:count(d.review),supported:count(d.supported)})):[]
 const prior=history.find(d=>d.date===date)
 return [...history.filter(d=>d.date!==date),{date,status,active,added:(prior?.added||0)+added,supported:(prior?.supported||0)+supported,review:(prior?.review||0)+added-supported}].slice(-7)
}
const count=n=>Number.isSafeInteger(n)&&n>=0&&n<=10000?n:0
// Two opaque identifiers allow a bounded recheck after rotation. Never
// store URLs, snippets or personal answers in this lookup table.
function followKeys(input,unread){
 if(!Array.isArray(input))return []
 const pairs=new Map()
 for(const pair of input.slice(-64)){
   if(Array.isArray(pair)&&pair.length===2&&unread.includes(pair[0])&&ids([pair[1]]).length)pairs.set(pair[0],pair[1])
 }
 return [...pairs].slice(-8)
}
export function advance(w,r,now=Date.now()){
 if(w.paused)return w
 const muted=ids(w.muted).slice(-128)
 const current=ids(r.jobs.filter(j=>!muted.includes(j.id)&&eligible(j,w.spec,now)).map(j=>j.id))
 const fresh=current.filter(id=>!w.seen.includes(id))
 const supported=fresh.filter(id=>{
   const j=r.jobs.find(x=>x.id===id),s=j.screen
   return j.listed&&s?.advertised&&s.match&&!s.questions?.length&&!s.verify?.length
 }).length
 const days=activity(w.days,now,r.partial?"partial":"ok",current.length,fresh.length,supported)
 const previous=followKeys(w.follow,w.unread)
 const checked=new Set(previous.filter(([,key])=>r.rechecked?.includes(key)).map(([id])=>id))
 const keep=w.unread.filter(id=>!muted.includes(id)&&(current.includes(id)||
   r.partial&&!checked.has(id)&&!r.jobs.some(j=>j.id===id)))
 const seen=ids([...w.seen,...current])
 const unread=ids([...keep,...fresh]).filter(id=>seen.includes(id)).slice(-128)
 const follow=followKeys([...previous,...r.jobs.filter(j=>j.indexed).map(j=>[j.id,j.directoryKey])],unread)
 return {...w,muted,days,unread,follow,seen,checked:now,partial:!!r.partial,failed:false}
}
// The worker runs once per hour. Schedule by the start of its hour so
// variable network time cannot add a skipped hour after every check.
// Reminder cooldown is independent and uses the actual acceptance time.
export function nextSweep(start,failed){
 const hour=3600000
 return new Date(Math.floor(start/hour)*hour+(failed?hour:day)).toISOString()
}
export async function refreshDue(rows,query,save,clock=Date.now){
 let failed=0,checked=0
 for(const row of rows){
   if(row.state.paused)continue
   let next
   try{next=advance(row.state,await query(row.state.spec,row),clock())}
   catch{next={...row.state,failed:true,days:activity(row.state.days,clock(),"failed",null)}}
   try{if(await save(row,next)===false)continue;next.failed?failed++:checked++}catch{failed++}
 }
 return {checked,failed}
}
// Refresh public employer sources without consuming the paid search or writing quotas.
const direct=makeSearch({token:"",dedicated:true,directOnly:true})
export function recoverPrevious(state,now=Date.now()){
 if(!state?.failed||state.paused||!Array.isArray(state.days))return false
 const yesterday=(Math.floor(now/day)-1)*day
 return state.checked<yesterday&&state.days.some(d=>
   d.status==="failed"&&d.date===new Date(yesterday).toISOString().slice(0,10))
}
export async function watchQuery(spec,row){
 const state=row?.state,unread=ids(state?.unread).filter(id=>!state?.muted?.includes(id))
 const follow=followKeys(state?.follow,unread).map(([,key])=>key)
 const recover=recoverPrevious(state)
 const search=(params,fresh)=>direct(params,fresh,follow,recover)
 const q=watchSpec(spec)
 const c={...q.criteria,...routeCriteria({...q,entry:true},q.criteria),savedSkills:q.skills}
 const facts=confirmed(c.capabilities).map(x=>x.fact)
 c.savedSkills=knownSkills([...q.skills,...skillsFrom(facts.join(". "))])
 c.history=[c.history,...q.skills,...facts].join(". ")
 const result=await compareJobs(search,{...q,entry:true,compare:true,reverse:true,strictRadius:true,refresh:true},c)
 if(!result.jobs.length&&!result.sources?.length&&result.partial)fail(503,"We couldn't refresh this search. Please try again later.")
 return result
}
// These suggestions are derived anew from the latest in-radius leads. No
// posting copy or unanswered questions are kept in a saved search.
function questionsFor(w,jobs){
 const groups=new Map()
 for(const job of jobs){
   if(w.muted.includes(job.id)||!eligible(job,w.spec,w.checked,true))continue
   for(const {key} of job.screen?.questions||[]){
     if(!reusableSkills.has(key)&&!["diploma","degree"].includes(key))continue
     if(!groups.has(key))groups.set(key,new Set())
     groups.get(key).add(job.id)
   }
 }
 return [...groups].map(([key,set])=>({key,count:set.size})).sort((a,b)=>b.count-a.count).slice(0,4)
}
export async function watchDevice(args,query=watchQuery,remember=async()=>{}){
 const spec=watchSpec(args.spec),w={...baseline(spec,[]),seen:ids(args.seen),muted:ids(args.muted).slice(-128)}
 w.unread=ids(args.unread).filter(id=>w.seen.includes(id)&&!w.muted.includes(id)).slice(-128)
 w.follow=followKeys(args.follow,w.unread)
 if(args.op==="save")return {watch:{...w,unread:[],follow:[]}}
 if(args.op==="revise"){
   const c=args.changes?.criteria||{},a=args.changes||{}
   const next=watchSpec({...spec,precise:a.precise===true,related:a.related===true,radius:a.radius,
     criteria:{...spec.criteria,currentPay:c.currentPay,floor:c.floor,unit:c.unit,years:c.years,education:c.education,capabilities:c.capabilities}})
   const result=await query(next)
   const watch={...baseline(next,result.jobs),muted:w.muted,partial:!!result.partial}
   const matches=result.jobs.filter(j=>!watch.muted.includes(j.id)&&eligible(j,next,watch.checked))
   const otherCount=next.precise?result.jobs.filter(j=>!watch.muted.includes(j.id)&&eligible(j,next,watch.checked,true)&&!priority(j,next)).length:0
   await remember(matches,next)
   return {watch,jobs:matches.map(summarize),otherCount,checks:questionsFor(watch,result.jobs)}
 }
 // Probe a single adjacent option without writing a new baseline, changing
 // the watch, or counting the extra openings as discoveries.
 if(args.op==="compare"){
   const option=comparisons(spec).find(item=>item.key===args.option)
   if(!option)fail(400,"Choose an available comparison.")
   const next=watchSpec({...spec,...option.change})
   const {jobs,partial}=await query(next)
   const now=Date.now()
   const extra=jobs.filter(j=>!w.muted.includes(j.id)&&eligible(j,next,now)&&!eligible(j,spec,now))
   await remember(extra,next)
   return {option:option.key,jobs:extra.map(summarize),partial:!!partial}
 }
 if(args.op==="explore"){
   const {jobs}=await query(spec,{state:w})
   const now=Date.now()
   const visible=jobs.filter(j=>!w.muted.includes(j.id)&&eligible(j,spec,now,true))
   await remember(visible,spec)
   return {jobs:visible.map(summarize)}
 }
 if(args.op!=="check")fail(400,"Choose a saved search.")
 const result=await query(spec,{state:w})
 const watch=advance({...w,days:args.days},result)
 const matches=result.jobs.filter(j=>!watch.muted.includes(j.id)&&eligible(j,spec,watch.checked))
 await remember(matches,spec)
 const otherCount=spec.precise?result.jobs.filter(j=>!watch.muted.includes(j.id)&&eligible(j,spec,watch.checked,true)&&!priority(j,spec)).length:0
 return {watch,jobs:matches.map(summarize),otherCount,checks:questionsFor(watch,result.jobs)}
}
