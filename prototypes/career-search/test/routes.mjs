import assert from "node:assert/strict"
import test from "node:test"
import * as api from "../jobs.mjs"
import * as match from "../matching.mjs"
import engine from "../web/engine.js"
const e=engine(api.data("map"))
const place=api.locate("Chicago, IL")
const now=new Date().toISOString()
const post={job_title:"Office Assistant",company:"Shop",date_posted:now,location:"Chicago, IL",normalized_city:"Chicago",state_code:"IL",country_code:"US",latitude:41.88,longitude:-87.63,id:1,final_url:"https://example.com/jobs/1",url:"https://example.com/other",status:"active",salary_type:"observed",salary_currency:"USD",salary_string:"$21 – $25 per hour",description:"Help callers with orders. Pay is $21 – $25 per hour.",employment_statuses:["full_time"]}
const job=(extra={})=>api.pipeJob?.({...post,...extra},place,25,["Office Assistant"])
test("JobsPipe requires active, recent, in-radius jobs and does not infer remote eligibility",()=>{
 assert.equal(job()?.source,"JobsPipe")
 for(const v of [{country_code:"UK"},{status:"closed"},{closed_at:now},{remote:true},{latitude:40},{date_posted:"2009-01-01"},{date_posted:"invalid"},{job_title:"Salesperson"},{description:""},{final_url:"http://localhost"}])assert.equal(job(v),null)
})
test("employer dollars in original units only",()=>{
 assert.deepEqual(job()?.pay,[21,25,"hour"])
 for(const v of [{salary_type:"estimated"},{salary_string:"$59,000"},{salary_currency:"CAD"},{description:"Pay not stated"},{salary_string:"$25-$20 per hour"},{salary_string:"$25,000 per month"}])assert.deepEqual(job(v).pay,[])
 assert.deepEqual(job({salary_string:"$51,936",description:"Starting salary $51,936",min_annual_salary:"51936"}).pay,[51936,51936,"year"])
})
test("employer boards require an active listing and exact local geography, and preserve the application URL",()=>{
 const spec={source:"Lever",company:"Shop",slug:"shop"}
 const r={id:"123",text:"Office Assistant",createdAt:Date.now(),categories:{location:"Chicago, IL"},country:"US",descriptionPlain:"Place orders and answer phones",hostedUrl:"https://jobs.lever.co/shop/123",salaryRange:{currency:"USD",min:22,max:23,interval:"per-hour-wage"}}
 const board=v=>api.boardJob?.(spec,{...r,...v},place,25,["Office Assistant"])
 assert.equal(board({})?.url,r.hostedUrl)
 assert.deepEqual(board({}).pay,[22,23,"hour"])
 assert.equal(board({country:"CA"}),null)
 assert.equal(board({categories:{location:"Unknown"}}),null)
 assert.equal(board({categories:{location:"Miami, FL"}}),null)
 assert.equal(board({hostedUrl:"https://other.example.com/x"}),null)
 const g=api.boardJob({source:"Greenhouse",company:"Shop",slug:"shop"},{id:4,title:r.text,location:{name:"Chicago, Illinois"},absolute_url:"https://job-boards.greenhouse.io/shop/jobs/4",content:"&lt;p&gt;Support the team&lt;/p&gt;",first_published:now},place,25,[r.text])
 assert.equal(g.source,"Greenhouse Direct")
 assert.equal(g.desc,"Support the team")
})
test("dedupes across boards by identity, location and canonical URL without collapsing distinct offices",()=>{
 const a={...post,id:"1",title:"Clerk",company:"Shop, Inc.",source:"Hirebase",url:"https://example.com/1"}
 const b={...a,id:"2",company:"Shop",source:"JobsPipe",location:"Chicago, Illinois",url:"https://example.com/2"}
 assert.equal(api.mergeOpenings?.([a,b,{...b,id:"3",location:"Evanston, IL",url:"https://example.com/3"}])?.length,2)
})
test("partial outages retain usable openings and all failures stay distinct from no supply",async()=>{
 const search=api.makeSearch({token:"",extras:async()=>({jobs:[{id:"x",title:"Office Assistant",url:"https://example.com/jobs/1",location:"Chicago, IL",company:"X",source:"JobsPipe"}],sources:["JobsPipe"]})})
 const x=await search({title:"Office Assistant",location:"Chicago, IL"}).catch(()=>null)
 assert.equal(x?.jobs[0]?.id,"x")
 assert.equal(x.partial,true)
 await assert.rejects(api.makeSearch({token:"",extras:async()=>{throw Error("offline")}})({title:"Clerk"}))
})
test("plan uses evidence, helps a desk transition and never promises a license in a month",()=>{
 const routes=e.movePlan?.({key:"warehouse",role:"Warehouse worker",office:true,history:"I tracked inventory in Excel",options:["Office Assistant"]})
 assert.equal(routes?.length,3)
 assert.deepEqual(routes.map(r=>r.id),["now","month","future"])
 assert.match(routes[1].title,/Dispatch|Scheduling|Coordinator/)
 assert.match(routes[1].weeks.join(" "),/order|schedule/i)
 assert.equal(routes[1].weeks.length,4)
 assert.ok(routes[2].steps.length>=3)
 assert.ok(!JSON.stringify(routes).match(/forklift|heavy lifting|load trucks/i))
 const other=e.movePlan({key:"product",role:"Product manager",options:["Product Manager"]})
 assert.notEqual(routes[1].weeks[0],other[1].weeks[0])
 for(const code of Object.keys(api.data('map').atlas.links)){
  const role=api.data("map").occupations[code].titles[0]
  const moves=e.movePlan({key:"o:"+code,role,options:[role]})
  assert.equal(moves.length,3);assert.ok(moves[1].weeks.every(Boolean));assert.notEqual(moves[0].title,moves[2].title)
 }
})
test("outcome feedback is tied to role and opening, with no free text or contact info sent",()=>{
 const row=e.outcome?.("month","interview",2,"JobsPipe","j123","alice@example.com")
 assert.equal(row?.interview,true)
 assert.equal(row?.rank,3)
 assert.equal(e.outcome("now","view",0,"JobsPipe","abcd12345678abcd12345678abcd1234").posting,0xabcd12345678)
 assert.equal(row.posting,undefined)
 assert.ok(!JSON.stringify(row).includes("alice"))
 assert.equal(e.outcome("unknown","offer",0,"","1"),null)
 assert.equal(e.outcome("now","other",0,"","1"),null)
})
test("Ashby skips unlisted, expired and work-from-anywhere jobs",()=>{
 const cfg={source:"Ashby",slug:"sample",company:"Sample"}
 const j={jobUrl:"https://jobs.ashbyhq.com/sample/123",title:"Office Assistant",location:"Chicago, IL",descriptionPlain:"Answer calls",isListed:true,publishedAt:now}
 const read=x=>api.boardJob?.(cfg,{...j,...x},place,25,["Office Assistant"])
 assert.equal(read({})?.source,"Ashby")
 for(const patch of [{isListed:false},{isRemote:true},{publishedAt:"2008-01-01"}])assert.equal(read(patch),null)
})
test("give each career an actionable bridge without repeating the immediate search",()=>{
 for(const [soc,role,want] of [
  ["15-1244","Systems engineer","Network Engineer"],["15-1211","Lead business systems analyst","Product Owner"],
  ["13-1071","HR benefits specialist","Benefits Analyst"],["43-4051","Customer service","Client Services Specialist"],
  ["29-2042","Emergency medical technician","Patient Care Coordinator"],["43-4051","Customer support","Claims Representative"]
 ]){
  const path=e.movePlan({key:"o:"+soc+".00",role,history:role==="Customer support"?"Insurance claims and scheduling":"",options:[role]})
  assert.equal(path[1].title,want)
  assert.equal(new Set(path.map(p=>p.title)).size,3)
  assert.ok(path[1].brief.length>50)
 }
})
test("border searches include nearby states and title variants while honoring the same radius",async()=>{
 const {pipeRequest}=await import("../feeds.mjs")
 const a=api.locate("Stevensville, MI")
 const q=pipeRequest(a,35,api.titles("Bank Teller"))
 assert.ok(q.region_or.includes("US-IN")&&q.region_or.includes("US-MI"))
 assert.ok(q.city_or.includes("South Bend"))
 assert.ok(q.job_title_or.includes("Relationship Banker"))
 assert.deepEqual(pipeRequest(a,5,["Bank Teller"]).region_or,["US-MI"])
 assert.ok(api.titles("Emergency Department Technician").includes("ER Technician"))
})
test("recognize supported experience without inventing a raise when current pay is blank",async()=>{
 const candidate={...job(),requirements:"Office assistant experience"}
 const criteria={market:{at:1,hour:[16,18,20]},history:"Office assistant experience",unit:"hour"}
 const check=async (opts,fit="supported")=>(await match.shortlist({jobs:[candidate]},{title:candidate.title,criteria:{...criteria,...opts}},async()=>[{fit,index:0,id:candidate.id,reason:"Office experience"}])).jobs[0].screen
 const row=await check({})
 assert.equal(row.experienceFit,true)
 assert.equal(row.match,false)
 assert.equal(row.raise,false)
 assert.ok(!(await check({floor:28})).experienceFit)
 assert.ok(!(await check({},"unknown")).experienceFit)
})
test("every supported occupation yields three distinct searches within the feed title limit",()=>{
 for(const code of Object.keys(api.data('map').atlas.links)){
  const title=api.data("map").occupations[code].titles[0], key="o:"+code, f=e.form(key,title)
  for(const [level,goal,count] of [[1,0,1],[2,1,2],[3,2,3],[0,1,1]]){
   const list=e.routes(f,goal,"","",goal===2?f.tasks.at(-1):"",f.tasks.slice(0,count).map((_,i)=>i),f.tasks[0],level,false)
   const names=e.movePlan({key,role:title,options:list.map(r=>r.name),history:f.tasks.slice(0,count).join(" "),level}).map(m=>m.title)
   assert.equal(new Set(names.map(e.norm)).size,3,code)
   assert.ok(names.every(t=>t.length<=92&&api.titles(t).length),code)
  }
 }
})
test("practice builds a related skill without jumping to a higher grade first",()=>{
 for(const [key,role,expected] of [
   ["o:43-5071.00","Warehouse inventory clerk","Dispatch Coordinator"],
   ["product","Product manager","Growth Product Manager"],
   ["o:31-9092.00","Medical assistant","Patient Care Coordinator"],
   ["o:53-3033.00","Route driver","Transportation Coordinator"],
   ["o:43-3031.00","Bookkeeper","Accounts Receivable Specialist"],
   ["o:25-2021.00","Elementary teacher","Training Specialist"],
   ["o:15-1232.00","IT support technician","Desktop Support Technician"]
 ]){
  const paths=e.movePlan({key,role,options:[role,"Principal Product Manager"]})
  assert.equal(paths[1].title,expected)
  assert.equal(new Set(paths.map(p=>p.title)).size,3)
 }
})
