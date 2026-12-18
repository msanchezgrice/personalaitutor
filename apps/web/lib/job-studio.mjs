import {importPosting} from "../../../prototypes/career-search/import-posting.mjs"
import {watchDevice,refreshDue,watchQuery,nextSweep} from "../../../prototypes/career-search/watch.mjs"
import {boardSources,inventory,unpack} from "../../../prototypes/career-search/catalog.mjs"
import {buildDirectory} from "../../../prototypes/career-search/directory.mjs"
import {collectFederal} from "../../../prototypes/career-search/federal.mjs"
import {useBoards,publicDirectory} from "../../../prototypes/career-search/jobs.mjs"
import {dispatchReminders,mailEnabled,preference,notificationDelta} from "../../../prototypes/career-search/reminders.mjs"
import {randomUUID} from 'node:crypto'
import {createPassClient,liveOrigin} from './job-search-pass.mjs'
import {firstOpenings,mergeOpenings,makeSearch,pastedJob,verifyJob,clean,fail,digest,locate,data,marketFor,benchmarkFor,summarize} from '../../../prototypes/career-search/jobs.mjs'
import {readResume} from '../../../prototypes/career-search/resume.mjs'
import {routeId} from "../../../prototypes/career-search/paths.mjs"
import {attachChecks} from "../../../prototypes/career-search/availability.mjs"
import {earlyOpening,compareJobs,routeCriteria} from '../../../prototypes/career-search/matching.mjs'
import {facts,checkFitBatch,compose,matchRole} from '../../../prototypes/career-search/writer.mjs'

