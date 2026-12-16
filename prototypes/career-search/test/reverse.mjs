import test from "node:test"
import assert from "node:assert/strict"
import * as match from "../matching.mjs"
import {makeSearch, locate,boardJob,data} from "../jobs.mjs"
import {readFileSync} from "node:fs"
import vm from "node:vm"
const args={title:"Logistics Clerk",currentTitle:"Warehouse associate",location:"Naperville, IL",radius:25,entry:true,compare:true,reverse:true,transition:"logistics"}
const prefs={history:"I reconciled inventory, tracked orders and used Excel. Private details 555-555-0100.",years:3,unit:"hour",floor:23,currentPay:19,office:true}
const item=(id,props={})=>({id,company:"Acme "+id,title:"Materials Assistant",url:"https://example.org/"+id,distance:8,source:"Example",location:args.location,
  desc:"Reconcile inventory and track orders in Excel.",requirements:"Experience with inventory and Excel.",summary:"Inventory records",availability:{status:"open"},listed:true,pay:[24,28,"hour"],...props})
const run=(jobs,p={},a={})=>match.compareJobs(async q=>({requireLive:true,jobs:q.discovery?jobs:[],sources:q.discovery?["Employer"]:["Hirebase"]}),{...args,...a},{...prefs,...p})
test("a third search finds jobs by duties outside both titles and sends no profile or salary",async()=>{
 const calls=[]
 const r=await match.compareJobs(async q=>{calls.push(q);return {requireLive:true,jobs:q.discovery?[item("new")]:[],sources:["Hirebase"]}},args,prefs)
 assert.equal(calls.length,3)
 assert.doesNotMatch(JSON.stringify(calls),/555|Private|reconciled|floor|currentPay/)
 assert.equal(r.jobs[0].track,"skills")
 assert.ok(r.jobs[0].bridge.skills.includes("Inventory"))
 assert.equal(r.jobs[0].bridge.pay,"meets")
 assert.equal(r.jobs[0].screen.match,false)
 assert.ok(r.jobs[0].query.discovery)
 assert.equal(r.national,"available")
})
test("only comparable advertised starting pay can satisfy a minimum, even if top of range is higher",async()=>{
 const r=await run([item("low",{pay:[22,40,"hour"]}),item("different",{pay:[60000,70000,"year"]}),item("none",{pay:[]}),item("est",{estimated:true}),item("yes"),item("part",{desc:"Part time. Inventory and Excel."})])
 assert.deepEqual(r.jobs.map(j=>j.id),["yes"])
})
test("a commute limit, requirements, denied skills and stale listings cannot be bypassed",async()=>{
 const jobs=[item("far",{exactMiles:25.01}),item("years",{minYears:5}),item("closed",{availability:{status:"closed"}}),item("physical",{requirements:"Must load trucks and operate a forklift"}),item("irrelevant",{desc:"Provide care.",requirements:"High school."}),item("near")]
 assert.deepEqual((await run(jobs,{}, {strictRadius:true})).jobs.map(j=>j.id),["near"])
 assert.equal((await run(jobs)).jobs.find(j=>j.id==="far").outside,true)
 assert.equal((await run(jobs,{history:"No experience with Excel or inventory. I want to learn shipping."})).jobs.length,0)
})
test("a single incidental word in benefit copy does not turn an unrelated job into an HR role",async()=>{
 const r=await run([item("driver",{title:"Shuttle Driver",desc:"Drive shuttle. Our benefits include health insurance.",requirements:"Valid license."})],{history:"Benefits administration and recruiting."})
 assert.equal(r.jobs.length,0)
})
test("when a requisition overlaps both searches it remains one saved job with skill evidence",async()=>{
 const r=await match.compareJobs(async q=>({jobs:q.transition||q.discovery?[item("one",{title:"Logistics Clerk"})]:[],requireLive:true,sources:["Hirebase"]}),args,prefs)
 assert.equal(r.jobs.length,1)
 assert.equal(r.jobs[0].track,"move")
 assert.ok(r.jobs[0].bridge)
})
test("board discovery reads local duties without sending a metered query or dropping the original title filter",async()=>{
 const spec={slug:"abc",source:"Greenhouse",company:"ABC"}
 const post={id:2,title:"Materials Assistant",absolute_url:"https://job-boards.greenhouse.io/abc/jobs/2",location:{name:args.location},content:"Inventory and Excel required.",first_published:new Date().toISOString()}
 const board=q=>boardJob(spec,post,locate(args.location),25,q)
 assert.equal(board(["Accountant"]),null)
 assert.equal(board(null).title,post.title)
 let used=0
 const search=makeSearch({token:"test",dedicated:true,request:()=>{used++;throw Error()},local:false,extras:async({queries})=>({jobs:[board(queries)],sources:["Greenhouse"]})})
 const res=await search({...args,transition:"",discovery:["Inventory","Excel"]})
 assert.equal(used,0)
 assert.equal(res.jobs[0].title,post.title)
})
test("unknown salary is visibly separate from pay evidence when a target is absent",async()=>{
 const r=await run([item("unpaid",{pay:[],listed:false}),item("known")],{floor:"",currentPay:""})
 assert.equal(r.jobs[0].id,"known")
 assert.equal(r.jobs[1].bridge.pay,"unknown")
 assert.equal(r.jobs[0].screen.raise,false)
})
test("the comparison shows a skills view with the actual shared duties",()=>{
 const read=f=>readFileSync(new URL("../web/"+f,import.meta.url),"utf8")
 const src=[read("shell.html").split("<script>")[2],read("engine.js"),...["intake","application","flow"].map(f=>read(f+".js"))].join("\n")
 const c=vm.createContext({DB:data("map"),document:{addEventListener(){}},r:{reverse:{skills:["Inventory","Excel"]},query:args.title,jobs:[{...item("one"),bridge:{skills:["Inventory","Excel"]},track:"move"}]}})
 const html=vm.runInContext(src+'\ns.viewTrack="skills";searchComparison(r)',c)
 assert.match(html,/data-do="scope:skills"/)
 assert.match(html,/Inventory/)
 assert.match(html,/1 nearby/)
})
test("incidental overlap is not a route into a specialist occupation",async()=>{
 const rows=[
  item("engineer",{title:"Senior Spacecraft Systems Engineer",requirements:"Customer service and Excel.",desc:"Design satellite systems."}),
  item("capital",{title:"Capital Markets Specialist",requirements:"Excel and logistics."}),
  item("role",{title:"Import Agent",requirements:"Customer service and logistics.",desc:"Advise customers on freight."})]
 const r=await run(rows,{history:"Customer service, logistics and Excel."})
 assert.deepEqual(r.jobs.map(j=>j.id),["role"])
})
test("new titles with a hard minimum experience requirement do not outrank realistic alternatives",async()=>{
 const r=await run([item("five",{requirements:"5+ years of experience in inventory required."}),item("one")])
 assert.deepEqual(r.jobs.map(j=>j.id),["one"])
})
test("when an applicant gives a minimum, title results below it stay out of the skills view",async()=>{
 const r=await match.compareJobs(async q=>({jobs:q.discovery?[]:[item("tooLow",{title:"Logistics Coordinator",pay:[20,25,"hour"]})],requireLive:true,sources:["Hirebase"]}),args,prefs)
 assert.equal(r.jobs.length,1)
 assert.equal(r.jobs[0].bridge,undefined)
})
test("the same employer gives different salary floors in the header and text",async()=>{
 const role=item("split",{pay:[48000,51000,"year"],desc:"Reconcile inventory in Excel. Salary range $45,000- $51,000."})
 assert.equal((await run([role],{unit:"year",floor:47000,currentPay:40000})).jobs.length,0)
})
test("experience in a healthcare call center is not clinical experience",async()=>{
 const role=item("lab",{title:"Phlebotomist II",desc:"Patient care and data entry.",requirements:"Three years phlebotomy experience required."})
 assert.equal((await run([role],{history:"Healthcare customer service and data entry."})).jobs.length,0)
})
test("ask about domestic operations before generic software for a retail transition",async()=>{
 const role=item("transcon",{title:"Customer Service Agent",desc:"Customer service. Microsoft Office.",requirements:"Six months to one year related experience in Domestic operations."})
 const r=await run([role],{history:"Retail customer service."})
 assert.match(r.jobs[0].screen.questions[0].question,/domestic/i)
})
test("an unavailable skills feed leaves the two title results usable",async()=>{
 const r=await match.compareJobs(async q=>{if(q.discovery)throw Error("Unreachable");return {jobs:[item("still",{title:"Logistics Clerk"})],requireLive:true,sources:["Hirebase"]}},args,prefs)
 assert.equal(r.jobs[0].id,"still")
 assert.equal(r.national,"available")
 assert.equal(r.failedTrack,"skills")
 assert.ok(r.reverse.partial)
})
test("a fresh employer board recheck uses the same compensation text as discovery",async()=>{
 const {verifyJob}=await import("../jobs.mjs")
 const opening=item("board",{source:"SmartRecruiters",board:"abc",desc:"Track inventory. Starting pay: $26/hour.",listed:false,pay:[]})
 const {jobs}=await run([opening])
 const after=await verifyJob(jobs[0],async()=>({jobs:[opening],requireLive:true}))
 assert.deepEqual(after.pay,[26,26,"hour"])
})
test("incomplete credentials do not count as qualification", async()=>{
 const j=item("unknown",{requirements:"A license is required for inventory access. Use Excel."})
 const {jobs}=await run([j])
 assert.equal(jobs[0].screen.match,false)
 assert.ok(jobs[0].screen.verify.some(v=>v.includes("credentials")))
})
test("a desk preference excludes regular material handling on every search, including the current field",async()=>{
 const loading=item("lifting",{title:"Warehouse Associate",requirements:"Ability to lift and move objects 10-50 lbs regularly and occasionally more than 100 lbs. Inventory and Excel."})
 const result=await match.compareJobs(async q=>({jobs:[loading,{...loading,title:"Logistics Coordinator",id:"lifting2",url:"https://example.org/warehouse"}],requireLive:true}),args,prefs)
 assert.equal(result.jobs.length,0)
 assert.equal(match.evaluateJob(loading,{...prefs,office:false}).gaps.length,0)
 assert.equal(match.evaluateJob(item("desk",{desc:"No heavy lifting required. Use Excel for inventory."}),prefs).gaps.length,0)
})
test("unconfirmed qualifications from a new title can't leak into the other search when it is deduplicated",async()=>{
 const other=item("incidental",{title:"Customer Support Representative",requirements:"Must load trucks daily. Track inventory in Excel."})
 const r=await run([other])
 assert.equal(r.jobs.length,0)
})
test("a hard pay target keeps an empty skills view visible instead of silently switching to lower paid jobs",()=>{
 const read=f=>readFileSync(new URL("../web/"+f,import.meta.url),"utf8")
 const src=[read("shell.html").split("<script>")[2],read("engine.js"),...["intake","application","flow"].map(f=>read(f+".js"))].join("\n")
 const c=vm.createContext({DB:data("map"),document:{addEventListener(){}},r:{reverse:{skills:["Excel"]},currentTitle:"Clerk",jobs:[{track:"current"}]}})
 assert.equal(vm.runInContext(src+'\ns.floor="30";typeof firstTrack==="function" ? firstTrack(r):"current"',c),"skills")
})
test("a preferred certificate is not a required credential",()=>{
 const role=item("paperwork",{requirements:"IATA certification (preferred). Experience with inventory."})
 assert.ok(!match.evaluateJob(role,prefs).verify.some(note=>/credentials/.test(note)))
})
