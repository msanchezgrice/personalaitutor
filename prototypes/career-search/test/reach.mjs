import test from "node:test"
import assert from "node:assert/strict"
import * as matching from "../matching.mjs"
import {makeSearch} from "../jobs.mjs"
import {readFileSync} from "node:fs"
import vm from "node:vm"
import {data} from "../jobs.mjs"

const base={title:"Claims Customer Service Representative",location:"New York, NY",entry:true,transition:"claims",radius:25,page:1,compare:true,currentTitle:"Customer Support Specialist"}
const item=(title,id,distance=8,status="open")=>({title,company:"Company "+id,location:"New York, NY",source:"Example",pay:[],id,url:"https://example.org/"+id,distance,availability:{status},summary:"Customer service training",desc:"Customer service at a desk."})
const run=(search,args={},prefs={})=>matching.compareJobs(search,{...base,...args},{history:"Private profile",answers:{licensed:"no"},...prefs})
test("the service worker retains nearby customer support openings alongside a claims transition",async()=>{
 const calls=[]
 const res=await run(async q=>{calls.push(q);return {sources:["Hirebase"],jobs:q.transition?[item("Claims Trainee","1"),item("Insurance Sales Manager","3")]:[item("Customer Support Specialist","2")]}})
 assert.equal(calls.length,2)
 assert.ok(!JSON.stringify(calls).includes("Private profile"))
 assert.deepEqual(res.jobs.map(j=>j.track),["move","current"])
 assert.equal(res.jobs[1].query.transition,"")
 assert.equal(res.jobs[1].query.title,"Customer Support Specialist")
 assert.equal(res.currentTitle,"Customer Support Specialist")
})
test("a 27-mile opening must wait behind a separate radius choice and retain the 35 mile recheck",async()=>{
 const res=await run(async q=>({sources:["test"],jobs:[item("Bank Teller","1",7),item("Teller","2",27,"posted"),item("Teller","3",38),item("Teller","4",null),item("Teller","5",29,"unknown")]}),{title:"Bank Teller",transition:"bank",currentTitle:"Retail cashier",location:"Stevensville, MI"})
 assert.equal(res.expandedRadius,35)
 assert.deepEqual(res.jobs.map(j=>[j.id,j.outside]),[["1",false],["2",true]])
 assert.equal(res.jobs[1].query.radius,35)
})
test("a broader search cannot mislabel a job beyond the requested boundary after rounding",async()=>{
 const r=await run(async()=>({jobs:[{...item("Claims Assistant","A",25),exactMiles:25.3}]}),{currentTitle:""})
 assert.equal(r.jobs[0].outside,true)
})
test("no radius suggestion for nationwide, state, 50-mile or hard commute limits",async()=>{
 for(const args of [{location:""},{location:"Ohio"},{radius:50},{strictRadius:true}]){
  let calls=[]
  const res=await run(async q=>{calls.push(q);return {jobs:[]}},args)
  assert.ok(calls.every(q=>q.radius===(args.radius||25)))
  assert.equal(res.expandedRadius,null)
 }
})
test("skip duplicate searches, malformed background and explicit manual searches",async()=>{
 for(const args of [{currentTitle:base.title},{currentTitle:"contact me at x@example.org"},{currentTitle:"Contact 555 444 2222"},{currentTitle:""},{compare:false},{page:2}]){
  let n=0;await run(async()=>{n++;return {jobs:[]}},args);assert.equal(n,1)
 }
})
test("a working current field survives a failed change search without leaking route constraints",async()=>{
 const r=await run(async q=>{if(q.transition)throw Error('no supply');return {sources:["Hirebase"],jobs:[item("Customer Support Specialist","2")]}})
 assert.ok(r.partial);assert.equal(r.jobs.length,1);assert.equal(r.jobs[0].track,"current")
 assert.equal(r.national,"partial")
})
test("out-of-range checks stay hidden when three credible closer alternatives exist",async()=>{
 const r=await run(async q=>({jobs:[...Array.from({length:3},(_,n)=>item("Claims Specialist",String(n),5)),item("Claims Specialist","extra",33)]}),{currentTitle:""}, {history:"Customer service"})
 assert.equal(r.expandedRadius,null)
})
test("the dedicated national feed combines transition aliases into one bounded request and suppresses repeated quota failures",async()=>{
 let calls=[]
 const search=makeSearch({token:"preview",dedicated:true,extras:async({token})=>{assert.ok(!token);return {jobs:[],sources:["Direct"]}},employerSearch:async()=>({jobs:[],sources:[]}),request:async(url,options)=>{calls.push(JSON.parse(options.body));return new Response('{"detail":"daily usage limit reached"}',{status:429})}})
 const r=await search(base)
 assert.equal(calls.length,1)
 assert.equal(calls[0].limit,16)
 assert.ok(calls[0].job_titles.includes('Claims Assistant'))
 assert.equal(r.national,"limited")
 await search({...base,title:"Claims Assistant"})
 assert.equal(calls.length,1)
})
test("result controls distinguish the current role from the change and ask before revealing the wider ring",()=>{
 const read=f=>readFileSync(new URL("../web/"+f,import.meta.url),"utf8")
 const source=[read("shell.html").split("<script>")[2],read("engine.js"),...["intake","application","flow"].map(f=>read(f+".js"))].join("\n")
 const result={query:"Claims Representative",currentTitle:"Customer Support Specialist",radius:25,expandedRadius:35,jobs:[{...item("Claims Trainee","a"),track:"move"},{...item("Customer Support Specialist","b",28),track:"current",outside:true}]}
 const c=vm.createContext({DB:data("map"),document:{addEventListener(){}},result})
 const html=vm.runInContext(source+'\ns.result=result;searchComparison(result)',c)
 assert.match(html,/Customer Support Specialist/)
 assert.match(html,/data-do="scope:current"/)
 assert.match(html,/data-do="radiusmore"/)
 assert.match(html,/35 mi/)
})