const search=makeSearch({token:process.env.JOB_SEARCH_TREG_TOKEN||process.env.TREG_TOKEN,dedicated:!!process.env.JOB_SEARCH_TREG_TOKEN,supplementToken:process.env.TREG_TOKEN,maxRecords:Infinity})
const ai={key:process.env.OPENAI_API_KEY,model:"gpt-5.4-mini"}
const billing=()=>createPassClient({origin:liveOrigin})
const view=r=>r.draft && ({...r.draft,stage:r.stage||"draft",...(r.edited?{edit:r.edited}:{})})
async function run(promise){
 const {data,error}=await promise
 if(error){console.error("job studio",error.code);fail(503,"We couldn’t load your applications. Please try again.")}
 return data
}
export async function studio(db,action,args,{userId,guest,ip,live,mail=null,progress}){
 const owner=digest(userId?"account:"+userId:"guest:"+guest)
 const previousOwner=userId&&guest?digest("guest:"+guest):null
 const items=()=>db.from("job_studio_items")
 const mine=()=>items().select("draft,stage,edited").eq("owner",owner).not("draft","is",null).order("written",{ascending:false})
 const expiry=async()=>userId&&live?await billing().expiry(owner):null
 const cap={extract:24,paste:24,watch:32,jobs:40,draft:12,fit:32,check:35,checkout:10,confirm:12,"read-resume":10,save:60,stage:60,status:160,locate:100}[action]
 if(!Number.isInteger(cap))fail(404,"Unknown action.")
 const limit=async(k,n)=>{
   if(!await run(db.rpc("job_studio_take",{k,cap:n})))fail(429,"Please pause and try again in a little while.")
 }
 await Promise.all([limit(action+":"+digest(ip),cap),...(["extract","watch","jobs","draft","fit","check","checkout"].includes(action)?[limit("global:"+action,cap*12)]:[])])
 if(previousOwner)await run(db.rpc("job_studio_link",{guest:previousOwner,member:owner}))
 const watchCloud=enabled()&&!!userId
 if(["jobs","check","watch","draft","checkout"].includes(action))await loadBoards(db).catch(()=>{})
 if(action==="watch"){
   if(args.op==="mail"){
     if(!watchCloud||!mailEnabled()||!mail)fail(403,"Job emails are unavailable.")
     return preference(db,args,userId,mail)
   }
   // Keep the original employer record for verification and drafting, scoped to
   // the person opening the alert. Scheduled checks only store counts and IDs.
   const remember=async(jobs,{title,location,radius,transition})=>{
     const query={title,location,radius,transition,entry:true,page:1}
     const rows=jobs.map(j=>({owner,job:j.id,listing:{query,...j},checked:new Date().toISOString()}))
     if(rows.length)await run(items().upsert(rows,{onConflict:"owner,job"}))
   }
   return watchCloud?watchAction(db,owner,args,remember):watchDevice(args,undefined,remember)
 }
 if(action==="status"){
   const [stored,until]=await Promise.all([run(mine()),expiry()])
   const watches=watchCloud?(await run(db.from("job_studio_watches").select("state").eq("owner",owner))).map(r=>visible(r.state)):[]
   const mailAvailable=!!(watchCloud&&mailEnabled()&&mail)
   const subscribed=mailAvailable&&watches.length>0&&!!await run(db.from("job_studio_reminders").select("owner").eq("owner",owner).maybeSingle())
   return {watches,watchCloud,accountSearches:enabled(),watchMail:{available:mailAvailable,subscribed},drafts:stored.map(view),expiry:until,account:!!userId,canLogin:true,owner,previousOwner}
 }
 if(action==="extract")return importPosting(args.input,{ai})
 if(action==="paste"){
   const job=pastedJob(args)
   await run(items().upsert({owner,job:job.id,listing:job,checked:new Date().toISOString()},{onConflict:"owner,job",ignoreDuplicates:true}))
   return {job:summarize(job)}
 }
 if(action==="read-resume")return readResume(args)
 if(action==="locate"){
    const place=locate(args.location)
    const market=await marketFor(args.code,place,data("map"))
    return {place:place.label,market,reference:benchmarkFor(market,args)}
  }
 if(action==="jobs"){
   const query={title:clean(args.title,92),location:clean(args.location,80),radius:Number(args.radius||25),page:args.page||1,entry:args.entry===true,transition:args.entry===true?routeId(args.transition):""}
   if(query.title.length<2)fail(400,"Enter a job title.")
   const prefs=args.criteria||{}
   if(![5,10,15,20,25,35,50,100].includes(query.radius)||!Number.isInteger(query.page)||query.page<1||query.page>8)fail(400,"Check search radius and page.")
   const place=locate(query.location)
   const market=prefs.currentPay?null:marketFor(prefs.code,place,data("map")).catch(()=>null)
   const criteria={history:clean(prefs.history,2100),limits:clean(prefs.limits,320),office:prefs.office===true,
     years:prefs.years??"",education:prefs.education??"",floor:prefs.floor,currentPay:prefs.currentPay,unit:prefs.unit,...routeCriteria(query,prefs)}
   const options={...query,reach:!query.entry&&args.reach===true,currentTitle:args.currentTitle,compare:args.compare===true,
      reverse:args.reverse===true,focused:args.focused===true,autoRelated:args.autoRelated===true,onlyTarget:args.onlyTarget===true,strictRadius:args.strictRadius===true,refresh:args.refresh===true}
   const shown=new Set()
   const emit=job=>{
     const key=[job.company,job.title].join("|").toLowerCase()
     if(!progress||shown.size>=4||shown.has(key))return
     const card=earlyOpening(job,options,criteria)
     if(card){shown.add(key);progress(card)}
   }
   // Start the title lookup, local employer checks and wage lookup together.
   // The callback belongs only to this request. Never cache a user's screening.
   const started=new Set()
   const announce=async jobs=>{
     for(const j of jobs)if(j.availability)emit(j)
     const pending=[]
     for(const j of jobs){
       if(started.size>=(options.focused?16:6))break
       if(!j.availability&&j.url&&!started.has(j.url)){
         started.add(j.url)
         pending.push({...j})
       }
     }
     await attachChecks(pending,false,emit,undefined,options.focused?12:3)
   }
   const lookup=async (track,refresh)=>{
     const main=track.page===1&&track.title===query.title&&!track.discovery
     const partial=main&&progress?announce:undefined
     const found=search(track,refresh,[],false,partial)
     if(!main)return found
     const indexed=firstOpenings(query,emit)
     const [raw,direct]=await Promise.allSettled([found.then(res=>{
        if(progress)res.jobs.forEach(emit)
        return res
     }),indexed])
     if(!direct.value?.length){
       if(!raw.value)throw raw.reason
       return raw.value
     }
     const base=raw.value||{place:place.label,queries:[query.title],more:false,partial:true,national:"unavailable",sources:[],jobs:[]}
     return {...base,requireLive:true,jobs:mergeOpenings([...direct.value,...base.jobs]),
       sources:[...new Set([...base.sources,...direct.value.map(j=>j.source)])]}
   }
   // The focused flow shows openings, not qualification claims. Keep the
   // full employer, hard-constraint and pay screens. Compare experience
   // against the chosen posting on the detail screen, off the search path.
   const judge=options.focused&&!options.compare&&!options.entry?undefined:(jobs,p)=>checkFitBatch(jobs,p,ai)
   const result=await compareJobs(lookup,options,criteria,judge,async()=>{
     const info=await market
     return info?benchmarkFor(info,prefs):null
   })
   const rows=result.jobs.map(j=>({owner,job:j.id,listing:{query,...j},checked:new Date().toISOString()}))
   if(rows.length)await run(items().upsert(rows,{onConflict:"owner,job"}))
   return {...result,jobs:result.jobs.map(summarize)}
 }
 if(action==="confirm"){
   if(!live||!userId)fail(403,"Sign in to confirm your pass.")
   const job=await billing().confirm(clean(args.checkout,188),owner)
   return {job,expiry:await expiry()}
 }
 const id=clean(args.id,60)
 if(!/^[0-9a-f]{32}$/.test(id))fail(400,"Choose a job first.")
 const onItem=q=>q.eq("owner",owner).eq("job",id)
 const row=await run(onItem(items().select("*")).maybeSingle())
 if(!row)fail(404,"Search for this opening again.")
 const job=row.listing
 const check=async()=>{
   const current=await verifyJob(job,search)
   if(!current||current.desc!==job.desc||JSON.stringify(current.pay)!==JSON.stringify(job.pay))fail(409,"This posting changed or is no longer in the results. Refresh the search before continuing.")
   return {...job,availability:current.availability}
 }
 if(action==="fit")return {analysis:await matchRole(job,facts(args.profile),ai)}
 if(action==="check")return {job:summarize(await check())}
 if(action==="checkout"){
   if(!userId||!live)fail(403,"Sign in to continue to checkout.")
   if(row.draft||!(await run(mine().limit(1))).length||await expiry())fail(409,"This draft does not need a new pass.")
   const confirmed=await check()
   if(!confirmed.pasted&&confirmed.availability?.status!=="open")fail(409,"We couldn’t verify this opening, so we paused checkout. Choose a confirmed opening or refresh your search.")
   return {url:await billing().checkout(owner,id)}
 }
 if(action==="draft"){
   if(row.draft&&!args.revise)return {draft:view(row)}
   const profile=facts(args.profile),ticket=randomUUID()
   const permission=await run(db.rpc("job_studio_claim",{who:owner,post:id,ticket}))
   if(permission==="pass")return {gate:true,connected:live}
   if(permission!=="ok")fail(409,"Please wait for the current draft to finish.")
   try{
     if(Date.now()-Date.parse(row.checked)>8*60000)await check()
     const draft={job:summarize(job),...await compose(job,profile,ai)}
     const result=await run(onItem(items().update({draft,edited:null,written:new Date().toISOString(),lease:null,until_at:null})).eq("lease",ticket).select("draft,stage,edited").single())
     return {draft:view(result),created:!row.draft}
   }catch(e){
     await onItem(items().update({lease:null,until_at:null})).eq("lease",ticket)
     throw e
   }
 }
 if(!row.draft)fail(404,"Choose a saved application.")
 let patch
 if(action==="stage"&&["draft","started","applied"].includes(args.stage))patch={stage:args.stage}
 if(action==="save"){
   const resume=String(args.resume||"").trim().slice(0,2400),letter=String(args.letter||"").trim().slice(0,3200)
   if(!resume||!letter)fail(400,"Keep at least one résumé line and your letter.")
   patch={edited:{resume,letter}}
 }
 if(!patch)fail(400,"Check your changes.")
 return {draft:view(await run(onItem(items().update(patch)).select("draft,stage,edited").single()))}
}

