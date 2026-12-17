import test from 'node:test'
import assert from 'node:assert/strict'
import {inventory} from '../catalog.mjs'
import * as directory from '../directory.mjs'
import {locate} from '../jobs.mjs'
const day=86400000
const now=Date.parse('2026-12-16T17:00:00Z')
const recent=n=>new Date(now-n*day).toISOString()
test("a second page of US postings is included once even if the board shifts between reads",async()=>{
 const reads=[]
 const load=async url=>{
  const offset=Number(new URL(url).searchParams.get("offset"))
  reads.push(offset)
  return Response.json({totalFound:104,content:Array.from({length:offset===0?100:4},(_,i)=>({id:offset?99+i:i,releasedDate:recent(2)}))})
 }
 const got=await inventory("smart","CityOfNewYork",new Set(),load,now)
 assert.equal(got.length,103)
 assert.deepEqual(reads,[0,100])
})
test("an incomplete response must not wipe a previous board and throttling must stop subsequent requests",async()=>{
 const limit=new Set()
 const fetchPage=async url=>new URL(url).searchParams.get("offset")==="100"?new Response(null,{status:429}):Response.json({totalFound:101,content:Array.from({length:100},(_,id)=>({id,releasedDate:recent(0)}))})
 await assert.rejects(inventory("smart","CityOfNewYork",limit,fetchPage,now))
 assert.equal(limit.has("smart"),true)
})
test("repeated checks explore past the first page while keeping the strongest local lead",()=>{
 const boards=Array.from({length:30},(_,i)=>({provider:"greenhouse",slug:"b"+i,name:"Company "+i,jobs:[[String(12000+i),"Customer Service Representative","Chicago, IL",recent(1)]]}))
 const visited=new Set()
 assert.equal(typeof directory.dailySelection,'function')
 for(let n=0;n<7;n++){
   const group=directory.dailySelection(boards,locate("Chicago, IL"),25,["Customer service"],now+n*day)
   assert.ok(group.some(x=>x.id==="12000"));assert.ok(group.length<=12)
   group.forEach(x=>visited.add(x.id))
 }
 assert.equal(visited.size,30)
})

