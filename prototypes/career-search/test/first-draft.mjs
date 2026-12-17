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
