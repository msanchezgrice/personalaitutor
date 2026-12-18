import test from "node:test"
import assert from "node:assert/strict"
import {compareJobs,earlyOpening} from "../matching.mjs"
import engine from "../web/engine.js"
import {data} from "../jobs.mjs"

const q={title:"Receptionist",location:"Atlanta, GA",radius:25,focused:true}
const c={unit:"hour",floor:21,history:"I answer phones and book appointments."}
function job(n,patch={}){
  return {id:String(n),url:"https://example.com/jobs/"+n,title:"Receptionist",company:"Office "+n,
    location:"Atlanta, GA",distance:n,availability:{status:"open"},pay:[21,24,"hour"],listed:true,
    desc:"Answer phones and book appointments.",requirements:"Answer phones", ...patch}
}
const search=(rows,criteria=c,options=q)=>compareJobs(async()=>({jobs:rows}),options,criteria)
test("starting pay and radius bind even with no secondary checkboxes",async()=>{
 const rows=[job(1),job(2,{pay:[15,25,"hour"]}),job(3,{pay:[]}),job(4,{pay:[45000,null,"year"]}),job(5,{estimated:true}),job(6,{exactMiles:25.2}),job(7,{pay:[null,29,"hour"]}),job(8,{rateNote:"Conflicting rates"})]
 assert.deepEqual((await search(rows)).jobs.map(x=>x.id),["1"])
 assert.deepEqual((await search([job(3,{pay:[]})],{...c,floor:""})).jobs.map(x=>x.id),["3"])
})
test("a partial search cannot leak a lower rate or a job in a different field",()=>{
 for(const j of [job(3,{pay:[15,25,"hour"]}),job(1,{title:"Customer Service - Self Storage Manager"})])
    assert.equal(earlyOpening(j,q,c),undefined)
})
test("group repeat sites and keep relevant openings, including a nearby matching title",async()=>{
 const rows=[job(1),job(2,{company:"Office 1"}),job(3,{title:"Customer Service - Self Storage Manager"}),job(4,{title:"Medical Receptionist"}),job(5,{title:"Retail Sales Associate"}),job(6,{title:"Senior Receptionist Supervisor"})]
 const result=await search(rows)
 assert.deepEqual(result.jobs.map(x=>x.id).sort(),["1","4"])
})
test("the search distinguishes a deliberate choice, fresh draft and outbound click from an automatic view",()=>{
 const e=engine(data("map"))
 for(const action of ["results","choice","drafted","employer"])assert.equal(e.outcome("now",action,0,"Hirebase","a".repeat(32))?.[action],true)
})

import {inspect} from "../availability.mjs"
test("confirm only a live, external Dayforce form in the correct city",async()=>{
 const j=job(1,{title:"Front Desk Agent",url:"https://jobs.dayforcehcm.com/en-US/hotel/CANDIDATEPORTAL/jobs/39178"})
 const check=p=>inspect(j,async()=>new Response('<html><script type="application/json">'+JSON.stringify({props:{pageProps:{jobData:{
   jobPostingId:39178,jobTitle:j.title,isInternal:false,postingStatus:1,postingStartTimestampUTC:new Date().toISOString(),
   jobApplicationTemplateId:27,canApplyAgain:true,postingLocations:[{cityName:"Atlanta",stateCode:"GA",isoCountryCode:"US"}],
   jobPostingContent:{jobDescription:"Check in hotel guests and manage reservations. ".repeat(18)},...p}}}})+'</script></html>'))
 assert.equal((await check({})).status,"open")
 const rate={name:"HiringRate",type:"currency",value:18},hourly={name:"PayType",value:"Hourly"}
 const pay={isoCurrencyRegion:"USD",jobPostingAttributes:[hourly,rate]}
 assert.deepEqual((await check(pay)).band,[18,18,"hour"])
 for(const patch of [{isoCurrencyRegion:"CAD"},{jobPostingAttributes:[rate]},{jobPostingAttributes:[hourly,rate,rate]},{jobPostingAttributes:[hourly,{...rate,value:47000}]}])
   assert.equal((await check({...pay,...patch})).band,undefined)
 for(const patch of [{jobPostingId:2},{isInternal:true},{postingStatus:0},{postingLocations:[]},{jobApplicationTemplateId:null},{postingExpiryTimestampUTC:"2020-01-01"}])assert.notEqual((await check(patch)).status,"open")
})
test("an external Oracle requisition alone is a lead, not proof of open applications",async()=>{
 const j=job(1,{title:"Dock Associate",url:"https://example.fa.ocs.oraclecloud.com/hcmUI/CandidateExperience/en/sites/CX_1/job/12345"})
 const check=p=>inspect(j,async()=>Response.json({items:[{
   Id:"12345",Title:j.title,ExternalPostedStartDate:new Date().toISOString(),PrimaryLocationCountry:"US",PrimaryLocation:"Atlanta, GA, United States",
   ExternalDescriptionStr:"Assist customers and track deliveries. ".repeat(18),...p}]}))
 assert.equal((await check({})).status,"posted")
 assert.notEqual((await check({Id:"99999"})).status,"posted")
 assert.notEqual((await check({ExternalPostedEndDate:"2020-01-01"})).status,"posted")
})
test("a separate supplemental national provider can supply jobs even on a dedicated title plan",async()=>{
 const {makeSearch}=await import('../jobs.mjs')
 const lookup=makeSearch({dedicated:true,token:'primary',supplementToken:'extra',local:false,
   request:async()=>Response.json({jobs:[]}),extras:async({token})=>({jobs:token==='extra'?[job(2)]:[],sources:["JobsPipe"]})})
 assert.equal((await lookup(q)).jobs.length,1)
})