test("when the local list is empty, a neighboring employer lead can be checked without implying that applications are open",async()=>{
 const r=await run(async()=>({jobs:[item("Claims Specialist","check",32,"unknown")]}),{currentTitle:""})
 assert.equal(r.expandedRadius,35)
 assert.equal(r.jobs[0].availability.status,"unknown")
 assert.equal(r.jobs[0].outside,true)
})
test("use searchable occupational names for a combined title, keeping the original history out of provider terms",async()=>{
 for(const [given,expected] of [["Teacher with executive background","Teacher"],["Security analyst in transition","Information Security Analyst"],["Benefits and recruiting specialist","Benefits Specialist"],["Federal HR specialist","Human Resources Specialist"],["My work",""]]){
  const got=await run(async()=>({jobs:[]}),{currentTitle:given})
  assert.equal(got.currentTitle,expected)
 }
})
test("support and kitchen titles reach common employer titles",async()=>{
 const {titles}=await import("../jobs.mjs")
 assert.ok(titles("Technical support technician").includes("Help Desk Technician"))
 assert.ok(titles("Kitchen Cook").includes("Line Cook"))
})
test("a radius set as a strict limit never returns an opening beyond it even from a noncompliant source",async()=>{
 const r=await run(async()=>({jobs:[item("Claims Specialist","a",30)]}),{strictRadius:true})
 assert.equal(r.jobs.length,0)
})
test("if one close tier includes all the same roles, do not spend a second query",async()=>{
 let n=0
 const r=await run(async()=>{n++;return {jobs:[]}},{title:"Cashier",currentTitle:"Retail cashier",transition:""})
 assert.equal(n,1);assert.equal(r.currentTitle,"")
})

test("start reviewing a returned transition before a slow current job feed finishes",async()=>{
 let done
 const slow=new Promise(ok=>{done=ok})
 const started=[]
 const check=matching.compareJobs(async q=>{
   if(!q.transition)await slow
   const row=item(q.transition?"Claims Trainee":"Customer Support Specialist",q.transition?"1":"2")
   return {sources:["Hirebase"],requireLive:true,jobs:[{...row,employerText:"Customer assistance, no license required."}]}
 },base,{history:"Customer service at a desk."},async rows=>{started.push(rows[0].id);return []})
 await new Promise(ok=>setImmediate(ok))
 const before=[...started]
 done()
 const out=await check
 assert.deepEqual(before,["1"])
 assert.deepEqual(out.jobs.map(j=>j.id),["1","2"])
})