import engine from '../web/engine.js'
import {data} from '../jobs.mjs'
import {watchSpec,watchKey,advance,baseline,watchDevice,refreshDue} from '../watch.mjs'
const e=engine(data("map"))
const plan=(role,history,key="custom")=>e.movePlan({key,role,history,options:[role]})
test("a technical systems engineer gets an infrastructure path, not industrial logistics",()=>{
 const steps=plan("Systems engineer","I train staff on technical support and resolve network problems.")
 assert.equal(steps[1].title,"Network Engineer")
 assert.match(steps[1].brief,/weekend/)
})
test("cloud engineering, clinical education and security work stay in their field",()=>{
 assert.equal(plan("Cloud infrastructure engineer","Azure, Linux and DevOps")[1].title,"Platform Engineer")
 assert.equal(plan("Clinical nurse educator","Registered nursing, staff education and training")[2].title,"Clinical Education Manager")
 assert.equal(plan("Security analyst in transition","Cloud security and Cisco")[0].title,"Information Security Analyst")
})
test("an office assistant without clinical experience gets a relevant project",()=>{
 const steps=plan("Administrative assistant","Account invoices and Excel","admin")
 assert.match(steps[1].brief,/invoice/i)
 assert.doesNotMatch(steps[1].brief,/patient/i)
})
test("role-specific qualifications come only from intentional choices",()=>{
 assert.equal(typeof e.qualifications,"function")
 const choices=e.qualifications("Warehouse worker","I use an RF scanner")
 assert.ok(choices.some(x=>x.id==="dispatch"))
 assert.ok(!e.qualifications("Product Manager","Launching new products").some(x=>x.id==="dispatch"))
 const f=e.confirmed(["dispatch","dispatch","email","amazing","other"])
 assert.equal(f.length,1)
 assert.match(f[0].fact,/pickup/)
})
test("uncertain sample histories must be clarified before giving personalized advice",()=>{
 assert.equal(typeof e.needsContext,"function")
 assert.ok(e.needsContext("Project manager example","Unchanged example text only. Personal background unavailable."))
 assert.ok(e.needsContext("Sushi chef or marketing lead","A chef title conflicts with a pasted marketing example."))
 assert.ok(!e.needsContext("Chef","I supervise four cooks and order supplies."))
})
const q={title:"Bank Teller",location:"Chicago, IL",radius:25,transition:"bank",criteria:{unit:"hour",currentPay:16,floor:18,years:0,capabilities:["payments","payroll","<script>","payments"]}}
const job=(n,patch={})=>({id:String(n).padStart(32,"0"),title:"Personal banker",company:"Acme",location:"Chicago, IL",url:"https://example.org/jobs/"+n,distance:2,date:recent(0),listed:true,pay:[20,24,"hour"],kind:"Full time",availability:{status:"open",at:now},screen:{gaps:[],advertised:true,questions:[]},...patch})
test("zero experience stays zero and saved searches keep only selected qualification IDs",()=>{
 const w=watchSpec(q)
 assert.equal(w.criteria.years,0)
 assert.deepEqual(w.criteria.capabilities,["payments","payroll"])
 assert.notEqual(watchKey(q),watchKey({...q,criteria:{...q.criteria,capabilities:[]}}))
 assert.equal(watchKey(q),watchKey(w))
})
test("saved pay is an explicit rate or unknown, never a market estimate or a silently ignored typo",()=>{
 const s=c=>watchSpec({...q,criteria:c}).criteria
 assert.equal(s({market:{hour:[21,30,40]}}).currentPay,null)
 assert.throws(()=>s({unit:"hour",floor:-2}))
 assert.throws(()=>s({unit:"week",currentPay:860}))
 assert.throws(()=>s({unit:"hour",currentPay:65000}))
})
test("an ineligible job can surface after its starting rate changes without a duplicate alert",()=>{
 const w=baseline(q,[job(3,{pay:[13,16,"hour"]})],now)
 const newWatch=advance(w,{jobs:[job(3)]},now+1)
 assert.deepEqual(newWatch.unread,[job(3).id])
 const later=advance({...newWatch,unread:[]},{jobs:[job(3)]},now+2)
 assert.equal(later.unread.length,0)
})
test("the watch keeps one daily record for seven days and does not retain job text, links or private notes",()=>{
 let w=baseline(q,[],now)
 for(let n=0;n<9;n++){
   let t=now+n*day
   const j=job(n,{availability:{at:t,status:"open"},desc:"INTERNAL DATA",screen:{advertised:true,questions:[{key:"diploma",question:"Have you finished high school?"}]}})
   w=advance(w,{jobs:[j]},t)
   w=advance(w,{jobs:[j]},t+1000)
 }
 assert.equal(w.days?.length,7)
 assert.equal(w.days.at(-1).added,1)
 assert.equal(w.days.at(-1).review,1)
 assert.doesNotMatch(JSON.stringify(w),/INTERNAL DATA|https?:|Acme|finished high/)
})
test("explicit mismatches are suppressed across return visits even with a broader search",()=>{
 const first=baseline({...q,related:true},[],now)
 const w=advance({...first,muted:[job(7).id]},{jobs:[job(7),job(3)]},now)
 assert.deepEqual(w.unread,[job(3).id])
})
test("unknown pay and unconfirmed fit are never qualified alerts",()=>{
 const w=baseline({...q,criteria:{unit:"hour"}},[],now)
 const x=advance(w,{jobs:[job(2,{listed:false,pay:[],screen:{advertised:false}}),job(3)]},now)
 assert.equal(x.days?.[0].review,2)
 assert.equal(x.days[0].supported,0)
})
test("an outage is visible and never erases earlier alerts or reports a measured zero",async()=>{
 let state=advance(baseline(q,[],now),{jobs:[job(1)]},now)
 await refreshDue([{state}],async()=>{throw Error("offline")},async(r,x)=>{state=x},()=>now+day)
 assert.deepEqual(state.unread,[job(1).id])
 assert.equal(state.days?.at(-1)?.status,"failed")
 assert.equal(state.days.at(-1).active,null)
})


