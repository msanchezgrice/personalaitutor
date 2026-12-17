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

import {readEmployer,nearbyEmployerLinks} from "../employers.mjs"
const locationInfo={addressLocality:"El Paso",addressRegion:"TX",addressCountry:"",postalCode:"79902"}
const tenet="https://jobs.tenethealth.com/job/el-paso/patient-access-representative-ed/1127/102020306032"
const united="https://careers.unitedhealthgroup.com/job/el-paso/associate-patient-care-coordinator/34088/102020306032"
const healthcare="https://eodr.fa.us2.oraclecloud.com/hcmUI/CandidateExperience/en/sites/CX_2001/job/2603024645/apply/email"
const patientJob=(link,apply,address=locationInfo)=>readEmployer(link,
 '<script type="application/ld+json">'+JSON.stringify({"@type":"JobPosting",url:link,identifier:{value:"2603024645"},title:"Patient Access Representative",description:"Greet and register patients, update insurance details, and schedule appointments. Paid training. Starting wage $21 per hour.",jobLocation:[{address}],datePosted:new Date().toISOString()})+'</script><a href="'+apply+'">Apply</a>',
 locate("El Paso, TX"),25,"access")
test("patient access jobs require a requisition-specific Apply link, not a portal login",()=>{
 assert.equal(patientJob(tenet,healthcare)?.availability.status,"open")
 for(const href of [healthcare.replace("2603024645","123456"),healthcare.replace("eodr","other"),"https://uhg.taleo.net/careersection/10070/jobapply.ftl?job=2603024645"])
  assert.notEqual(patientJob(tenet,href)?.availability.status,"open")
 assert.equal(patientJob(united,"https://uhg.taleo.net/careersection/10070/jobapply.ftl?job=2603024645",{...locationInfo,addressCountry:"United States"})?.availability.status,"open")
 assert.notEqual(patientJob(united,"https://uhg.taleo.net/careersection/10070/mysubmissions.ftl",{...locationInfo,addressCountry:"United States"})?.availability.status,"open")
})
test("a missing country requires a matching US ZIP, city and state in this feed",()=>{
 assert.ok(patientJob(tenet,healthcare))
 for(const patch of [{postalCode:""},{postalCode:"60601"},{addressLocality:"Dallas"},{addressCountry:"Canada"},{addressRegion:"NM"}])
  assert.ok(!patientJob(tenet,healthcare,{...locationInfo,...patch}))
})
test("local patient support feeds do not promote clinical license-only jobs as a desk move",()=>{
 const p=locate("El Paso, TX")
 assert.deepEqual(nearbyEmployerLinks([tenet,united,tenet.replace('patient-access-representative-ed','rn-patient-access-supervisor'),united.replace('el-paso','houston')],p,25,"access"),[tenet,united])
})

test("unread leads from yesterday's rotation are rechecked without replacing today's discovery slots",async()=>{
 const title="Customer Service Representative",p=locate("Chicago, IL"),today=new Date().toISOString()
 const boards=Array.from({length:36},(_,n)=>({provider:"greenhouse",slug:"b"+n,name:"Company "+n,jobs:[[String(10000+n),title,p.label,today]]}))
 const labels=["Customer service"],daily=directory.dailySelection(boards,p,25,labels)
 const ref=directory.selectJobs(boards,p,25,labels).find(x=>!daily.some(r=>r.id===x.id))
 const load=async url=>{
   const [,slug,id]=url.match(/boards\/(b\d+)\/jobs\/(\d+)/),company_name="Company "+slug.slice(1)
   return Response.json({title,location:{name:p.label},id,company_name,absolute_url:"https://job-boards.greenhouse.io/"+slug+"/jobs/"+id,first_published:today,content:"Customer service calls. Starting wage $24 per hour."})
 }
 const j=await directory.readBoardJob(ref,p,25,load)
 assert.match(j.directoryKey,/^[a-f0-9]{32}$/)
 const result=await directory.directorySearch(boards,p,25,labels,[j.directoryKey,j.directoryKey,"private"],load)
 assert.equal(result.jobs.length,daily.length+1)
 assert.ok(result.jobs.some(r=>r.id===j.id))
 assert.deepEqual(result.rechecked,[j.directoryKey])
 const gone=await directory.directorySearch(boards,p,25,labels,[j.directoryKey],async url=>url.includes("/"+ref.id+"?")?new Response(null,{status:410}):load(url))
 assert.deepEqual(gone.rechecked,[j.directoryKey])
 assert.ok(!gone.jobs.some(r=>r.id===j.id))
 const uncertain=await directory.directorySearch(boards,p,25,labels,[j.directoryKey],async()=>{throw Error("offline")})
 assert.ok(uncertain.partial)
 assert.deepEqual(uncertain.rechecked,[])
})
test("unread alerts retain only a bounded lookup key and distinguish a closure from an outage",async()=>{
 const item=job(3,{indexed:true,directoryKey:"a".repeat(32),employerText:"Private description"})
 const w=advance(baseline(q,[],now),{jobs:[item]},now)
 assert.deepEqual(w.follow,[[item.id,item.directoryKey]])
 assert.ok(!JSON.stringify(w).includes("Private description"))
 assert.deepEqual(advance(w,{jobs:[],partial:true,rechecked:[]},now+day).unread,[item.id])
 assert.deepEqual(advance(w,{jobs:[],partial:true,rechecked:w.follow.map(x=>x[1])},now+day).unread,[])
 let sent
 const next=await watchDevice({...w,op:"check",follow:[...w.follow,[item.id,"private"],["bogus",item.directoryKey]]},async(_,row)=>{sent=row.state.follow;return {partial:true,jobs:[]}})
 assert.deepEqual(sent,w.follow)
 assert.deepEqual(next.watch.follow,w.follow)
 const hidden=advance({...w,muted:[item.id]},{jobs:[item]},now)
 assert.deepEqual(hidden.follow,[])
})


import {smartJob} from "../local.mjs"
import {evaluateJob} from "../matching.mjs"
import {followUps} from "../posting.mjs"
import {accessFor} from "../transfer.mjs"
const structured=(pay,desc="Customer service.",kind="Full-time")=>{
 const id="744000000000012",slug="NorthwesternMedicine",url="https://jobs.smartrecruiters.com/"+slug+"/"+id+"-patient-service"
 return smartJob(slug,{id,name:"Patient Service Representative",company:{name:"Northwestern Medicine"},
  location:{city:"Chicago",region:"IL",country:"US"},active:true,visibility:"PUBLIC",releasedDate:new Date().toISOString(),
  postingUrl:url,applyUrl:url+"/apply",typeOfEmployment:{label:kind},jobAd:{sections:{jobDescription:{text:desc}}},
  compensation:{currency:"USD",period:"HOURLY",min:19.02,max:26.63,...pay}
 },locate("Chicago, IL"),25)
}
test("explicit employer pay periods are preserved, including hourly ranges without a dollar sign in the text",()=>{
 const j=structured({})
 assert.deepEqual(j.pay,[19.02,26.63,"hour"])
 assert.match(j.kind,/full.time/i)
 assert.ok(evaluateJob(j,{currentPay:17,unit:"hour"}).raise)
 assert.deepEqual(structured({period:"YEARLY",min:44000,max:52000}).pay,[44000,52000,"year"])
 for(const bad of [{period:"YEARLY"},{min:0},{min:55},{min:"19.02"},{currency:"CAD"},{period:"MONTHLY",min:11000,max:16000},{period:null,min:38500,max:44000},{min:25,max:1800}]){
   assert.deepEqual(structured(bad).pay,[])
 }
 const clash=structured({},"Hourly pay range: $22–$25 per hour.")
 assert.deepEqual(clash.pay,[])
 assert.match(clash.rateNote,/differ/)
 assert.equal(evaluateJob(structured({},"Front desk","Part-time"),{currentPay:17,unit:"hour"}).raise,false)
})
test("full-time pay stays comparable when benefits also mention part-time colleagues",()=>{
 const row=job(1,{title:"Full-Time Store Associate",desc:"Position Type: Full-Time. Starting wage $19.50 per hour. Benefits offered to full-time and part-time employees may vary by state."})
 assert.ok(evaluateJob(row,{unit:"hour",currentPay:17}).raise)
 for(const desc of ["This position is part-time.","Both full-time and part-time positions available.","Part-time; full-time employees can receive benefits."])
  assert.equal(evaluateJob({...row,desc},{unit:"hour",currentPay:17}).raise,false)
})
test("a logistics posting separates knowledge required on day one from experience the employer prefers",()=>{
 const text="At least 2 years of experience in logistics or supply chain management is preferred. Knowledge of transportation regulations and customs requirements. Proficiency in Microsoft Office, especially Excel. Fluency in English is required."
 const qs=followUps({title:"Logistics Coordinator",employerText:text},{history:"I use Excel for inventory."})
 assert.ok(!qs.some(x=>x.key==="logistics"))
 assert.ok(qs.some(x=>x.key==="customs"&&/customs/i.test(x.question)))
 assert.ok(qs.some(x=>x.key==="english"))
 assert.ok(!followUps({employerText:"Knowledge of transportation regulations and customs requirements would be a plus."}).length)
})
test("employer-specific questions cover entry gates before general software skills",()=>{
 const questions=text=>followUps({employerText:text}).map(x=>x.key)
 assert.ok(questions("Experience and knowledge in banking, financial and credit services.").includes("banking"))
 assert.ok(questions("At least 1 year of computer-based work experience or education.").includes("computerYear"))
 assert.ok(questions("Must speak fluent English. Multiple languages strongly preferred.").includes("english"))
 assert.ok(questions("Proficient in English; French is preferred.").includes("english"))
 assert.ok(!questions("No experience in banking required.").includes("banking"))
 assert.ok(!questions("Fluency in English is preferred.").includes("english"))
})
test("a hospital that explicitly accepts zero customer service years is shown as an entry route, with its diploma check intact",()=>{
 const p={history:"Retail sales, customer assistance and product knowledge."}
 const j={title:"Patient Service Representative",availability:{status:"open"},employerText:"Required High school diploma or GED equivalent. Zero (0) to two (2) years’ experience in a customer service position. Preferred Bachelor’s degree. Previous experience in a healthcare setting."}
 const row=accessFor(j,p)
 assert.equal(row.kind,"exception")
 assert.match(row.quote,/customer service/)
 assert.deepEqual(followUps(j,p).map(x=>x.key),["diploma"])
 assert.ok(!accessFor({...j,employerText:"Zero to two years of experience in customer service preferred."},p))
 assert.ok(!accessFor({...j,employerText:"Minimum two years in healthcare billing required."},p))
})