test("the employer’s Ashby board can confirm the exact posting, location and active application",async()=>{
 const id="4528ad65-7e5a-4663-af05-d32800eb2c67",url="https://jobs.ashbyhq.com/company/"+id
 const j=job(1,{url,location:"Peachtree Corners, Georgia"})
 const check=p=>inspect(j,async()=>Response.json({jobs:[{
   id,jobUrl:url,title:"Receptionist",location:"Atlanta Office",employmentType:"Contract",isListed:true,isRemote:false,
   descriptionPlain:"Work in Peachtree Corners, Georgia. Compensation of $23.00 per hour. "+"Answer phones and handle appointments. ".repeat(11),
   applyUrl:url+"/application",...p}]}))
 const verified=await check({})
 assert.equal(verified.status,"open")
 assert.equal(verified.commitment,"Contract")
 for(const patch of [{title:"Manager"},{id:"bad"},{isListed:false},{applyUrl:"https://example.com"},{descriptionPlain:"Atlanta GA only. ".repeat(40)}])assert.notEqual((await check(patch)).status,"open")
})
test("a hard hourly floor accepts a stated hourly contract rate but never assumes a raise or full-time hours",async()=>{
 const j=job(2,{employerText:"Contract position. Compensation of $23.00 per hour. Weekend work.",pay:[],listed:false,availability:{status:"open",commitment:"Contract"}})
 const lookup=async()=>({jobs:[j],requireLive:true})
 const r=await compareJobs(lookup,q,{...c,currentPay:18})
 assert.equal(r.jobs.length,1)
 assert.equal(r.jobs[0].screen.raise,false)
 assert.equal(r.jobs[0].kind,"Contract")
 assert.equal((await compareJobs(lookup,q,{...c,floor:24})).jobs.length,0)
})
test("combine repeated branches of a warehouse employer without collapsing different firms",async()=>{
 const items=[job(1,{title:"DC Warehouse Associate",company:"A, Inc."}),job(2,{title:"Warehouse Worker",company:"A"}),job(3,{title:"Warehouse Worker",company:"B"})]
 const result=await search(items,c,{...q,title:"Warehouse Associate"})
 assert.equal(result.jobs.length,2)
 assert.ok(result.jobs.some(j=>j.company==="B"))
})
test("removing a minimum is a separate search, never silently mixed with matching pay",async()=>{
 const items=[job(1,{pay:[]}),job(2,{pay:[17,25,"hour"]}),job(3,{title:"Storage Manager"})]
 const result=await search(items)
 assert.deepEqual(result.jobs,[])
 assert.equal(result.belowFloor,1)
 assert.equal(result.unconfirmedPay,1)
})


test("office work on the full map cannot turn into storage management even with no wage floor",async()=>{
 const j=job(1,{title:"Customer Service - Self Storage Manager"})
 const r=await search([j],{...c,floor:""},{...q,title:"Administrative Assistant",focused:false,entry:true,compare:true})
 assert.deepEqual(r.jobs,[])
})

test("city searches use city coordinates, while an explicit ZIP keeps its own origin",async()=>{
 const {locate,distance}=await import("../jobs.mjs")
 const atl=locate("Atlanta, GA")
 assert.ok(distance(atl,33.749,-84.388)<1)
 assert.deepEqual(atl,locate("Atlanta Georgia"))
 assert.ok(distance(locate("30319"),atl.lat,atl.lng)>7)
 const nw=locate("Acworth, GA")
 assert.ok(distance(atl,nw.lat,nw.lng)>25)
})

