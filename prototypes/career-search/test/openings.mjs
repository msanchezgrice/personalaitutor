import test from "node:test"
import assert from "node:assert/strict"
import * as directory from "../directory.mjs"
import {locate} from "../jobs.mjs"
import {readFileSync} from "node:fs"

test("show a current title match immediately even when another employer is still responding",async()=>{
 const emitted=[],lookedUp=[]
 const now=Date.parse("2026-12-17T00:00:00Z")
 const index=[{provider:"greenhouse",slug:"demo",name:"Atlas",jobs:[
  ["10011","Senior Technical Product Manager","Austin, TX","2026-12-12"],
  ["10012","Senior Product Manager","Austin, TX","2026-12-13"],
  ["10013","Senior Product Manager","Dallas, TX","2026-12-11"],
  ["10014","Senior Product Manager","Austin, TX","2026-10-01"],
  ["10015","Product Marketing Manager","Austin, TX","2026-12-11"]
 ]}]
 let finish
 const slow=new Promise(ok=>{finish=ok})
 const jobs=directory.namedOpenings(index,locate("78759"),25,["Senior Product Manager"],row=>emitted.push(row.id),async rec=>{
   lookedUp.push(rec.id)
   if(rec.id==="10012")return slow
   return {...rec,availability:{status:"open"}}
 },now)
 await new Promise(ok=>setImmediate(ok))
 assert.deepEqual(emitted,["10011"])
 finish(null)
 assert.deepEqual((await jobs).map(j=>j.id),["10011"])
 assert.deepEqual(lookedUp.sort(),["10011","10012"])
})
const read=path=>readFileSync(new URL(path,import.meta.url),"utf8")
test("the browser consumes checked postings before final ranking and can cancel an old search",()=>{
 const web=read("../web/events.js")
 const api=read("../../../apps/web/app/api/tools/job-studio/[action]/route.ts")
 for(const src of [web,api])assert.ok(src.includes("application/x-ndjson"))
 assert.ok(web.includes("cancelSearch"))
 assert.ok(!web.includes("const morePages=await"))
})
test("sign in and sign up show progress, preserve a job search return, and do not strand users on a blank panel",()=>{
 for(const mode of ["in","up"]){
  const page=read("../../../apps/web/app/sign-"+mode+"/[[...sign-"+mode+"]]/page.tsx")
  assert.match(page,/signedin=1/)
  assert.ok(page.indexOf("<AuthWidgetFallback")<page.indexOf("<AuthPageTracking"))
  assert.doesNotMatch(page,/Pick up your next lesson/)
 }
 const fallback=read("../../../apps/web/components/auth-widget-fallback.tsx")
 assert.match(fallback,/MutationObserver/)
 assert.doesNotMatch(fallback,/key mismatch|Open Production/)
})

test("server previews contain only a checked link, title, employer and place with intact user limits",async()=>{
 const search=await import("../matching.mjs")
 const job={id:"job",title:"Clerk",company:"Store",source:"Board",location:"Austin, TX",distance:8,availability:{status:"open"},url:"https://example.org/open",pay:[21,25,"hour"],listed:true,kind:"On site",desc:"Duties",requirements:"Company requirements"}
 const query={title:"Clerk",radius:25,location:"78759",onlyTarget:true}
 const prefs={unit:"hour",floor:20}
 const preview=(j,p=prefs)=>search.earlyOpening(j,query,p)
 assert.deepEqual(preview(job),{title:job.title,company:job.company,location:job.location,url:job.url})
 for(const patch of [{url:"http://example.org"},{availability:{status:"posted"}},{exactMiles:25.01},{listed:false},{pay:[19,28,"hour"]},{location:"Austin, TX",distance:null}])assert.ok(!preview({...job,...patch}))
 assert.ok(!preview(job,{...prefs,limits:"fully remote"}))
})
test("employer text can specify a hybrid location even when a board provides only the city",async()=>{
 const {boardJob}=await import("../feeds.mjs")
 const get=content=>boardJob({source:"Greenhouse",slug:"acme",company:"Acme"},{
  id:12345,title:"Senior Product Manager",location:{name:"Austin, TX"},first_published:new Date().toISOString(),
  absolute_url:"https://job-boards.greenhouse.io/acme/jobs/12345",content
 },locate("78759"),25,null)
 const j=get("POSITION LOCATION: &amp;nbsp; This role is hybrid, based out of Austin, TX. &amp;nbsp; POSITION SUMMARY: Join our technology team.")
 assert.equal(j.kind,"Hybrid")
 assert.doesNotMatch(j.summary,/nbsp;/)
 assert.equal(get("Support our hybrid cloud products in this role.").kind,"On site")
})