test("seven modeled checks only revisit actual prior alerts and count a closure once",async()=>{
 const {replayWeek}=await import("../replay-watch.mjs")
 const ref="c".repeat(32)
 const a=n=>job(1,{indexed:true,directoryKey:ref,availability:{status:"open",at:now+n*day}})
 const snapshots=Array.from({length:8},(_,n)=>({now:now+n*day,result:{jobs:n===1?[a(n)]:[],partial:true},
  rechecks:[n===3?{...a(n),availability:{status:"closed",at:now+n*day}}:a(n),job(3,{directoryKey:"d".repeat(32),availability:{status:"open",at:now+n*day}})]}))
 const played=await replayWeek(q,snapshots)
 assert.deepEqual(played.initial,[])
 assert.deepEqual(played.days.map(d=>d.active),[1,1,0,0,0,0,0])
 assert.deepEqual(played.days.map(d=>d.unread.length),[1,1,0,0,0,0,0])
 assert.deepEqual(played.days.map(d=>d.added),[1,0,0,0,0,0,0])
})
test("the fit explanation cannot turn a preferred qualification into a required one by clipping the quote",async()=>{
 const {matchRole}=await import("../writer.mjs")
 const preferred="At least 2 years of experience in logistics or supply chain management"
 const answer=async (desc,unknown)=>{
   const row=await matchRole({title:"Logistics Coordinator",company:"Example",desc},{role:"Clerk",items:["I handled orders."]},{
     key:"test",model:"fixture",request:async()=>Response.json({status:"completed",output:[{content:[{type:"output_text",text:JSON.stringify({source:1,unknown,question:"How did you track orders?",example:"Explain your method.",requirement:"Track shipments",relevant:"You tracked orders."})}]}]})
   })
   return row.unknown
 }
 assert.equal(await answer(preferred+" is preferred.",preferred),"")
 assert.equal(await answer("A valid driver's license is preferred.",""),"")
 assert.equal(await answer("The role requires a valid driver's license.",""),"valid driver's license")
 assert.equal(await answer(preferred+" is required.",preferred),preferred)
})


const fed={usajobsControlNumber:888231111,positionTitle:"Medical Support Assistant",hiringAgencyName:"Example Hospital",appointmentType:"Permanent",workSchedule:"Full-time",jobcategories:[{series:"0679"}],positionOpenDate:"2026-12-12",positionCloseDate:"2026-12-23",salaryType:"Per Year",minimumSalary:47600,maximumSalary:58000,hiringpaths:[{hiringPath:"The public"}],disableAppyOnline:"N",positionOpeningStatus:"Accepting applications",securityClearance:"Not Required",positionlocations:[{positionLocationCity:"Phoenix",positionLocationState:"Arizona",positionLocationCountry:"United States"}]}
const publicPage=(patch={})=>{
 const ld={"@type":"JobPosting",title:fed.positionTitle,datePosted:"12/12/2026",validThrough:"2026-12-23",jobLocation:[{address:{addressLocality:"Phoenix",addressRegion:"AZ "}}],baseSalary:{currency:"USD",value:{value:47600,unitText:"YEAR"}},responsibilities:"Greet patients, schedule appointments and update records.",qualifications:"You need one year of related clerical experience or equivalent education. Verify this on the official job page.",...patch}
 return '<h1>Medical Support Assistant</h1><a id="joa-apply-button" data-document-id="888231111" href="https://www.usajobs.gov/Applicant/Application/ApplyStart/888231111">Apply</a><div>Accepting applications</div><h3>The public</h3><div data-location-text="phoenix, az ">Phoenix, AZ</div><div>Salary $47,600 - $58,000 per year</div><script type="application/ld&#x2B;json">'+JSON.stringify(ld)+'</script>'
}
test("the federal index accepts only public, current, civilian openings and stores no application or contact payload",async()=>{
 const {federalIndex}=await import('../federal.mjs')
 const blocked=[{positionOpeningStatus:"Job canceled"},{hiringpaths:[{hiringPath:"Internal to an agency"}]},{disableAppyOnline:"Y"},{positionCloseDate:"2026-12-14"},{positionOpenDate:"2026-12-20"},{positionTitle:"HR Assistant (MILITARY Title 32)"},{securityClearance:"Secret"},{positionlocations:[{positionLocationCity:"Phoenix",positionLocationState:"Arizona",positionLocationCountry:"Canada"}]}]
 const valid={...fed,contact:"private",extras:"do not keep"}
 const index=federalIndex([valid,valid,...blocked.map((x,i)=>({...fed,usajobsControlNumber:888231200+i,...x}))],now)
 assert.equal(index.jobs.length,1)
 assert.doesNotMatch(JSON.stringify(index),/private|do not keep/)
 assert.equal(index.jobs[0].id,"888231111")
 assert.deepEqual(index.jobs[0].cities,["Phoenix, AZ"])
})
test("a federal job needs the same public announcement, open application, salary unit and local duty station",async()=>{
 const {federalIndex,federalPosting}=await import('../federal.mjs')
 const p=locate("Phoenix, AZ"),[row]=federalIndex([fed],now).jobs
 const live=(html,city=p)=>federalPosting(row,html,city,25,now)
 const found=live(publicPage())
 assert.equal(found.availability.status,"open")
 assert.equal(found.url,"https://www.usajobs.gov/job/888231111")
 assert.deepEqual(found.pay,[47600,58000,"year"])
 assert.match(found.requirements,/one year/)
 for(const page of [publicPage().replace("ApplyStart/888231111","ApplyStart/999999999"),publicPage().replace("The public","Internal to an agency"),
   publicPage().replace("Accepting applications","Applications under review"),publicPage({validThrough:"2026-12-11"}),publicPage({title:"Director"}),publicPage({qualifications:""}),publicPage({jobLocation:[{address:{addressLocality:"Tucson",addressRegion:"AZ"}}]})])assert.ok(!live(page))
 assert.ok(!live(publicPage(),locate("Chicago, IL")))
 assert.ok(!live(publicPage({baseSalary:{currency:"USD",value:{value:55,unitText:"HOUR"}}})).listed)
 assert.ok(!live(publicPage().replace("$47,600","$49,000")).listed)
})
test("federal feed renewal follows same-origin continuation only, refuses partial snapshots and never includes applicant inputs",async()=>{
 const {collectFederal}=await import('../federal.mjs')
 const calls=[]
 const rows=await collectFederal({now,request:async url=>{
   const u=new URL(url);calls.push(u)
   assert.equal(u.origin,"https://data.usajobs.gov")
   assert.equal(u.pathname,"/api/historicjoa")
   return Response.json(calls.length===1?{data:[fed],paging:{metadata:{totalCount:2},next:"/api/historicjoa?continuationtoken=v2"}}:{data:[{...fed,usajobsControlNumber:888231112}]})
 }})
 assert.equal(rows.jobs.length,2)
 assert.equal(calls.length,2)
 assert.deepEqual([...calls[0].searchParams.keys()].sort(),["EndPositionOpenDate","StartPositionCloseDate","StartPositionOpenDate"])
 for(const next of ["https://elsewhere.example.org/","/api/other?token=1","/api/historicjoa?candidate=profile",""]){
  let requests=0
  await assert.rejects(collectFederal({now,request:async()=>{requests++;return Response.json({data:[fed],paging:{metadata:{totalCount:5},next}})}}))
  assert.equal(requests,1)
 }
})
test("federal search matches the candidate's field and checks the announcement without sending search data",async()=>{
 const {federalIndex,federalSearch}=await import('../federal.mjs')
 const index=federalIndex([fed],now),p=locate("Phoenix, AZ")
 let count=0
 const request=async url=>{count++;assert.equal(String(url),"https://www.usajobs.gov/job/888231111");return new Response(publicPage())}
 const run=labels=>federalSearch(index,{p,r:25,labels,now,request})
 assert.equal((await run(["Marketing"])).jobs.length,0)
 assert.equal((await run(["Patient care","Scheduling"])).jobs.length,1)
 assert.equal(count,1)
 const outage=await federalSearch(index,{p,r:25,labels:["Scheduling"],now,request:async()=>new Response(null,{status:503})})
 assert.ok(outage.partial)
 assert.deepEqual(outage.jobs,[])
})
test("federal eligibility cannot be automatically cleared or promoted by a matching job title alone",()=>{
 const j=job(1,{source:"USAJOBS",federal:true})
 assert.ok(evaluateJob(j,{}).verify.some(x=>/federal/i.test(x)))
 assert.deepEqual(advance(baseline({...q,precise:true},[],now),{jobs:[j]},now).unread,[])
})

test("teaching a subject is evidence for instructional work without inventing a second career",async()=>{
 const {skillsFrom}=await import("../reverse.mjs")
 const curriculum=skillsFrom("I design cybersecurity courses and run construction training.")
 assert.ok(curriculum.includes("Instruction")||curriculum.includes("Staff training"))
 assert.ok(!curriculum.includes("Security analysis"))
 assert.ok(!curriculum.includes("Construction"))
 const both=skillsFrom("Construction training. I also read blueprints and work in construction.")
 assert.ok(both.includes("Construction"))
 assert.ok(skillsFrom("I work in cybersecurity and developed a course.").includes("Security analysis"))
})
test("public-sector shortlists do not confuse incentive language or specialist titles with clerical work",async()=>{
 const {federalIndex,selectFederal}=await import('../federal.mjs')
 const options={p:locate("Phoenix, AZ"),r:25,now}
 const pick=(positionTitle,labels)=>selectFederal(federalIndex([{...fed,positionTitle}],now),{...options,labels}).length
 assert.equal(pick("Staff Psychologist - Recruitment Incentive",["Recruiting"]),0)
 assert.equal(pick("Diagnostic Radiologic Technologist (Recruitment incentive)",["HR operations","Recruiting"]),0)
 assert.equal(pick("Law Clerk",["Office support","Recordkeeping"]),0)
 assert.equal(pick("Sales Clerk",["Systems & networks","Scheduling"]),0)
 assert.equal(pick("Financial Clerk",["Systems & networks","Scheduling"]),0)
 assert.equal(pick("Registered Nurse - Case Manager",["Office support","Scheduling"]),0)
 assert.equal(pick("IT Specialist (Customer Support)",["Customer service"]),0)
 assert.equal(pick("IT Specialist (Customer Support)",["Troubleshooting"]),1)
 assert.equal(pick("Public Affairs Specialist (Civics Education)",["Instruction"]),1)
 assert.equal(pick("Claims Assistant",["Customer service"]),1)
 assert.equal(pick("Supply Clerk",["Inventory"]),1)
 assert.equal(pick("Program Support Assistant",["Office support"]),1)
})


test("the official duty station can include a vacancy count or building while still matching the exact city and state",async()=>{
 const {federalIndex,federalPosting}=await import("../federal.mjs")
 const [row]=federalIndex([fed],now).jobs
 const get=(city,extra="")=>federalPosting(row,publicPage().replace("phoenix, az ",city)+extra,locate("Phoenix, AZ"),25,now)
 assert.ok(get("phoenix, az   1 vacancy"))
 assert.ok(get("phoenix, az  main office 1 vacancy","<h3>Clarification from the agency</h3><div>This job is open to current agency employees and the Public.</div>"))
 assert.ok(!get("phoenix, azz 1 vacancy"))
 assert.ok(!get("tucson, az   north phoenix, az"))
 assert.ok(!get("phoenix, az   1 vacancy","<h3>Clarification from the agency</h3><div>Open to current employees of this office.</div>"))
})