test("a newly found job becomes available to the application editor, while rejected jobs stay out",async()=>{
 const saved=baseline(q,[])
 const n=Date.now()
 const item=x=>job(x,{date:new Date(n).toISOString(),availability:{status:"open",at:n},employerText:"Full posting"})
 let remembered=[]
 const {jobs}=await watchDevice({...saved,op:"check"},async()=>({jobs:[item(1),{...item(2),distance:29}]}),async js=>{remembered=js})
 assert.deepEqual(remembered.map(j=>j.id),[job(1).id])
 assert.equal(remembered[0].employerText,"Full posting")
 assert.ok(!jobs[0].employerText)
})
test("browser checks sanitize daily activity and keep earlier counts",async()=>{
 const n=Date.now(),d=new Date(n-day).toISOString().slice(0,10)
 const {watch}=await watchDevice({...baseline(q,[]),days:[{date:d,added:1,supported:0,review:1,status:"ok",active:1,email:"private"}],op:"check"},async()=>({jobs:[]}))
 assert.equal(watch.days.length,2)
 assert.equal(watch.days[0].added,1)
 assert.doesNotMatch(JSON.stringify(watch),/private/)
})


import fs from "node:fs"
import vm from "node:vm"
const read=f=>fs.readFileSync(new URL("../web/"+f,import.meta.url),"utf8")
const source=[read("shell.html").split("<script>")[2],read("engine.js"),...["intake","application","flow"].map(f=>read(f+".js"))].join("\n")
function render(expression){
 const ctx=vm.createContext({DB:data("map"),document:{addEventListener(){}}})
 return vm.runInContext(source+'\nObject.assign(s,{key:"warehouse",role:"Warehouse worker",detail:"I checked orders.",goal:1,step:"work"});\n'+expression,ctx)
}
test("optional background specifics change the application only when selected",()=>{
 const text=render("work()")
 assert.match(text,/Scheduling pickups/)
 assert.doesNotMatch(render('applicant().items.join(" ")'),/pickup/)
 assert.match(render('s.capabilities=["dispatch"];applicant().items.join(" ")'),/pickup/)
 assert.match(render('s.capabilities=["dispatch"];pathMap()'),/Scheduling pickups/)
})
test("a saved search reports seven days of activity, review items and the link back into drafting",()=>{
 const w=advance(baseline(q,[],now),{jobs:[job(1)]},now)
 const h=render('watchList='+JSON.stringify([w])+';watchResults[watchList[0].id]='+JSON.stringify([job(1)])+';watches()')
 assert.match(h,/Last 7 days/)
 assert.match(h,/Prepare application/)
 assert.match(h,/Check requirements/)
})
test("returning visitors can provide experience for a job without a résumé",()=>{
 const h=render('s.role="";s.detail="";s.job='+JSON.stringify(job(1))+';watchProfile()')
 assert.match(h,/Personal banker/)
 assert.match(h,/id="role"/)
 assert.match(h,/id="detail"/)
})
test("a confirmed mismatch never reappears merely because a search is saved",async()=>{
 const saved=await watchDevice({op:"save",spec:q,muted:[job(1).id,"private"]})
 assert.deepEqual(saved.watch.muted,[job(1).id])
})

test("typing a role on a returning application does not require the onboarding typeahead",()=>{
 let input
 const ctx=vm.createContext({DB:data("map"),document:{querySelector:()=>null,addEventListener:(k,fn)=>{if(k==="input")input=fn}}})
 const events=read("events.js")
 vm.runInContext(source+"\n"+events.slice(0,events.indexOf('document.addEventListener("click"'))+'\ns.step="watchProfile"',ctx)
 assert.equal(typeof input,"function")
 assert.doesNotThrow(()=>input({target:{id:"role",value:"Receptionist",dataset:{}}}))
})
test("the alert makes one opening singular and explains why a different occupation appears",()=>{
 const item=job(5,{title:"Pharmacy Technician",track:"skills",bridge:{skills:["Cash handling"]}})
 const w=advance(baseline({...q,related:true},[],now),{jobs:[item]},now)
 const h=render('watchList='+JSON.stringify([w])+';watchResults[watchList[0].id]='+JSON.stringify([item])+';watches()')
 assert.match(h,/1 opening to review/)
 assert.match(h,/uses your experience/i)
})
test("confirmations saved in a focused search stay visible on return even without a role",()=>{
 const h=render('s.role="";s.detail="";s.capabilities=["payments"];s.job='+JSON.stringify(job(1))+';watchProfile()')
 assert.match(h,/Processing payments/)
})