let cacheTime=0
const enabled=()=>process.env.JOB_SEARCH_ALERTS==="enabled"
async function loadBoards(db,force=false){
 if(!enabled()||!force&&Date.now()-cacheTime<900000)return
 const boards=await run(db.from("job_studio_boards").select("board"))
 useBoards(boards.map(r=>r.board))
 cacheTime=Date.now()
}
const visible=({seen,...rest})=>rest
async function watchAction(db,owner,args,remember){
 const table=()=>db.from("job_studio_watches")
 const mine=()=>table().select("state,revision").eq("owner",owner)
 if(args.op==="save"){
   const {watch}=await watchDevice(args)
   const prev=await run(mine())
   const same=prev.find(r=>r.state.id===watch.id)
   if(same)return {watch:visible(same.state)}
   if(prev.length>=5)fail(409,"Remove a saved search before adding another.")
   await run(table().insert({owner,id:watch.id,state:watch,due_at:new Date(Date.now()+86400000).toISOString()}))
   return {watch:visible(watch)}
 }
 const id=clean(args.id,32)
 const row=await run(mine().eq("id",id).maybeSingle())
 if(!row)fail(404,"This search is no longer saved. Reload the page.")
 const own=q=>q.eq("owner",owner).eq("id",id)
 if(args.op==="delete"){await run(own(table().delete()));return {removed:true}}
 let state=row.state,jobs,otherCount,checks
 if(["explore","compare"].includes(args.op)&&!state.paused)return watchDevice({...state,op:args.op,option:args.option},undefined,remember)
 if(args.op==="revise"&&!state.paused){
   const out=await watchDevice({...state,op:"revise",changes:args.changes},undefined,remember)
   if(out.watch.id!==id&&(await run(mine().eq("id",out.watch.id).maybeSingle())))fail(409,"You already have a saved search with these settings.")
   state=out.watch;jobs=out.jobs;otherCount=out.otherCount;checks=out.checks
 }
 else if(args.op==="pause")state={...state,paused:!!args.paused}
 else if(args.op==="read")state={...state,unread:[],follow:[]}
 else if(args.op==="hide"&&!state.paused&&/^[a-f0-9]{32}$/.test(args.jobId)){
   // Optional leads are saved as viewable items but were never alerts.
   if(!state.seen.includes(args.jobId)){
     const known=await run(db.from("job_studio_items").select("job").eq("owner",owner).eq("job",args.jobId).maybeSingle())
     if(!known)fail(404,"This job is no longer available to review.")
   }
   state={...state,muted:[...new Set([...(state.muted||[]),args.jobId])].slice(-128),unread:state.unread.filter(id=>id!==args.jobId)}
 }
 else if(args.op==="check"&&!state.paused){
   const out=await watchDevice({...state,op:"check"},undefined,remember)
   state=out.watch;jobs=out.jobs;otherCount=out.otherCount;checks=out.checks
 }else fail(409,"Resume your search to see new jobs.")
 const due_at=state.paused?null:new Date(state.checked+86400000).toISOString()
 const updates=await run(own(table().update({id:state.id,state,revision:row.revision+1,due_at})).eq("revision",row.revision).select("id"))
 if(!updates.length)fail(409,"This search changed. Reload to see the latest results.")
 return {watch:visible(state),jobs,otherCount,checks}
}
export async function updateSearches(db,mail=null){
 if(!enabled())return {enabled:false}
 const start=Date.now(),limited=new Set()
 // Rotate through the configured boards daily. A failed fetch cannot retire a board.
 const idx=Math.floor(start/3600000)%24
 const slice=boardSources.filter((_,n)=>n%24===idx)
 let refreshed=0
 for(const {provider,slug} of slice){
   try{
    const raw=await inventory(provider,slug,limited)
    const record=unpack(provider,slug,raw)
    const board=buildDirectory([record])[0]||{provider,slug,name:record.name,jobs:[]}
    await run(db.from("job_studio_boards").upsert({source:provider+":"+slug,board,refreshed:new Date().toISOString()}))
    refreshed++
   }catch{continue}
 }
 await loadBoards(db,true)
 // The federal bulk feed is shared across searches. Refresh at most once
 // per day after the previous complete snapshot. A failed page cannot
 // clear the index. The next hourly worker will retry.
 let publicIndex="current"
 const prior=publicDirectory()
 if(prior.asOf<new Date(start).toISOString().slice(0,10)&&Date.now()-start<95000){
   try{
     const board=await collectFederal({now:start,previous:prior})
     await run(db.from("job_studio_boards").upsert({source:"usajobs:public",board,refreshed:new Date().toISOString()}))
     await loadBoards(db,true)
     publicIndex="updated"
   }catch{publicIndex="incomplete"}
 }
 const rows=await run(db.rpc("job_studio_watch_batch"))
 const result=await refreshDue(rows,async (spec,row)=>{
   if(Date.now()-start>210000)throw Error("Retry next hour")
   return watchQuery(spec,row)
 },async({owner,id,revision,state:before},state)=>{
    const due_at=nextSweep(start,state.failed)
    const delta=mailEnabled()&&mail?notificationDelta(before,state):{}
    const updated=await run(db.from("job_studio_watches").update({state,...delta,due_at,revision:revision+1})
       .eq("owner",owner).eq("id",id).eq("revision",revision).select("id"))
    return updated.length>0
 })
 const reminders=mailEnabled()&&mail&&Date.now()-start<245000?
   await dispatchReminders(db,mail).catch(()=>({available:false})):{enabled:false}
 return {...result,refreshed,publicIndex,boardsDue:slice.length,reminders}
}
