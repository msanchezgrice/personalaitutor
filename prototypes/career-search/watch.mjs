import {inRoute} from "./paths.mjs"
import {locate,clean,titles,matchesTitle,digest,fail,makeSearch,summarize} from './jobs.mjs'
import {knownSkills,skillsFrom} from './reverse.mjs'
import {compareJobs,routeCriteria} from './matching.mjs'
const day=86400000
const number=(x,max=10000000)=>Number.isFinite(+x)&&+x>0&&+x<=max?+x:null
function role(s,optional=false){
 const v=clean(s,92)
 if(!v&&optional)return ""
 if(v.length<2||!/\p{L}/u.test(v)||/[@<>\n]|https?:|www\.|\d{5}/i.test(v))fail(400,"Use a job title only to save this search.")
 return v
}
export function watchSpec(q){
 const c=q.criteria||{},radius=Number(q.radius),place=locate(q.location)
 if(![5,10,15,25,35,50,100].includes(radius))fail(400,"Choose a search distance.")
 const {answers,transition,office,hours}=routeCriteria({...q,entry:true},c)
 return {title:role(q.title),related:q.related===true,currentTitle:q.related===true?role(q.currentTitle,true):"",location:place.label,radius,transition,
  skills:c.history?skillsFrom(c.history):knownSkills(q.skills),
  criteria:{floor:number(c.floor),currentPay:number(c.currentPay),unit:c.unit==="year"?"year":"hour",hours,office,answers,
    education:/^[0-5]$/.test(String(c.education))?String(c.education):"",years:number(c.years,80)??""}}
}
export const watchKey=q=>digest(JSON.stringify(watchSpec(q))).slice(0,32)
const ids=a=>Array.isArray(a)?[...new Set(a.filter(x=>typeof x==="string"&&/^[a-f0-9]{32}$/.test(x)))].slice(-512):[]
export function baseline(spec,jobs,now=Date.now()){
 return {id:watchKey(spec),spec:watchSpec(spec),seen:ids(jobs.map(j=>j.id)),unread:[],checked:now,paused:false}
}
function eligible(j,q,now){
 const {floor,currentPay,unit,hours}=q.criteria,s=j.screen
 if(!q.related&&!(q.transition?inRoute(q.transition,j.title):titles(q.title).some(t=>matchesTitle(t,j.title))))return false
 const date=Date.parse(j.date),distance=j.exactMiles??j.distance
 if(!Number.isFinite(date)||date<now-day*30||date>now+day||j.outside||s?.gaps?.length||j.rateNote||j.estimated)return false
 if(locate(q.location).city&&(!Number.isFinite(distance)||distance>q.radius||distance<0))return false
 if(j.availability?.status!=="open"||!(Math.abs(now-Number(j.availability.at))<day))return false
 if(hours==="full"&&/part.time|per diem|temporary|seasonal/i.test(j.kind)||hours==="part"&&!/part.time/i.test(j.kind))return false
 if(floor||currentPay)return !!(j.listed&&s?.advertised&&j.pay?.[2]===unit&&j.pay[0]>currentPay&&j.pay[0]>=floor)
 return true
}
export function advance(w,r,now=Date.now()){
 if(w.paused)return w
 const current=ids(r.jobs.filter(j=>eligible(j,w.spec,now)).map(j=>j.id))
 const keep=r.partial?w.unread.filter(id=>!r.jobs.some(j=>j.id===id&&!current.includes(id))):w.unread.filter(id=>current.includes(id))
 return {...w,unread:ids([...keep,...current.filter(id=>!w.seen.includes(id))]),seen:ids([...w.seen,...current]),checked:now,partial:!!r.partial,failed:false}
}
export async function refreshDue(rows,query,save){
 let failed=0,checked=0
 for(const row of rows){
   if(row.state.paused)continue
   let next
   try{next=advance(row.state,await query(row.state.spec,row))}
   catch{next={...row.state,failed:true}}
   try{if(await save(row,next)===false)continue;next.failed?failed++:checked++}catch{failed++}
 }
 return {checked,failed}
}
// Refresh public employer sources without consuming the paid search or writing quotas.
const direct=makeSearch({token:"",dedicated:true,directOnly:true})
export async function watchQuery(spec){
 const q=watchSpec(spec)
 const c={...q.criteria,...routeCriteria({...q,entry:true},q.criteria),savedSkills:q.skills}
 c.history=[c.history,...q.skills].join(". ")
 const result=await compareJobs(direct,{...q,entry:true,compare:true,reverse:true,strictRadius:true,refresh:true},c)
 if(!result.jobs.length&&!result.sources?.length&&result.partial)fail(503,"We couldn't refresh this search. Please try again later.")
 return result
}
export async function watchDevice(args,query=watchQuery){
 const spec=watchSpec(args.spec),w=baseline(spec,ids(args.seen).map(id=>({id})))
 if(args.op==="save")return {watch:w}
 if(args.op!=="check")fail(400,"Choose a saved search.")
 const result=await query(spec)
 const watch=advance({...w,unread:ids(args.unread).filter(id=>w.seen.includes(id))},result)
 const matches=result.jobs.filter(j=>eligible(j,spec,watch.checked)).map(summarize)
 return {watch,jobs:matches}
}