test("replay follows the real alert state across seven checks, including a failed check and a closure",async()=>{
 const {replayWeek}=await import("../replay-watch.mjs")
 const date=n=>now+n*day
 const open=(n,id)=>job(id,{availability:{status:"open",at:date(n)},date:new Date(date(n)).toISOString()})
 const scans=[[open(0,1)],[open(1,1),open(1,2)],null,[open(3,2)],[],[open(5,2)],[open(6,3)],[open(7,3)]]
 const report=await replayWeek(q,scans.map((jobs,i)=>({now:date(i),result:jobs?{jobs}:null})))
 assert.deepEqual(report.initial,[job(1).id])
 assert.deepEqual(report.days.map(x=>x.found?.length??null),[1,null,0,0,0,1,0])
 assert.deepEqual(report.days[1].unread,[job(2).id])
 assert.deepEqual(report.days[3].unread,[])
 assert.equal(report.days[1].active,null)
 assert.deepEqual(report.days[6].unread,[job(3).id])
 assert.doesNotMatch(JSON.stringify(report),/Acme|https:|Chicago/)
 await assert.rejects(replayWeek(q,[]))
 await assert.rejects(replayWeek(q,scans.map(jobs=>({now,result:{jobs:jobs||[]}}))))
})

test("priority alerts separate adjacent leads until the posting gives a concrete reason to switch",async()=>{
 const n=Date.now(),spec={...q,criteria:{},precise:true,related:true}
 const side=(id,extra={})=>job(id,{track:"skills",title:"Customer service associate",date:new Date(n).toISOString(),availability:{status:"open",at:n},bridge:{skills:["Customer service"]},...extra})
 const jobs=[side(1),side(2,{screen:{advertised:true,access:{kind:"paid",quote:"Paid training provided"}}}),
   side(3,{title:"Bank Teller",listed:false,pay:[]}),side(4,{title:"Teller"}),
   side(5,{title:"Teller",screen:{advertised:true,questions:[{key:"clearance"}]}})]
 const {watch,jobs:matches,otherCount}=await watchDevice({spec,op:"check"},async()=>({jobs}))
 assert.deepEqual(matches.map(j=>j.id),[job(2).id,job(4).id])
 assert.equal(otherCount,3)
 assert.equal(watch.days.at(-1).review,2)
 assert.equal(watch.days.at(-1).supported,0)
 assert.notEqual(watchKey(spec),watchKey({...spec,precise:false}))
})
test("a related claim requires an employer quote and priority roles keep an actionable next step",()=>{
 const spec={...q,criteria:{},precise:true,related:true}
 const side=job(1,{track:"skills",title:"Customer success rep",screen:{advertised:true,access:{kind:"related"}}})
 const ordinary=job(2,{track:"skills",title:"Office Coordinator",bridge:{skills:["Customer service","Scheduling"]}})
 const qualified=job(3,{track:"skills",title:"Benefits Coordinator",screen:{advertised:true,experienceFit:true}})
 assert.deepEqual(advance(baseline(spec,[],now),{jobs:[side,ordinary,qualified]},now).unread,[qualified.id])
})
test("a priority search never promotes a hard conflict, even when the title is right",()=>{
 const spec={...q,criteria:{},precise:true}
 const jobs=[job(1,{screen:{advertised:true,minimumAge:true,questions:[{key:"weeklyHours"}]}}),job(2,{kind:"On site",employerText:"You must already hold an active TS/SCI clearance."})]
 assert.deepEqual(advance(baseline(spec,[],now),{jobs},now).unread,[job(1).id])
})
test("annual and hourly base pay in common employer wording retain an explicit unit",async()=>{
 const {startingRate}=await import("../posting.mjs")
 assert.deepEqual(startingRate("Starting from $15/Hour. On-site training available.")?.pay,[15,15,"hour"])
 assert.deepEqual(startingRate("Starting between: $12.20 - $16.53 / hour")?.pay,[12.2,16.53,"hour"])
 assert.deepEqual(startingRate("Annual base pay range is between $70,000 and $72,500.")?.pay,[70000,72500,"year"])
 for(const t of ["Starting from $17 per shift","Salary range minimum: $20.00","Up to $50,000 / year","Starting from $25/hour plus commission only","Salary: $25/hour after training"])assert.ok(!startingRate(t))
})