const ghFixture={slug:"deskwork",company:"City Desk",source:"Greenhouse"}
const ghRole={title:"Office Coordinator",id:123450,location:{name:"Chicago, IL"},absolute_url:"https://job-boards.greenhouse.io/deskwork/jobs/123450",first_published:new Date().toISOString(),questions:[{label:"Name"}],content:"Coordinate our reception desk and answer the phone."}
const hourlyBand={title:"Hourly Base Pay Range",min_cents:2250,max_cents:2775,currency_type:"USD"}
test("the actual employer pay band follows the role from discovery through the pre-application recheck",async()=>{
 const {boardJob,verifyJob}=await import("../jobs.mjs")
 const listing={...ghRole,pay_input_ranges:[hourlyBand]}
 const j=boardJob(ghFixture,listing,locate("Chicago, IL"),25,null)
 assert.deepEqual(j.pay,[22.50,27.75,"hour"])
 assert.ok(j.listed)
 const original=globalThis.fetch
 try{
   globalThis.fetch=async url=>{
     assert.match(url,/pay_transparency=true/)
     return Response.json(listing)
   }
   const viaIndex={...j,source:"National",pay:[],listed:false,availability:undefined}
   const live=await verifyJob(viaIndex,async()=>({jobs:[viaIndex],requireLive:true}))
   assert.deepEqual(live.pay,j.pay)
   assert.equal(live.availability.status,"open")
   assert.ok(!JSON.stringify(live.availability).includes("pay"))
   const conflicting={...viaIndex,pay:[24,28,"hour"],listed:true}
   const uncertain=await verifyJob(conflicting,async()=>({jobs:[conflicting],requireLive:true}))
   assert.deepEqual(uncertain.pay,[])
   assert.match(uncertain.rateNote,/differ/)
 }finally{globalThis.fetch=original}
})
test("employer pay data requires a single USD base band with a clear period and one location",async()=>{
 const {boardJob}=await import("../jobs.mjs")
 const get=(patch={},extra=[],where=ghRole.location.name)=>boardJob(ghFixture,{...ghRole,location:{name:where},pay_input_ranges:[{...hourlyBand,...patch},...extra]},locate("Chicago, IL"),25,null)?.pay
 assert.deepEqual(get({title:"Annual Base Pay Range",min_cents:5500000,max_cents:6300000}),[55000,63000,"year"])
 for(const patch of [{title:"Salary Range"},{title:"Hourly Bonus"},{title:"Hourly Rate Including Tips"},{title:"Hourly Rate - NYC"},{currency_type:"CAD"},{min_cents:200},{max_cents:1600},{min_cents:2200.5},{min_cents:"2200"}])assert.deepEqual(get(patch),[])
 assert.deepEqual(get({},[hourlyBand]),[])
 assert.deepEqual(get({},[],"Chicago, IL; Boston, MA"),[])
})

test("a familiar title cannot override specialty requirements or a missing diploma",async()=>{
 const {followUps}=await import("../posting.mjs")
 const spec={...q,precise:true,related:true}
 for(const [text,key] of [
   ["Minimum Qualifications: 3-5 years of Brokerage experience required. Fluent in English.", "brokerage3"],
   ["Good knowledge of customs brokerage process, customs legislation.", "customsProcess"],
   ["A high school diploma or GED is required.","diploma"],
   ["1+ years of reception, office administration, or hospitality experience within a corporate environment; financial services experience preferred.","corporateYear"],
   ["Bachelor's degree required.","degree"]
 ]){
   const j=job(99,{employerText:text})
   j.screen.questions=followUps(j,{history:"I handled customer inquiries by phone."})
   assert.ok(j.screen.questions.some(v=>v.key===key),key)
   assert.deepEqual(advance(baseline(spec,[],now),{jobs:[j]},now).unread,[],key)
   const c=key==="degree"||key==="diploma"?{education:3}:{capabilities:[key]}
   assert.ok(!followUps(j,c).some(v=>v.key===key))
   assert.deepEqual(advance(baseline({...spec,precise:false},[],now),{jobs:[j]},now).unread,[j.id])
 }
 assert.ok(!followUps({employerText:"Brokerage experience preferred; paid training provided."}).some(v=>v.key==="brokerage3"))
 assert.ok(!followUps({employerText:"A bachelor's degree or equivalent experience accepted."}).some(v=>v.key==="degree"))
})
test("a check can surface one reusable qualification for multiple openings without disclosing the posting in saved state",async()=>{
 const spec={...q,precise:true,related:true}
 const lead=(n,key)=>job(n,{date:new Date().toISOString(),availability:{status:"open",at:Date.now()},screen:{advertised:true,questions:[{key,quote:"PRIVATE POSTING TEXT"}]}})
 const jobs=[lead(11,"diploma"),lead(12,"diploma"),lead(13,"brokerage3"),lead(14,"<i>"),lead(15,"diploma"),lead(16,"degree"),lead(17,"clearance")]
 jobs[4].distance=42
 const r=await watchDevice({op:"check",spec,muted:[jobs[5].id]},async()=>({jobs}))
 assert.deepEqual(r.checks,[{key:"diploma",count:2},{key:"brokerage3",count:1}])
 assert.doesNotMatch(JSON.stringify(r.watch),/PRIVATE POSTING TEXT|brokerage3/)
 const h=render('watchList='+JSON.stringify([r.watch])+';watchChecks[watchList[0].id]='+JSON.stringify(r.checks)+';watches()')
 assert.match(h,/2 openings/)
 assert.match(h,/high school diploma or GED/i)
 assert.match(h,/data-work="brokerage3"/)
 assert.doesNotMatch(h,/data-work="brokerage3" checked/)
 const next=await watchDevice({...r.watch,op:"revise",changes:{...spec,criteria:{...spec.criteria,education:1,capabilities:["brokerage3"]}}},async s=>{
   assert.deepEqual(s.criteria.capabilities,["brokerage3"])
   return {jobs:[lead(11,"onsite")]}
 })
 assert.deepEqual(next.checks,[])
 assert.equal(next.jobs.length,1)
 assert.equal(next.watch.unread.length,0)
})

test("food, freight, construction, retail and service searches only use their own US regional job feeds",async()=>{
 const examples=[
   ["kitchen","jobs.compassgroupcareers.com","United_States/job/Orlando-Line-Cook-FL-32830-8422/1454214800/","Line Cook"],
   ["freight","jobs.xpo.com","job/Orlando-Customer-Service-Representative-FL-32830/1454575600/","Customer Service Representative"],
   ["uniform","careers.cintas.com","job/Orlando-Warehouse-Associate-FL-32830/1453503800/","Warehouse Associate"],
   ["build","jobs.crh.com","job/Orlando-Construction-Laborer-FL-32830/1461963733/","Construction Laborer"],
   ["shop","jobs.sephora.com","USA/job/Orlando-Beauty-Advisor-FL-32830/1380200355/","Beauty Advisor"]
 ]
 for(const [route,host,path,title] of examples){
   const url="https://"+host+"/"+path,place=locate("Orlando, FL")
   const elsewhere=url.replace("Orlando","Concord")
   const routes=[url,elsewhere,url.replace(host,host+".invalid"),url.replace("USA/","Italy/"),url+"?alt=1",url.replace("United_States/","United_Kingdom/")]
   assert.deepEqual(nearbyEmployerLinks(routes,place,25,route),[url],route)
   const jobID=path.split('/').at(-2)
   const html='<meta itemprop="datePosted" content="'+new Date().toISOString()+'"><meta itemprop="addressCountry" content="US"><meta itemprop="addressLocality" content="Orlando"><meta itemprop="addressRegion" content="FL"><span itemprop="title">'+title+'</span><span itemprop="description">Minimum qualifications include a year of experience. Work with team members and assist customers. Pay range $21.50 to $24.75 per hour.</span><a href="/talentcommunity/apply/'+jobID+'/?locale=en_US">Apply</a>'
   const j=readEmployer(url,html,place,25,route)
   assert.equal(j?.availability.status,"open",route)
   assert.deepEqual(j.pay,[21.5,24.75,"hour"])
   assert.notEqual(readEmployer(url,html.replace(jobID,"1234567890"),place,25,route)?.availability.status,"open")
   const unitless=readEmployer(url,html.replace(" per hour",""),place,25,route)
   assert.equal(unitless.listed,false)
   assert.match(unitless.rateNote,/21.50/)
 }
})
test("practical cooking is enough to connect restaurant work to a line cook opening without linking a cashier",async()=>{
 const {sharedSkills,skillsFrom}=await import("../reverse.mjs")
 const opening={title:"Line Cook",desc:"Prepare ingredients and meals."}
 assert.deepEqual(sharedSkills(opening,skillsFrom("I cook meals in a restaurant kitchen.")),["Food service"])
 assert.deepEqual(sharedSkills(opening,skillsFrom("I handle cash and customer service calls.")),[])
 assert.deepEqual(sharedSkills({...opening,title:"Cook (full time)"},["Food service"]),["Food service"])
})
test("clinical education alone is insufficient evidence for classroom teaching in schools",async()=>{
 const {roleConflict}=await import("../reverse.mjs")
 const school={title:"Middle School Science Teacher",company:"KIPP",desc:"Teach in Newark."}
 assert.equal(roleConflict(school,{history:"I am a registered nurse and clinical educator."}),true)
 assert.equal(roleConflict(school,{history:"I teach middle school science."}),false)
 assert.equal(roleConflict({title:"Grade 4 Math Teacher",desc:"Teach in Newark."},{history:"I design courses and train employees."}),true)
 assert.equal(roleConflict({title:"Clinical Nurse Educator",desc:"Train staff."},{history:"I am a registered nurse and clinical educator."}),false)
})

test("an explicit starting rate still requires a period, and a unit cannot be borrowed from a different benefit",async()=>{
 const {startingRate}=await import("../posting.mjs")
 assert.deepEqual(startingRate("Pay starts at $22.10/hour. Full health coverage.")?.pay,[22.10,22.10,"hour"])
 assert.equal(startingRate("Pay starts at $22.10 Full health coverage."),null)
 assert.equal(startingRate("Bonus pay starts at $25.50/hour after training."),null)
 assert.deepEqual(startingRate("Pay range $18.25 per hour to $22.00 per hour.")?.pay,[18.25,22,"hour"])
})
test("desk-only work excludes required dock and warehouse duties even for a customer service title",async()=>{
 const {evaluateJob}=await import("../matching.mjs")
 const {followUps}=await import("../posting.mjs")
 const employerText="Minimum qualifications: 2 years of customer service experience. Strong computer, typing and 10-key skills. Required to walk and/or stand for extended periods on a loading dock."
 const j=job(1,{title:"Customer Service Representative",desc:employerText,employerText})
 assert.ok(evaluateJob(j,{office:true}).gaps.includes("Includes physical duties"))
 assert.ok(!evaluateJob({...j,desc:"Assist customers with loading dock schedule changes."},{office:true}).gaps.length)
 assert.ok(followUps(j,{}).some(q=>q.key==="supportTwo"))
 assert.ok(followUps(j,{}).some(q=>q.key==="tenKey"))
 assert.equal(followUps(j,{capabilities:["supportTwo","tenKey"]}).length,0)
})
test("a saved application draws only on that search’s confirmed work and cannot inherit a different career’s draft",()=>{
 const w=baseline({...q,currentTitle:"Customer Support",related:true},[],now)
 const j=job(1)
 const state=JSON.stringify(w)
 const t=render('Object.assign(s,{story:"unrelated story",imports:["unrelated résumé"],education:"3",cvCompany:"wrong place",capabilities:["clinical"]});beginSavedApplication('+state+','+JSON.stringify(j)+');JSON.stringify({app:applicant(),education:s.education,cvCompany:s.cvCompany})')
 assert.doesNotMatch(t,/unrelated|wrong place|patient care|education":"3/)
 assert.match(t,/payroll/i)
 assert.match(t,/Customer Support/)
 const local=render('s.result={query:"Bank Teller",location:"Chicago, IL",jobs:[]};s.role="Customer Support";beginSavedApplication('+state+','+JSON.stringify(j)+');JSON.stringify(applicant())')
 assert.match(local,/payroll/i)
 assert.match(local,/checked orders/)
})
test("different hour and salary titles cannot use Cook County as a food-service skill",async()=>{
 const {skillsFrom}=await import("../reverse.mjs")
 assert.ok(!skillsFrom("I work in the Cook County registrar’s office.").includes("Food service"))
 assert.ok(skillsFrom("I cook meals for school staff.").includes("Food service"))
})