test("marking a job applied or undoing it starts the new screen at its heading",async()=>{
 const {runInNewContext}=await import("node:vm")
 const source=read("../web/events.js")
 const handler=source.slice(source.indexOf("async function click(ev)"),source.indexOf("function warehouse()"))
 for(const action of ["applied","undoapply"]){
   let stage,view
   const click=runInNewContext(handler+"\nclick",{
     editing:false,s:{step:"handoff",job:{id:"demo"}},
     call:async(op,data)=>({draft:{stage:data.stage}}),
     keepRow:d=>stage=d.stage, reportMove(){},
     go:(page,keepScroll=false)=>view={page,keepScroll}
   })
   await click({target:{closest:()=>({dataset:{do:action}})}})
   assert.equal(stage,action==="applied"?"applied":"draft")
   assert.deepEqual(view,{page:"handoff",keepScroll:false})
 }
})

test("a company name ending in punctuation does not give the application two sentence endings",async()=>{
 const {trimLeadIn}=await import("../writer.mjs")
 assert.equal(trimLeadIn("I am applying at Weee!. I have worked here."),"I am applying at Weee! I have worked here.")
 assert.equal(trimLeadIn("I am applying at Example Inc. I have worked here."),"I am applying at Example Inc. I have worked here.")
})

test("late market figures go below the open jobs and do not shift an application link",()=>{
 const browser=read("../web/events.js")
 assert.doesNotMatch(browser,/\$\("\.editSearch"\)\?\.insertAdjacentHTML/)
 assert.match(browser,/\$\("#marketAfterJobs"\)/)
})
test("the site’s smooth scrolling never delays a transition to the next page",()=>{
 const web=read("../web/events.js")
 const render=web.slice(0,web.indexOf('function fail('))
 assert.match(render,/scrollTo\(\{[^}]*behavior:\s*"instant"/)
})
test("employer details decode nested Greenhouse punctuation and omit markup",async()=>{
 const {inspect}=await import("../availability.mjs")
 const job={title:"Logistics Coordinator",location:"Hodgkins, IL",url:"https://job-boards.greenhouse.io/example/jobs/12345"}
 const check=await inspect(job,async()=>Response.json({title:job.title,location:{name:job.location},absolute_url:job.url,questions:[{label:"Name"}],content:"&lt;p&gt;Required Skills &amp;amp; Qualifications&amp;nbsp; &amp;#39;Excel&amp;#39;&lt;/p&gt;"}))
 assert.equal(check.status,"open")
 assert.equal(check.requirements,"Required Skills & Qualifications 'Excel'")
})
test("clarify the difference between a possible starting rate and a guaranteed raise",async()=>{
 const {evaluateJob}=await import("../matching.mjs")
 const run=pay=>evaluateJob({id:"x",title:"Office Clerk",desc:"Maintain records.",company:"Acme",requirements:"",pay:[...pay,"hour"],listed:true,availability:{status:"open"}},{currentPay:18,unit:"hour",floor:21})
 assert.equal(run([19,26]).money,"Starts below your target")
 assert.equal(run([19,26]).raise,false)
 assert.equal(run([19,20]).money,"Below your target")
})
test("announce each checked link without waiting for an unrelated employer check",async()=>{
 const {attachChecks}=await import("../availability.mjs")
 const jobs=[1,2].map(id=>({id,title:"Office Clerk",url:"https://job-boards.greenhouse.io/example/jobs/1234"+id}))
 const visible=[]
 let resolve
 const gate=new Promise(ok=>resolve=ok)
 const checks=attachChecks(jobs,false,j=>visible.push(j.id),async j=>{
    if(j.id===1)await gate
    return {status:"open",requirements:"Type up reception notes"}
 })
 await new Promise(ok=>setImmediate(ok))
 const first=[...visible]
 resolve()
 await checks
 assert.deepEqual(first,[2])
 assert.deepEqual(visible,[2,1])
})
test("streamed links respect restrictions that only appear in the full listing",async()=>{
 const {earlyOpening}=await import("../matching.mjs")
 const job={title:"Logistics Clerk",company:"Office",location:"Chicago, IL",source:"Hirebase",
   availability:{status:"open"},distance:3,url:"https://example.org/apply",desc:"Track parcels in a spreadsheet.",pay:[],
   employerText:"This position requires heavy lifting and regular forklift work."}
 assert.equal(earlyOpening(job,{title:"Logistics Clerk",transition:"logistics",location:"Chicago, IL",radius:25},{office:true}),undefined)
})
test("initial employer checks use the same related titles as the selected transition",async()=>{
 const {firstOpenings}=await import("../jobs.mjs")
 const query={title:"Logistics Clerk",transition:"logistics",location:"60540",radius:25,entry:true}
 const fake=(index,p,r,queries)=>queries
 const titles=await firstOpenings(query,undefined,fake)
 assert.ok(titles.includes("Logistics Coordinator"))
 assert.deepEqual(await firstOpenings({...query,entry:false},undefined,fake),["Logistics Clerk"])
})