test("exploring held leads respects pay, hidden jobs and owner state without changing the saved search",async()=>{
 const spec={...q,precise:true,related:true}
 const n=Date.now()
 const state={...baseline(spec,[],n),muted:[job(2).id]}
 const any=(i,patch={})=>job(i,{date:new Date(n).toISOString(),availability:{status:"open",at:n},title:"Sales",...patch})
 const before=JSON.stringify(state)
 let stored
 const report=await watchDevice({...state,op:"explore"},async()=>({jobs:[any(1),any(2),any(3,{pay:[13,17,"hour"]})]}),async js=>{stored=js})
 assert.deepEqual(report.jobs.map(j=>j.id),[job(1).id])
 assert.equal(stored.length,1)
 assert.equal(report.watch,undefined)
 assert.equal(before,JSON.stringify(state))
})

test("editing pay and qualifications updates results without notifying twice or losing exclusions",async()=>{
 const n=Date.now(),w=baseline(q,[],n)
 const live=id=>job(id,{date:new Date(n).toISOString(),availability:{status:"open",at:n}})
 const saved={...w,muted:[job(3).id],seen:[job(1).id],unread:[job(1).id]}
 let active
 const newSpec={...q,criteria:{...q.criteria,years:"6",currentPay:"19",floor:"20",education:"2",capabilities:["payments","systems","phone-123"]}}
 const r=await watchDevice({...saved,op:"revise",changes:newSpec},async spec=>{
   assert.equal(spec.criteria.currentPay,19)
   assert.deepEqual(spec.criteria.capabilities,["payments","systems"])
   return {jobs:[live(1),live(2),live(3),{...live(4),pay:[18,25,"hour"]}]}
 },async jobs=>{active=jobs})
 assert.equal(r.watch.id,watchKey(newSpec))
 assert.deepEqual(r.jobs.map(j=>j.id),[live(1).id,live(2).id])
 assert.equal(active.length,2)
 assert.equal(r.watch.spec.criteria.years,6)
 assert.equal(r.watch.spec.criteria.education,"2")
 assert.deepEqual(r.watch.unread,[])
 assert.deepEqual(r.watch.muted,[job(3).id])
 assert.deepEqual(advance(r.watch,{jobs:active},n).unread,[])
 await assert.rejects(watchDevice({...saved,op:"revise",changes:{...newSpec,criteria:{floor:-1}}}))
})
test("a visitor can correct current pay and experience from the saved search",()=>{
 const w=baseline(q,[])
 const h=render('watchList='+JSON.stringify([w])+';watches()')
 assert.match(h,/Edit pay and experience/)
 for(const id of ["currentPay","floor","education","years","radius","unit"])assert.ok(h.includes('data-pref="'+id+'"'))
})
test("at least three independent skills can justify a related priority alert alongside a stated rate",()=>{
 const j=job(3,{title:"Freight clerk",track:"skills",bridge:{skills:["Orders & shipping","Excel","Recordkeeping"]}})
 const spec={...q,related:true,precise:true}
 assert.deepEqual(advance(baseline(spec,[],now),{jobs:[j]},now).unread,[j.id])
 assert.deepEqual(advance(baseline(spec,[],now),{jobs:[{...j,bridge:{skills:["Excel","Excel","Excel"]}}]},now).unread,[])
})