const applicationState=(stage="draft")=>'s.job='+JSON.stringify(job(9,{title:"Customer Service",company:"Clover"}))+
 ';Object.assign(s,{cvCompany:"Hill & Co",cvDates:"2022 to 2026",cvName:"Alex Tester",cvContact:"alex@example.com",story:"A PRIVATE PRACTICE ANSWER",currentPay:19.5,floor:22});historyRows=[{profile:{role:"Service Clerk",items:["A PRIVATE PRACTICE ANSWER"]},job:s.job,stage:"'+stage+'",bullets:[{line:"old text",fact:1}],edit:{resume:"Scheduled customer visits.\\nReconciled register records."},opening:"I am applying.",askTheEmployer:"How is training structured?",interviewQuestion:"Tell me about a time you helped a customer.",verify:"Confirm the schedule."}];'
test("employer forms use the approved résumé, and keep practice, pay and personal contact details off the copy panel",()=>{
 const init=applicationState()
 const text=render(init+'JSON.stringify(applicationFields())')
 assert.match(text,/Scheduled customer visits/)
 assert.match(text,/Reconciled register records/)
 assert.match(text,/Service Clerk/)
 assert.match(text,/Hill & Co/)
 assert.match(text,/2022 to 2026/)
 assert.doesNotMatch(text,/old text|answer|19.5|22"|example.com|Alex Tester/i)
 const panel=render(init+'applicationPanel()')
 assert.match(panel,/Copy into the application/)
 assert.match(panel,/Hill &amp; Co/)
 assert.match(panel,/copyField:duties/)
 assert.match(panel,/0 of 3/)
 assert.doesNotMatch(panel,/data-do="applied"/)
 assert.equal(render(init+'s.cvCompany="";s.cvDates="";applicationPanel().includes("copyField:employer")'),false)
})
test("manual progress belongs to one job and cannot mark it as submitted",()=>{
 const init=applicationState()
 const state=render(init+'changeApplicationStep("documents",true);changeApplicationStep("tasks",true);changeApplicationStep("applied",true);[record().stage,applicationPanel(),JSON.stringify(s.formChecks)]')
 assert.equal(state[0],"draft")
 assert.match(state[1],/2 of 3/)
 assert.doesNotMatch(state[2],/applied|Hill|Scheduled|Alex/)
 assert.match(render(init+'changeApplicationStep("documents",true);changeApplicationStep("documents",false);applicationPanel()'),/0 of 3/)
 assert.match(render(init+'changeApplicationStep("documents",true);s.job={...s.job,id:"00000000000000000000000000000002"};historyRows.push({...historyRows[0],job:s.job});applicationPanel()'),/0 of 3/)
})
test("marking an application as submitted changes the next action to interview prep and remains reversible",()=>{
 const h=render(applicationState("applied")+'handoff()')
 assert.match(h,/You marked this application as submitted/)
 assert.match(h,/undoapply/)
 assert.match(h,/See interview question/)
 assert.doesNotMatch(h,/Finish on the employer|Open employer application|Ready to apply/)
 const a=render(applicationState("started")+'handoff()')
 assert.match(a,/Copy into the application/)
 assert.match(a,/Mark as submitted/)
 assert.match(a,/Finish your application there/)
})

test("a preferred degree is separate from a required diploma, even when the employer uses long unpunctuated sections",async()=>{
 const {followUps}=await import("../posting.mjs")
 const j=job(1,{employerText:"Required Qualifications: Must be able to work weekends. Desired Qualifications: Experience selling financial services and familiarity with bank products. Six months of cash handling experience. Bachelor's degree or business-relevant associate degree. Skills: Problem solving and referrals. Minimum Education Requirement: High school diploma / GED."})
 const asks=c=>followUps(j,c).map(x=>x.key)
 assert.ok(!asks({}).includes("degree"))
 assert.ok(asks({}).includes("diploma"))
 assert.ok(!asks({education:1}).includes("diploma"))
 assert.ok(!asks({education:0}).includes("diploma"))
 assert.ok(!followUps({employerText:"High school diploma or equivalent preferred. Basic computer skills are required."},{}).length)
 const hard={employerText:"Required Qualifications: Bachelor’s degree required."}
 assert.ok(followUps(hard,{}).some(q=>q.key==="degree"))
})
test("a known lower education level cannot satisfy a mandatory qualification or trigger a pay alert",async()=>{
 const {shortlist}=await import("../matching.mjs")
 const screen=async(text,education)=>{
   const j=job(1,{desc:text,requirements:text,employerText:text,availability:{status:"open",at:Date.now()}})
   const criteria={education,unit:"hour",currentPay:15}
   const {jobs}=await shortlist({jobs:[j],requireLive:true},{criteria,title:j.title})
   return baseline({...q,precise:true,criteria},jobs,Date.now()).seen
 }
 assert.deepEqual(await screen("Required Qualifications: A bachelor’s degree is required.",1),[])
 assert.deepEqual(await screen("Minimum Education Requirement: High school diploma or GED.",0),[])
 assert.deepEqual(await screen("Minimum Education Requirement: High school diploma or GED.",1),[job(1).id])
 assert.deepEqual(await screen("Required Qualifications: A bachelor's degree or equivalent experience accepted.",1),[job(1).id])
 assert.deepEqual(await screen("Preferred qualifications: Bachelor's degree. Minimum Education Requirement: High school diploma or GED.",1),[job(1).id])
})
test("bank and customer-service hours are a follow-up when not answered in intake",async()=>{
 const {followUps}=await import("../posting.mjs")
 const j={employerText:"Must be able to work weekends and/or extended hours, which may include being scheduled at another branch."}
 assert.ok(followUps(j).some(q=>q.key==="weekend"))
})

test("an account can dismiss a lead it opened for review without making it a priority alert",async()=>{
 const {studio}=await import("../../../apps/web/lib/job-studio.mjs")
 const {digest}=await import("../jobs.mjs")
 const old=process.env.JOB_SEARCH_ALERTS
 const w=baseline({...q,precise:true},[],now)
 const userId="example-case",owner=digest("account:"+userId),item=job(398)
 const db={rpc:async()=>({data:true}),from(table){
   const filters={}
   let update
   const chain={
    select(){return chain},
    eq(k,v){filters[k]=v;return chain},
    update(u){update=u;return chain},
    then(ok){
     if(table==="job_studio_boards")return ok({data:[]})
     assert.equal(filters.owner,owner)
     assert.equal(filters.id,w.id)
     assert.equal(filters.revision,4)
     assert.equal(update.revision,5)
     return ok({data:[{id:w.id}]})
    },
    async maybeSingle(){
     if(filters.owner!==owner)return {data:null}
     if(table==="job_studio_items")return {data:filters.job===item.id?{job:item.id}:null}
     return {data:{state:w,revision:4}}
    }
   }
   return chain
 }}
 const hide=(id,account=userId)=>studio(db,"watch",{op:"hide",id:w.id,jobId:id},{ip:"test",userId:account,live:false})
 try{
   process.env.JOB_SEARCH_ALERTS="enabled"
   const {watch}=await hide(item.id)
   assert.deepEqual(watch.muted,[item.id])
   assert.equal(watch.unread.length,0)
   assert.ok(!Object.hasOwn(watch,"seen"))
   await assert.rejects(hide(item.id,"someone-else"),e=>e.status===404)
   await assert.rejects(hide(job(399).id),e=>e.status===404)
 }finally{
   if(old===undefined)delete process.env.JOB_SEARCH_ALERTS
   else process.env.JOB_SEARCH_ALERTS=old
 }
})

test("long degree descriptions and combined GED labels preserve employer preferences and mandatory alternatives",async()=>{
 const {educationChecks,followUps}=await import("../posting.mjs")
 const {evaluateJob}=await import("../matching.mjs")
 const first="A bachelor's degree in logistics, supply chain management, or a related field is preferred but not required. Related work experience preferred."
 const second="Education Qualifications • High School Diploma GED/Equivalent Preferred • Valid state-issued driver’s license to operate a company vehicle. Required"
 for(const text of [first,second]){
   const j=job(20,{desc:text,requirements:text,employerText:text})
   assert.deepEqual(educationChecks(j),{})
   assert.ok(!evaluateJob(j,{}).verify.some(v=>/bachelor|diploma/i.test(v)))
 }
 const driver=followUps({employerText:second},{})
 assert.ok(driver.some(q=>q.key==="license"))
 assert.equal(educationChecks({employerText:"A bachelor’s degree in accounting is required. Experience in a service business is preferred."}).degree,"required")
 assert.equal(educationChecks({employerText:"Bachelor’s degree is required, preferably in communications."}).degree,"required")
 assert.equal(educationChecks({employerText:"High school diploma or GED required. College degree preferred."}).diploma,"required")
})
test("paid training keeps its practical working conditions visible without adding them to a résumé",async()=>{
 const {followUps}=await import("../posting.mjs")
 const j=job(3,{company:"Safelite",program:true,employerText:"Valid state-issued driver’s license required. Ability to regularly lift and carry up to 35 pounds and occasionally lift and carry up to 50 pounds. Ability to work scheduled days, with flexibility on start and end times to accommodate customer’s needs."})
 const checks=followUps(j)
 assert.deepEqual(checks.map(x=>x.key),["license","fieldWork","flexHours"])
 assert.ok(checks.every(x=>!x.fact))
 assert.doesNotMatch(render('s.job='+JSON.stringify({...j,screen:{questions:checks},replies:{fieldWork:{choice:"yes"}}})+';JSON.stringify(applicant())'),/50 pounds/)
})

test("a saved role stays available for an application and for later broadening without widening a focused search",async()=>{
 const n=Date.now()
 const w=baseline({...q,currentTitle:"Cashier",related:false},[],n)
 assert.equal(w.spec.currentTitle,"Cashier")
 assert.equal(watchKey(w.spec),w.id)
 const item=job(4,{title:"Cashier",date:new Date(n).toISOString(),availability:{at:n,status:"open"}})
 assert.equal(advance(w,{jobs:[item]},n).unread.length,0)
 const view=render('beginSavedApplication('+JSON.stringify(w)+','+JSON.stringify(job(5))+');watchProfile()')
 assert.match(view,/value="Cashier"/)
 const settings=render('searchSettings('+JSON.stringify(w)+')')
 assert.match(settings,/Include Cashier openings and other jobs that use my skills/)
 const out=await watchDevice({...w,op:"revise",changes:{...q,related:true}},async spec=>{
   assert.equal(spec.currentTitle,"Cashier")
   return {jobs:[item]}
 })
 assert.equal(out.jobs.length,1)
})
test("a background field containing a narrative or contact info never becomes a saved current role",()=>{
 for(const text of ["My name is Chris. I am an accountant.", "abcd@example.com","Call me on 555 123 4567","https://example.org","I work in retail and my job is to handle the cash register"]){
   assert.equal(watchSpec({...q,related:false,currentTitle:text}).currentTitle,"")
 }
})


test("a focused check never sends the saved prior title as a separate employer search",async()=>{
 const {compareJobs}=await import("../matching.mjs")
 const requests=[]
 const search=async a=>{requests.push(a.title);return {jobs:[],sources:[]}}
 const args={...q,related:false,currentTitle:"Cashier",compare:true,entry:true,strictRadius:true}
 await compareJobs(search,args,{})
 assert.deepEqual(requests,["Bank Teller"])
 await compareJobs(search,{...args,related:true},{})
 assert.deepEqual(requests.slice(1),["Bank Teller","Cashier"])
})


test("a one-time radius comparison shows only the extra eligible openings, leaving the alert and history unchanged",async()=>{
 const n=Date.now()
 const w=baseline({...q,precise:true},[],n)
 const item=(x,d,m={})=>job(x,{distance:Math.round(d),exactMiles:d,date:new Date(n-500).toISOString(),availability:{at:n,status:"open"},...m})
 const rows=[item(1,25),item(2,27),item(3,35.1),item(4,32,{pay:[14,27,"hour"]}),item(5,30),item(6,26,{listed:false}),item(7,26,{title:"Cashier"}),item(8,26,{screen:{gaps:["degree"],advertised:true}})]
 w.muted=[rows[4].id]
 const before=JSON.stringify(w)
 let usable
 const x=await watchDevice({...w,op:"compare",option:"distance",changes:{radius:100}},async spec=>{
   assert.deepEqual(spec,{...w.spec,radius:35})
   return {jobs:rows,partial:true}
 },async(found,spec)=>{usable=found;assert.equal(spec.radius,35)})
 assert.deepEqual(x.jobs.map(j=>j.id),[rows[1].id])
 assert.equal(x.partial,true)
 assert.deepEqual(usable,[rows[1]])
 assert.equal(x.watch,undefined)
 assert.equal(JSON.stringify(w),before)
})
test("comparing related roles cannot bypass a wage requirement or expand the distance",async()=>{
 const n=Date.now()
 const w=baseline({...q,currentTitle:"Cashier",precise:true},[],n)
 const make=(i,extra)=>job(i,{date:new Date(n).toISOString(),availability:{status:"open",at:n},...extra})
 const jobs=[make(1,{}),make(2,{title:"Cashier"}),make(3,{title:"Cashier",distance:26}),make(4,{title:"Cashier",pay:[17,21,"hour"]})]
 const x=await watchDevice({...w,op:"compare",option:"skills"},async spec=>{
   assert.deepEqual(spec,{...w.spec,related:true})
   return {jobs}
 })
 assert.deepEqual(x.jobs.map(j=>j.id),[jobs[1].id])
 let sent=0
 for(const [option,spec] of [["skills",{...w.spec,related:true}],["distance",{...w.spec,location:"Ohio"}],["distance",{...w.spec,radius:50}],["bad",w.spec]]){
   await assert.rejects(watchDevice({spec,op:"compare",option},async()=>{sent++;return {jobs}}))
 }
 assert.equal(sent,0)
})
test("a sparse saved search offers one change at a time and shows distance and partial coverage separately",()=>{
 const w=baseline({...q,precise:true},[],now)
 const setup='watchList='+JSON.stringify([w])+';const id=watchList[0].id;watchResults[id]=[];'
 const html=render(setup+'watches()')
 assert.match(html,/Try 35 miles/)
 assert.match(html,/Try related roles/)
 assert.match(html,/won’t change your alerts/i)
 const alt=render(setup+'watchComparisons[id]='+JSON.stringify({option:"distance",jobs:[job(3,{distance:27})],partial:true})+';watches()')
 assert.match(alt,/Beyond 25 miles/)
 assert.match(alt,/27 mi/)
 assert.match(alt,/Some sites didn’t respond/)
 assert.match(alt,/Use 35 miles for alerts/)
 assert.doesNotMatch(alt,/class="watchNew"/)
 assert.doesNotMatch(render(setup+'watchList[0].paused=true;watches()'),/Try 35 miles/)
})


import {compose,letterIssue} from "../writer.mjs"
const brandedJob={company:"Citizens",title:"Citizens Teller",desc:"Help bank customers with transactions and mobile banking. Explain account options."}
const tellerLetter={
 opening:"I am applying for the Teller position at Citizens. I would like to help customers use their bank accounts with confidence.",
 connection:"In my work at a neighborhood store I help people use the checkout app. I walked a customer through the coupon screen so they could find it again independently.",
 closing:"I would welcome the opportunity to discuss the position."
}
test("the application must name the actual role even when the employer is part of the official title",()=>{
 assert.equal(letterIssue(tellerLetter,brandedJob),"")
 for(const opening of ["I am applying for the Citizens Teller position at Citizens.","I am applying for a position at Citizens."]){
  assert.ok(letterIssue({...tellerLetter,opening:opening+" I would like to help customers use mobile banking."},brandedJob))
 }
})
test("the factual reviewer can cut a repetitive résumé point, never the accomplishment or an unsupported fact",async()=>{
 const profile={role:"Retail cashier",items:["I showed customers how to use the checkout app.","I handled payments at the register.","I walked a customer through the coupon screen."],accomplishment:"I walked a customer through the coupon screen."}
 const bullets=[{fact:1,line:"Showed customers the checkout app."},{fact:2,line:"Processed payments at the register."},{fact:3,line:"Helped a customer find coupons in the app."}]
 let calls=0,format,position
 const request=async(_,opts)=>{
  calls++
  const {text,input}=JSON.parse(opts.body)
  const action=text.format.name
  if(action==="verify_applicant_claims")format=text.format.schema
  if(action==="edit_cover_letter")position=JSON.parse(input).position
  const out=action==="verify_applicant_claims"?{supported:true,keepBulletNumbers:[2,2,5,-1,"1"]}:
   action==="edit_cover_letter"?{...tellerLetter,sourceIds:[1,3]}:{bullets,sourceIds:[1,2,3]}
  return Response.json({status:"completed",model:"test",output:[{content:[{type:"output_text",text:JSON.stringify(out)}]}]})
 }
 const draft=await compose(brandedJob,profile,{request,key:"demo"})
 assert.equal(calls,3)
 assert.deepEqual(draft.bullets,[bullets[2],bullets[1]])
 assert.equal(position.title,"Citizens Teller")
 assert.equal(position.letterTitle,"Teller")
 assert.ok(format.required.includes("keepBulletNumbers"))
})

test("a broad work selection cannot duplicate a specific payment bullet or inflate an unmeasured outcome",async()=>{
 const profile={role:"Retail cashier",items:["I walked customers through a coupon screen.","For three years I processed cash and digital payments.","I handled cash in a customer-facing role.","I confirmed order details with a dispatcher."],accomplishment:"I walked customers through a coupon screen.",confirmations:["I handled cash in a customer-facing role.","I confirmed order details with a dispatcher.","Extraneous text never included in items."]}
 let runs=0,checks=0,output
 const request=async(_,opts)=>{
   const payload=JSON.parse(opts.body)
   const action=payload.text.format.name
   if(action==="tailored_application"){runs++;output=JSON.parse(payload.input).candidate}
   if(action==="verify_applicant_claims")checks++
   const bullets=[{fact:1,line:runs===1?"Improved checkout for customers.":"Showed customers where to find the coupon screen."},
      {fact:2,line:"Processed cash and digital payments for three years."},
      {fact:3,line:"Handled cash in a customer-facing role."},
      {fact:4,line:"Confirmed order details with dispatch."}]
   const out=action==="verify_applicant_claims"?{supported:true,keepBulletNumbers:[1,2,3,4]}:action==="edit_cover_letter"?{...tellerLetter,sourceIds:[1]}:{bullets,sourceIds:[1,2,3,4]}
   return Response.json({status:"completed",model:"test",output:[{content:[{type:"output_text",text:JSON.stringify(out)}]}]})
 }
 const draft=await compose(brandedJob,profile,{request,key:"demo"})
 assert.equal(runs,2)
 assert.equal(checks,1)
 assert.deepEqual(draft.bullets.map(b=>b.fact),[1,2,4])
 assert.deepEqual(output.confirmationIds,[3,4])
 assert.doesNotMatch(JSON.stringify(output),/Extraneous/)
})
test("free text takes precedence over short checklist facts when drafting",()=>{
 const p=JSON.parse(render('s.detail="I counted cash deposits twice per shift.";s.capabilities=["payments"];JSON.stringify(applicant())'))
 assert.ok(p.confirmations.includes("I processed customer payments."))
 assert.ok(p.items.indexOf(p.confirmations[0])>p.items.indexOf("I counted cash deposits twice per shift."))
})


test("reminders require both flags, a real account and explicit opt-in for new jobs",async()=>{
 const {mailEnabled,notificationDelta}=await import("../reminders.mjs")
 const env={JOB_SEARCH_ALERTS:"enabled",JOB_SEARCH_EMAILS:"enabled",VERCEL_ENV:"production"}
 assert.equal(mailEnabled(env),true)
 assert.equal(mailEnabled({...env,JOB_SEARCH_EMAILS:""}),false)
 assert.equal(mailEnabled({...env,VERCEL_ENV:"preview"}),false)
 const w=baseline(q,[job(1)],now)
 const next=advance(w,{jobs:[job(1),job(2)]},now)
 assert.deepEqual(notificationDelta(w,next),{fresh_ids:[job(2).id],fresh_at:new Date(now).toISOString()})
 assert.deepEqual(notificationDelta(next,next),{})
 assert.deepEqual(notificationDelta(w,{...next,failed:true}),{})
 assert.deepEqual(notificationDelta(w,{...next,paused:true}),{})
 assert.deepEqual(notificationDelta(w,{...next,unread:[]}),{})
})
test("a signed-in subscription never accepts a destination from the request or silently enrolls a guest",async()=>{
 const {preference,emailHash}=await import("../reminders.mjs")
 const {digest}=await import("../jobs.mjs")
 const userId="user_recipient",owner=digest("account:"+userId)
 const args={op:"mail",enabled:true,email:"wrong@example.org",userId:"wrong",owner:"wrong"}
 const records=[]
 const db={
    async rpc(name,input){assert.equal(name,"job_studio_reminder_set");records.push(input);return {data:true}}
 }
 const email="MyAddress@Example.org"
 const hooks={address:async member=>{assert.equal(member,userId);return email},prepare:async()=>({send:true})}
 await assert.rejects(preference(db,args,null,hooks))
 await assert.rejects(preference(db,{...args,enabled:"yes"},userId,hooks))
 await assert.rejects(preference(db,args,userId,null))
 await assert.rejects(preference(db,args,userId,{...hooks,address:async()=>null}))
 await assert.rejects(preference(db,args,userId,{...hooks,prepare:async()=>({send:false,reason:"unsubscribed"})}))
 assert.equal(records.length,0)
 assert.deepEqual(await preference(db,args,userId,hooks),{subscribed:true})
 assert.deepEqual(records[0],{who:owner,member:userId,recipient:emailHash(email),turn_on:true})
 assert.doesNotMatch(JSON.stringify(records),/example.org|wrong/i)
 await preference(db,{...args,enabled:false},userId,{...hooks,address:async()=>assert.fail()})
 assert.equal(records.at(-1).turn_on,false)
})
test("a reminder uses the current verified primary address, respects suppression, rechecks at send and reuses its delivery key",async()=>{
 const {sendReminder,emailHash}=await import("../reminders.mjs")
 const {digest}=await import("../jobs.mjs")
 const email="one@example.org",member="user_alpha"
 const row={member,owner:digest("account:"+member),address_hash:emailHash(email),lease:"abc",delivery:"dedupe"}
 let sent=[],valid=true
 const hooks={
  address:async id=>id===member?email:null,
  prepare:async()=>({send:true,unsubscribeUrl:"https://test.invalid/unsubscribe",headers:{"List-Unsubscribe":"test"}}),
  send:async msg=>{sent.push(msg);return {ok:true,messageId:"provider-1"}}
 }
 const check=async()=>valid
 const first=await sendReminder(row,hooks,check)
 assert.deepEqual(first,{status:"accepted",receipt:"provider-1"})
 assert.equal(sent.at(-1).to,email)
 assert.equal(sent.length,1)
 await sendReminder({...row,lease:"changed"},hooks,check)
 assert.equal(sent.length,2)
 assert.equal(sent.at(-1).idempotencyKey,sent[0].idempotencyKey)
 assert.doesNotMatch(sent[0].idempotencyKey,/example|user_alpha/)
 valid=false
 assert.equal((await sendReminder(row,hooks,check)).status,"cancelled")
 valid=true
 for(const h of [{address:async()=>"new@example.org"},{address:async()=>null},{prepare:async()=>({send:false,reason:"unsubscribed"})}]){
    assert.equal((await sendReminder(row,{...hooks,...h},check)).status,"suppressed")
 }
 assert.equal((await sendReminder(row,{...hooks,prepare:async()=>({send:false,reason:"SUPPRESSION_LOOKUP_FAILED"})},check)).status,"retry")
 assert.equal((await sendReminder(row,{...hooks,send:async()=>{throw Error("network")}},check)).status,"retry")
 assert.equal((await sendReminder({...row,owner:"wrong"},hooks,check)).status,"suppressed")
 assert.equal(sent.length,2)
})
test("email is optional, only for an authenticated saved search and separate from pause and removal",()=>{
 const w=baseline(q,[],now)
 const setup='watchList='+JSON.stringify([w])+';'
 const h=render(setup+'watchCloud=true;watchMail={available:true,subscribed:false};watches()')
 assert.match(h,/Email me about new openings/)
 assert.match(h,/once a day/)
 assert.doesNotMatch(h,/type="email"/)
 assert.match(render(setup+'watchCloud=true;watchMail={available:true,subscribed:true};watches()'),/Stop job emails/)
 assert.doesNotMatch(render(setup+'watchCloud=false;watchMail={available:true,subscribed:false};watches()'),/Email me about new openings/)
 assert.doesNotMatch(render(setup+'watchCloud=true;watchMail={available:false};watches()'),/Email me about new openings/)
})


test("a guest returning after sign-in has a deliberate way to transfer a device search, with emails off",()=>{
 const w=baseline(q,[],now)
 const setup='watchCloud=true;deviceWatches='+JSON.stringify([w])+';'
 const html=render(setup+'watches()')
 assert.match(html,/Move to my account/)
 assert.doesNotMatch(html,/Email me about new openings/)
 assert.doesNotMatch(render(setup+'watchList=deviceWatches;watches()'),/Move to my account/)
})
test("the daily reminder dispatcher never counts a failed database write as a confirmed receipt",async()=>{
 const {dispatchReminders,emailHash}=await import("../reminders.mjs")
 const {digest}=await import("../jobs.mjs")
 const member="user_apple",email="test@example.org"
 const row={member,address_hash:emailHash(email),owner:digest("account:"+member),lease:"L1",delivery:"D1"}
 let ok=false,sent=0
 const hooks={address:async()=>email,prepare:async()=>({send:true,unsubscribeUrl:"link"}),send:async()=>{sent++;return {ok:true,messageId:"provider"}}}
 const db={async rpc(key,args){
   if(key==="job_studio_reminder_claim")return {data:[row]}
   assert.equal(args.ticket,row.lease)
   assert.equal(args.who,row.owner)
   if(key==="job_studio_reminder_live")return {data:true}
   assert.equal(key,"job_studio_reminder_finish")
   assert.equal(args.outcome,"accepted")
   assert.equal(args.provider_id,"provider")
   return {data:ok}
 }}
 const unconfirmed=await dispatchReminders(db,hooks)
 assert.equal(unconfirmed.accepted,0)
 assert.equal(unconfirmed.unconfirmed,1)
 ok=true
 assert.equal((await dispatchReminders(db,hooks)).accepted,1)
 assert.equal(sent,2)
})

test("a returning applicant sees unread openings before settings, paused watches and already seen searches",()=>{
 const quiet=baseline({...q,title:"Earlier search"},[],now)
 const fresh={...baseline(q,[],now),unread:[job(1).id]}
 const stopped={...baseline({...q,title:"Paused search"},[],now),paused:true,unread:[job(2).id,job(3).id]}
 const h=render('watchCloud=true;watchMail={available:true,subscribed:true};watchList='+JSON.stringify([quiet,stopped,fresh])+';watches()')
 assert.ok(h.indexOf("Review new openings")>0)
 assert.ok(h.indexOf("Review new openings")<h.indexOf("Earlier search"))
 assert.ok(h.indexOf("Review new openings")<h.indexOf("Paused search"))
 assert.ok(h.indexOf("Review new openings")<h.indexOf("Stop job emails"))
})
test("returning from a reminder selects at most one unread watch and only after signing in",()=>{
 const quiet=baseline(q,[],now)
 const a={...baseline({...q,title:"A teller"},[],now),unread:[job(3).id]}
 const b={...baseline({...q,title:"B teller"},[],now+100),unread:[job(2).id]}
 const setup='watchList='+JSON.stringify([quiet,a,b])+';'
 assert.equal(render(setup+'watchCloud=true;reminderTarget()?.id'),b.id)
 assert.equal(render(setup+'watchCloud=true;watchList[2].paused=true;reminderTarget()?.id'),a.id)
 assert.equal(render(setup+'watchCloud=false;reminderTarget()'),undefined)
 const h=render(setup+'watchCloud=true;checkingReminder=watchList[2].id;watches()')
 assert.match(h,/Rechecking the employer posting/)
 assert.doesNotMatch(h,new RegExp("checkWatch:"+b.id))
})

test("a federal deadline stays on its posted date and cannot break the list of other openings",()=>{
 const w=baseline(q,[],now)
 const show=ends=>render('watchList='+JSON.stringify([w])+';watchResults[watchList[0].id]='+JSON.stringify([job(1,{federal:true,ends}),job(2,{company:"Second Bank"})])+';watches()')
 const open=show("2027-01-02")
 assert.match(open,/USAJOBS · Apply by Jan 2, 2027/)
 assert.equal((open.match(/Second Bank/g)||[]).length,1)
 for(const bad of [undefined,null,"TBD","2027-02-29","2026-13-17",'<i>bad</i>']){
   const html=show(bad)
   assert.match(html,/USAJOBS · Check the closing date/)
   assert.doesNotMatch(html,/Apply by|Invalid Date|<i>bad/)
   assert.match(html,/Second Bank/)
 }
})
test("the first rechecked unread job is above the controls, with the remaining jobs shown only once",()=>{
 const w={...baseline(q,[],now),unread:[job(3).id,job(1).id]}
 const list=[job(2,{company:"Older Bank"}),job(1,{company:"New Credit Union"}),job(3,{company:"Other Bank"})]
 const show=w=>render('watchList='+JSON.stringify([w])+';watchResults[watchList[0].id]='+JSON.stringify(list)+';watches()')
 const html=show(w)
 const first=html.indexOf("New Credit Union")
 assert.ok(first>0&&first<html.indexOf("Edit pay and experience"))
 assert.ok(first<html.indexOf("Check now"))
 assert.ok(html.indexOf("Other Bank")<html.indexOf("Older Bank"))
 for(const j of list)assert.equal(html.split(j.company).length,2)
 assert.doesNotMatch(show({...w,paused:true}),/New Credit Union|Older Bank/)
})

test("a numbered unsupported accomplishment gets a targeted rewrite, then a review of the complete application",async()=>{
 const story="I showed customers at the store how to use the coupon screen in the app."
 const profile={role:"Cashier",accomplishment:story,items:[story,"I took payments."]}
 let attempts=0,letters=0,review=0,reviewed
 const request=async(_,opts)=>{
   const q=JSON.parse(opts.body),name=q.text.format.name
   let out
   if(name==="edit_cover_letter"){
     letters++
     out={...tellerLetter,sourceIds:[1]}
   }else if(name==="verify_applicant_claims"){
     review++
     reviewed=JSON.parse(q.input).draft
     out={supported:true,keepBulletNumbers:[1,2]}
   }else{
     attempts++
     const line=attempts===1?"1. Improved coupon discovery for customers.":"1) Showed customers how to find coupons in the store app."
     out={sourceIds:[1,2],bullets:[{fact:1,line},{fact:2,line:"• Processed payments."}]}
   }
   return Response.json({status:"completed",model:"test",usage:{total_tokens:10},output:[{content:[{type:"output_text",text:JSON.stringify(out)}]}]})
 }
 const d=await compose(brandedJob,profile,{key:"test",request})
 assert.equal(attempts,2)
 assert.equal(letters,1)
 assert.equal(review,1)
 assert.equal(d.usage,40)
 assert.deepEqual(d.bullets.map(x=>x.line),["Showed customers how to find coupons in the store app.","Processed payments."])
 assert.deepEqual(reviewed.bullets,d.bullets)
 assert.equal(reviewed.connection,d.connection)
})
test("rewriting a letter for format preserves already valid résumé work and factual amounts",async()=>{
 let drafts=0,letters=0,checks=0
 const request=async(_,opts)=>{
   const name=JSON.parse(opts.body).text.format.name
   let out
   if(name==="edit_cover_letter"){
     letters++
     out={...tellerLetter,...(letters===1?{opening:"Hi!"}:{}),sourceIds:[1]}
   }else if(name==="verify_applicant_claims"){
     checks++; out={supported:true}
   }else{
     drafts++; out={sourceIds:[1],bullets:[{fact:1,line:"12.5 hours per week helping customers at the register."}]}
   }
   return Response.json({status:"completed",model:"test",output:[{content:[{type:"output_text",text:JSON.stringify(out)}]}]})
 }
 const d=await compose(brandedJob,{role:"Cashier",items:["I helped customers at the register for 12.5 hours per week."]},{key:"test",request})
 assert.equal(letters,2)
 assert.equal(drafts,1)
 assert.equal(checks,1)
 assert.match(d.bullets[0].line,/^12\.5 hours/)
})

test("ordinary references to a work record are tightened before review without sending another writing request",async()=>{
 for(const noun of ["record","continuity","follow-up","documentation"]){
   const connection="At a store I wrote down what we agreed, including when to call back. For a customer waiting on a payment, that kind of "+noun+" can help the next person pick up the issue."
   const calls=[]
   let inspected
   const request=async(_,opts)=>{
     const q=JSON.parse(opts.body),name=q.text.format.name
     calls.push(name)
     if(name==="verify_applicant_claims")inspected=JSON.parse(q.input).draft.connection
     const answer=name==="edit_cover_letter"?{...tellerLetter,sourceIds:[1],connection}:name==="verify_applicant_claims"?{supported:true}:{bullets:[{fact:1,line:"Documented agreements and next call dates."}],sourceIds:[1]}
     return Response.json({status:"completed",model:"test",output:[{content:[{type:"output_text",text:JSON.stringify(answer)}]}]})
   }
   const d=await compose(brandedJob,{role:"Cashier",items:["I wrote down our agreement and when to call back."]},{key:"demo",request})
   assert.equal(calls.length,3)
   assert.equal(inspected,connection.replace(" kind of",""))
   assert.equal(d.connection,inspected)
 }
 assert.ok(letterIssue({...tellerLetter,connection:tellerLetter.connection+" That kind of experience would be useful in the role."},brandedJob))
})

test("the letter keeps the applicant voice while résumé entries start with the action",async()=>{
 const sentence="Answered customer calls and recorded notes."
 let reviewed
 const request=async(_,opts)=>{
   const q=JSON.parse(opts.body),name=q.text.format.name
   if(name==="verify_applicant_claims")reviewed=JSON.parse(q.input).draft
   const answer=name==="edit_cover_letter"?{...tellerLetter,sourceIds:[1]}:name==="verify_applicant_claims"?{supported:true}:{bullets:[{fact:1,line:"1. I answered customer calls and recorded notes."},{fact:2,line:"I use Microsoft Office."}],sourceIds:[1,2]}
   return Response.json({status:"completed",model:"test",output:[{content:[{type:"output_text",text:JSON.stringify(answer)}]}]})
 }
 const draft=await compose(brandedJob,{role:"Cashier",items:["I answered customer calls and recorded notes.","I use Microsoft Office."]},{key:"demo",request})
 assert.equal(reviewed.bullets[0].line,sentence)
 assert.equal(draft.bullets[1].line,"Use Microsoft Office.")
 assert.equal(reviewed.connection,tellerLetter.connection)
})

test("a scheduled refresh never drifts to the next hourly batch because the employer lookup ran long",async()=>{
 const {nextSweep}=await import("../watch.mjs")
 const hour=3600000
 let trigger=Date.parse("2026-12-10T13:17:12Z")
 for(let d=1;d<=7;d++){
   const next=Date.parse(nextSweep(trigger,false))
   assert.ok(next>trigger+23*hour&&next<=trigger+24*hour)
   assert.ok(Date.parse(nextSweep(trigger,true))<=trigger+hour)
   assert.ok(Date.parse(nextSweep(trigger,true))>trigger)
   trigger+=24*hour
   assert.ok(next<=trigger-10000)
 }
})

test("opening counts distinguish employer links from experience and never imply an unchecked job fits",()=>{
 const base=job(1,{summary:"Help at the counter.",source:"Direct",track:"move"})
 const unknown=job(2,{...base,id:job(2).id,availability:{status:"unknown"}})
 const employer=job(3,{...base,id:job(3).id,availability:{status:"posted"}})
 const supported=job(4,{...base,id:job(4).id,screen:{...base.screen,experienceFit:true,reason:"Processing payments"}})
 const show=jobs=>render('s.lane="now";s.result='+JSON.stringify({query:"Bank Teller",place:"Chicago, IL",national:"available",radius:25,queries:[],jobs})+';results()')
 const solo=show([base])
 assert.match(solo,/1 application link found · 1 needs review/)
 assert.doesNotMatch(solo,/0 to review|0 active/)
 assert.match(solo,/class="jobOverview"/)
 assert.match(solo,/class="jobNext"/)
 const many=show([base,supported,employer,unknown])
 assert.match(many,/2 application links found · 1 experience match · 1 needs review/)
 assert.match(many,/Posted by the employer \(1\)/)
 assert.match(many,/Unconfirmed or set aside \(1\)/)
 assert.match(show([unknown]),/No confirmed application links/)
 assert.doesNotMatch(show([supported]),/0 need review|0 to review/)
})

test("two different posted schedules warrant a question before a priority alert",()=>{
 const text="The schedule is Wednesday - Sunday 8am–5pm. Benefits included. Schedule is Monday - Friday 8:00AM – 5:00PM."
 const role=job(301,{desc:"Personal banker. Paid training provided.",employerText:text})
 const s=role.screen=evaluateJob(role,q.criteria)
 assert.match(s.verify[0],/Wednesday to Sunday.*Monday to Friday.*which/i)
 assert.equal(s.priority,false)
 assert.equal(s.advertised,true)
 assert.equal(s.gaps.length,0)
 assert.deepEqual(advance(baseline({...q,precise:true},[],now),{jobs:[role]},now).unread,[])
 assert.deepEqual(advance(baseline({...q,precise:false},[],now),{jobs:[role]},now).unread,[role.id])
})
test("different spelling of the same weekly schedule and unrelated weekday ranges stay eligible",()=>{
 for(const desc of [
  "Schedule: Monday through Friday. Schedule is monday – friday.",
  "Schedule is Monday to Friday. Call center hours are Wednesday to Sunday.",
  "The training schedule is Monday to Friday. The regular schedule is Tuesday through Saturday."
 ]){
  const role=job(302,{desc,employerText:desc})
  const s=role.screen=evaluateJob(role,q.criteria)
  assert.equal(s.verify.some(m=>m.includes("which schedule")),false)
  assert.deepEqual(advance(baseline({...q,precise:true},[],now),{jobs:[role]},now).unread,[role.id])
 }
})

test("the pay target and listing show cents consistently and keep annual salaries readable",()=>{
 const text=render('s.floor="16.5";s.unit="hour";[price(),amount(19.5),amount(21),amount(19.02)].join("|")')
 assert.equal(text,"$16.50/hr|$19.50|$21|$19.02")
 assert.equal(render('s.floor="52000";s.unit="year";price()'),"$52,000/year")
})
test("the workweek warning leads to one concrete question without repeating the warning",()=>{
 const row=job(307,{summary:"Help at the counter.",source:"Direct",track:"move",employerText:"Schedule is Monday through Friday. Schedule is Wednesday - Sunday."})
 row.screen=evaluateJob(row,q.criteria)
 const html=render('s.lane="now";s.result='+JSON.stringify({query:"Bank Teller",place:"Chicago, IL",national:"available",radius:25,queries:[],jobs:[row]})+';results()')
 assert.equal(html.split("This posting lists both").length-1,1)
 assert.match(html,/Which days and hours would I normally work/)
})

test("an overnight failure rechecks yesterday’s rotating slots while keeping today’s entire queue",async()=>{
 const p=locate("Chicago, IL"),labels=["Customer service"],title="Customer Service Representative"
 const boards=Array.from({length:48},(_,n)=>({provider:"greenhouse",slug:"b"+n,name:"Company "+n,jobs:[[String(10000+n),title,p.label,recent(n<40?3:0)]]}))
 const yesterday=directory.dailySelection(boards.slice(0,40),p,25,labels,now-day)
 const today=directory.dailySelection(boards,p,25,labels,now)
 const expected=new Set([...today,...yesterday].map(j=>j.id))
 assert.ok(expected.size>12)
 const refs=directory.dailySelection(boards,p,25,labels,now,true)
 assert.deepEqual(refs.slice(0,12),today)
 assert.deepEqual(new Set(refs.map(j=>j.id)),expected)
 assert.equal(refs.length,expected.size)
 const calls=[]
 const load=async url=>{
  const [,id]=url.match(/jobs\/(\d+)/);calls.push(id)
  return new Response(null,{status:410})
 }
 const check=await directory.directorySearch(boards,p,25,labels,[],load,true,now)
 assert.deepEqual(new Set(calls),expected)
 assert.equal(calls.length,expected.size)
 assert.deepEqual(check.jobs,[])
 assert.equal(check.partial,false)
})
test("yesterday’s slots are recovered only once and only for a failed saved check",async()=>{
 const {recoverPrevious}=await import("../watch.mjs")
 const fail={date:recent(1).slice(0,10),status:"failed"}
 const state={days:[fail],failed:true,checked:now-2*day}
 assert.equal(recoverPrevious(state,now),true)
 assert.equal(recoverPrevious({...state,days:[fail,{date:recent(0).slice(0,10),status:"failed"}]},now),true)
 assert.equal(recoverPrevious({...state,paused:true},now),false)
 assert.equal(recoverPrevious({...state,failed:false},now),false)
 assert.equal(recoverPrevious({...state,days:[{...fail,status:"partial"}]},now),false)
 assert.equal(recoverPrevious({...state,checked:now-day},now),false)
 assert.equal(recoverPrevious(undefined,now),false)
 assert.equal(recoverPrevious(state,now+day),false)
})

test("the employer's structured work arrangement wins over an index default, even on a recheck",async()=>{
 const {inspect}=await import("../availability.mjs")
 const {refinePosting}=await import("../posting.mjs")
 const url="https://credit.wd12.myworkdayjobs.com/External/job/Chicago/Personal-Banker_R-1234"
 const j=job(310,{url,title:"Personal Banker",source:"Local employer",kind:"On site",availability:{status:"posted"}})
 const req={title:j.title,externalUrl:url,jobReqId:"R-1234",jobPostingSiteId:"External",location:"Chicago, Illinois",canApply:true,posted:true,jobDescription:"Customers visit the branch for help with accounts and digital transfers. ".repeat(8),startDate:new Date().toISOString()}
 const verified=async(remoteType,timeType="Full time")=>{
   const {requirements,...availability}=await inspect(j,async()=>Response.json({jobPostingInfo:{...req,remoteType,timeType}}))
   return refinePosting({...j,availability,employerText:requirements})
 }
 const hybrid=await verified("Hybrid")
 assert.equal(hybrid.kind,"Hybrid")
 assert.equal(j.kind,"On site")
 assert.deepEqual(evaluateJob(hybrid,{limits:"Hybrid only"}).gaps,[])
 assert.ok(evaluateJob(hybrid,{limits:"Remote only"}).gaps.length)
 assert.equal((await verified("Hybrid","Part time")).kind,"Part-time · Hybrid")
 assert.equal((await verified("On-Site")).kind,"On site")
 assert.equal((await verified("Remote")).kind,"Remote")
 assert.notEqual((await verified("Hybrid benefits may apply")).kind,"Hybrid")
})
test("hybrid applicants can reach the employer check before an unverified location default removes a job",()=>{
 const j=job(311,{source:"Local employer",url:"https://credit.wd12.myworkdayjobs.com/External/job/Chicago/Personal-Banker_R-1234",kind:"On site",availability:{status:"posted"}})
 const early=evaluateJob(j,{limits:"Hybrid only"})
 assert.deepEqual(early.gaps,[])
 assert.ok(early.verify.includes("Check hybrid schedule"))
 assert.ok(evaluateJob({...j,availability:{status:"open",workplace:"On site"}},{limits:"Hybrid only"}).gaps.length)
})

test("a syndicated workplace estimate cannot preempt a live Workday application check",()=>{
 const url="https://credit.wd12.myworkdayjobs.com/External/job/Chicago/Personal-Banker_R-1234"
 const j=job(312,{url,source:"Hirebase",availability:undefined,kind:"In-Person"})
 const prefs={limits:"Hybrid only"}
 assert.deepEqual(evaluateJob(j,prefs).gaps,[])
 assert.ok(evaluateJob(j,prefs).verify.includes("Check hybrid schedule"))
 assert.ok(evaluateJob({...j,url:"https://example.org/job/1234"},prefs).gaps.length)
 assert.ok(evaluateJob({...j,availability:{status:"open"},kind:"On site"},prefs).gaps.length)
})

test("show openings before market research and give search controls a single location, radius and pay summary",()=>{
 const item=job(1,{summary:"Help at the counter.",source:"Direct",track:"move"})
 const r={query:"Bank Teller",place:"Chicago, IL",location:"60601",outlook:{title:"Tellers"},national:"available",radius:25,queries:[],jobs:[item]}
 const h=render('s.viewTrack="move";s.lane="future";s.floor="21";s.unit="hour";s.result='+JSON.stringify(r)+';results()')
 assert.ok(h.indexOf('data-vacancy=')>=0)
 assert.ok(h.indexOf('data-vacancy=')<h.indexOf("Local pay and demand"))
 const top=h.split('<div class="spread wrap desc7">')[0]
 assert.equal(top.split("<details>")[0].split("Chicago, IL").length-1,1)
 assert.match(top,/25 mi/)
 assert.match(top,/\$21\/hr/)
 assert.match(top,/Save this search/)
 assert.match(top,/<summary>Edit search<\/summary>/)
})

test("mobile comparison controls identify the active search and fold the explanation before job listings",()=>{
 const item=job(1,{summary:"Help at the counter.",source:"Direct",track:"skills"})
 const r={query:"Teller",currentTitle:"Retail cashier",reverse:{skills:["Customer service"]},place:"Chicago, IL",location:"60601",national:"available",radius:25,queries:[],jobs:[item]}
 const show=scope=>render('s.viewTrack="'+scope+'";s.lane="now";s.result='+JSON.stringify(r)+';results()')
 const skills=show("skills")
 assert.match(skills,/<details class="skillIntro"><summary>/)
 assert.match(skills,/class="roleSearched"><b>Across job titles/)
 assert.match(show("current"),/class="roleSearched"><b>Retail cashier/)
 assert.match(show("move"),/class="roleSearched"><b>Teller/)
 assert.ok(skills.indexOf("National index checked")>skills.indexOf("data-vacancy="))
})

test("signing out clears the application in this tab even after the click handler finishes",async()=>{
 const storage=new Map([
  ["national-preview-v1","private application"],
  ["login-next","watches"],
  ["owner","member"],
  ["career-search:from:member","guest"],
  ["unrelated","keep"]
 ])
 let destination
 const handlers={}
 const ctx=vm.createContext({
  DB:data("map"),window:{jobStudio:{track(){}}},
  location:{replace(url){destination=url}},
  sessionStorage:{
   getItem:k=>storage.get(k)??null,
   setItem:(k,v)=>storage.set(k,v),
   removeItem:k=>storage.delete(k)
  },
  document:{
   addEventListener(name,fn){handlers[name]=fn},
   createElement:()=>({remove(){}}),
   querySelector:()=>({removeAttribute(){}})
  }
 })
 vm.runInContext(source+'\n'+read("events.js").replace("\nboot();","")+'\ns.step="draft";s.role="private";',ctx)
 const button={dataset:{do:"signout"},closest(sel){return sel==="a"?null:button}}
 await handlers.click({target:button})
 assert.equal(destination,"/sign-out")
 assert.equal(storage.has("national-preview-v1"),false)
 assert.equal(storage.has("login-next"),false)
 assert.equal(storage.has("owner"),false)
 assert.equal(storage.has("career-search:from:member"),false)
 assert.equal(storage.get("unrelated"),"keep")
})

test("hosted employer pages must offer an application for this exact job and city",async()=>{
 const {inspect,probeTarget}=await import("../availability.mjs")
 const description="Coordinate with customers and maintain work schedules for the office team. ".repeat(10)
 for(const site of ["jobs.jobvite.com","www.careers-page.com"]){
   const path="/office/job/QV77WX7R"
   const url="https://"+site+path
   const role=job(330,{url,title:"Office Assistant",location:"Atlanta, Georgia"})
   const heading=site==="jobs.jobvite.com"
     ? '<h2 class="jv-header">Office Assistant - Atlanta</h2><p class="jv-job-detail-meta">Support <span></span>Atlanta, GA</p>'
     : '<h1 lang="en">Office Assistant</h1><span><i class="fas fa-map-marker-alt"></i> Atlanta, Georgia, United States</span>'
   const page=heading+'<a href="'+path+'/apply"><button>Apply for Position</button></a><p>'+description+'</p>'
   const verify=async html=>(await inspect(role,async(target,init)=>{
     assert.equal(target,url)
     assert.equal(init.redirect,"manual")
     return new Response(html)
   })).status
   assert.equal(probeTarget(url+"?ref=ignore"),url)
   assert.equal(probeTarget(url+"/apply"),null)
   assert.equal(probeTarget("https://evil."+site+path),null)
   assert.equal(await verify(page),"open")
   assert.equal(await verify(page.replace('QV77WX7R','OTHER123')),"unknown")
   assert.equal(await verify(page.replace('Atlanta,','East Atlanta,')),"unknown")
   assert.equal(await verify(page.replace(/, G(A|eorgia)/,', Texas')),"unknown")
   assert.equal(await verify(page.replace("Office Assistant","Senior Office Assistant")),"unknown")
   assert.equal(await verify(page.replace('<button>','<button disabled>')),"unknown")
   assert.equal(await verify(page.replace("Apply for Position","Save for later")),"unknown")
   assert.equal(await verify("No longer accepting applications. "+page),"closed")
 }
})

test("show unchecked listings when they are the only leads even on Apply now",()=>{
 const item=job(331,{summary:"Support an office team.",source:"Job index",track:"move",availability:{status:"unknown"}})
 const show=dismissed=>render('s.lane="now";s.dismissed='+JSON.stringify(dismissed)+';s.result='+JSON.stringify({query:"Office Assistant",place:"Chicago, IL",national:"available",radius:25,queries:[],jobs:[item]})+';results()')
 const sole=show([])
 assert.match(sole,/id="uncheckedJobs"[^>]* open><summary>Listings to verify/)
 assert.match(sole,/No confirmed application links/)
 assert.doesNotMatch(sole,/Your experience lines up|Check my fit/)
 assert.doesNotMatch(show([item.id]),/id="uncheckedJobs"[^>]* open>/)
})

test("upload review keeps each wrapped accomplishment intact and excludes date rows and section labels",()=>{
 const text=["Alex Morgan","alex@example.com","EXPERIENCE","Product Manager","Example Software | 2020 – 2026",
    "• Reviewed feedback from customers and worked","with engineering on the saved cart feature.",
    "• Checked repeat visits","• Presented the results to leadership.",
    "ADDITIONAL BACKGROUND","Customer interviews and product analytics"].join("\n")
 const selected=render('readLines('+JSON.stringify(text)+');JSON.stringify([importTitle, ...pendingImport])')
 assert.deepEqual(JSON.parse(selected),["Product Manager","Reviewed feedback from customers and worked with engineering on the saved cart feature.","Checked repeat visits","Presented the results to leadership.","Customer interviews and product analytics"])
})
test("upload review never joins across blank lines, new bullets or contact details",()=>{
 const text="Warehouse worker\n• Booked carrier pickups\n\nloading dock schedules\n• Trained three cashiers\ncontact@example.com\n• Answered customer calls.\nkept return records"
 const items=JSON.parse(render('readLines('+JSON.stringify(text)+');JSON.stringify(pendingImport)'))
 assert.deepEqual(items,["Booked carrier pickups","loading dock schedules","Trained three cashiers","Answered customer calls.","kept return records"])
})

test("a prospective employer's customers and systems are not past experience",async()=>{
 const role={...brandedJob,desc:"Serve members. Use Salesforce to record each appointment."}
 for(const [who,line,expected] of [["people","Called both patients to resolve a scheduling conflict.",2],["patients","Called both patients to resolve a scheduling conflict.",1],["people","Updated appointments in Salesforce.",2]]){
  let letters=0,attempts=0
  const request=async(_,opts)=>{
   const name=JSON.parse(opts.body).text.format.name
   let out
   if(name==="edit_cover_letter"){
     letters++
     out={...tellerLetter,opening:"I am applying for the Teller position at Citizens. I would like to help members with everyday banking.",connection:"At the front desk, I often handle competing requests for the same time. I called both people to find a time that worked for them.",sourceIds:[1]}
   }else if(name==="verify_applicant_claims")out={supported:true,keepBulletNumbers:[1]}
   else out={sourceIds:[1],bullets:[{fact:1,line:++attempts===1?line:"Called both people to resolve a scheduling conflict."}]}
   return Response.json({status:"completed",model:"test",usage:{total_tokens:10},output:[{content:[{type:"output_text",text:JSON.stringify(out)}]}]})
  }
  const d=await compose(role,{role:"Receptionist",items:["I called both "+who+" and resolved a scheduling conflict."]},{key:"test",request})
  assert.equal(attempts,expected)
  assert.equal(letters,1)
  assert.equal(d.bullets[0].line,expected===1?line:"Called both people to resolve a scheduling conflict.")
 }
})