test("a verified Paylocity pay field survives when the structured description lacks pay",async()=>{
 const j=job(1,{title:"Front Desk Agent",url:"https://recruiting.paylocity.com/Recruiting/Jobs/Details/4733390"})
 const check=pay=>inspect(j,async()=>new Response('<html><script type="application/ld+json">'+JSON.stringify({"@type":"JobPosting",title:j.title,description:"Welcome guests and check hotel reservations. ".repeat(20)})+'</script><h1>Front Desk Agent</h1>Atlanta, GA '+ "Hotel customer service. ".repeat(30)+'<div class="job-listing-header">Salary Description</div><div>'+pay+'</div><button>Apply</button></html>'))
 const match=await check("$14 to $16 Per Hour")
 assert.equal(match.status,"open")
 assert.deepEqual(match.band,[14,16,"hour"])
 assert.equal((await check("Up to $23 per hour with tips")).band,undefined)
})

test("after an account claim reopen the selected draft only when it belongs to the signed-in user",()=>{
 const app=engine(data("map"))
 const saved=[{job:{id:"mine"}}]
 assert.equal(app.afterLogin("draft","mine",saved,true),"draft")
 assert.equal(app.afterLogin("draft","other",saved,true),"library")
 assert.equal(app.afterLogin("checkout","next",saved,true),"wall")
 assert.equal(app.afterLogin("checkout","mine",saved,true),"draft")
 assert.equal(app.afterLogin("draft","mine",[],true),null)
 assert.equal(app.afterLogin("draft","mine",saved,false),null)
})

test("a pasted posting is a private drafting source, never a live match or an outbound fetch",async()=>{
 const {pastedJob,verifyJob,summarize}=await import("../jobs.mjs")
 const value={company:"Hometown Dental",title:"Receptionist",description:"Confirm patient visits, maintain the appointment calendar and coordinate handoffs to other staff. Hourly rate: $21 to $23 per hour.",url:"https://careers.example.org/team/apply"}
 const j=pastedJob({...value,availability:{status:"open"},id:'override',pay:[72]})
 assert.equal(j.availability.status,"provided")
 assert.deepEqual(j.pay,[21,23,"hour"])
 assert.equal(j.pasted,true)
 assert.equal(j.url,value.url)
 assert.equal(j.id,pastedJob({...value,title:" Receptionist "}).id)
 assert.notEqual(j.id,pastedJob({...value,company:"Other"}).id)
 assert.equal(summarize(j).desc,undefined)
 assert.equal((await verifyJob(j,()=>assert.fail("no fetch"))).id,j.id)
 assert.equal(pastedJob({...value,url:""}).url,"")
 for(const patch of [{company:" "},{description:"https://jobs.example.org"},{title:""},{url:"javascript:alert(1)"},{url:"https://someone@some.where/x"},{url:"http://127.0.0.1/"},{description:"a".repeat(12010)}])
  assert.throws(()=>pastedJob({...value,...patch}),e=>e.status===400)
})

test("pasting employer section headings keeps the requirements together",async()=>{
 const {pastedJob}=await import("../jobs.mjs")
 const j=pastedJob({company:"Town Office",title:"Office clerk",description:"Answer the main phone and direct visitors to the right office.\nQualifications\nEducational/Training Requirements/Experience (What Your Background Should Look Like)\nHigh School Diploma or GED\nExperience in a customer service role preferred\nMinimum Skills, Knowledge & Ability Requirements\nStrong organizational skills\nBenefits\nFree parking"})
 assert.match(j.requirements,/^High School Diploma or GED[. ]+Experience/)
 assert.match(j.requirements,/Strong organizational skills/)
 assert.doesNotMatch(j.requirements,/Training Requirements|Free parking|Your Background/)
})

test("a focused bank teller search does not count a sales banker as a teller",async()=>{
 const roles=["Full-Time Teller","Relationship Banker","Relationship Banker III"]
 const page=await search(roles.map((title,i)=>job(i+1,{title})),{unit:"hour",history:"I cash checks and take deposits."},{...q,title:"Bank Teller"})
 assert.deepEqual(page.jobs.map(j=>j.title),["Full-Time Teller"])
})
test("commission upside does not erase or add to an explicit full-time hourly base",async()=>{
 const desc="Full time. Commission based position. You can earn $16.00 to $21.00 per hour in base pay, plus up to $18,000 in commissions."
 const listed=job(1,{desc,employerText:desc,availability:{status:"open"},pay:[16,21,"hour"],payEvidence:"Base Pay $16.00 to $21.00 per hour"})
 assert.equal((await search([listed],{unit:"hour",floor:16})).jobs.length,1)
 assert.equal((await search([listed],{unit:"hour",floor:17})).jobs.length,0)
 assert.equal((await search([{...listed,payEvidence:""}],{unit:"hour",floor:16})).jobs.length,0)
})
