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
