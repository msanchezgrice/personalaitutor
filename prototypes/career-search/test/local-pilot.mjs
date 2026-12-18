import test from "node:test"
import assert from "node:assert/strict"
import {pageRecord,searchCareers} from "../employer-pages.mjs"
import {locate} from "../jobs.mjs"
import {officeMatch} from "../office-boards.mjs"
import {boardSources} from "../catalog.mjs"
test("route a banking or medical query to relevant local boards and send only the city",async()=>{
 const urls=[]
 await searchCareers(locate("Atlanta, GA"),["Bank Teller","Medical Receptionist","Accounts Payable Specialist"],true,null,async(url,init)=>{
  urls.push([url,JSON.parse(init.body).searchText])
  return Response.json({jobPostings:[]})
 })
 for(const id of ["pnc","fifththird","truist","wellstar","ghr"])assert(urls.some(([u,q])=>q==="Atlanta"&&u.startsWith("https://"+id+".")),id)
})
test("include new employer directories",()=>{
 for(const slug of ["relaypayments","benchmarkpt","bdainc"])assert(boardSources.some(x=>x.slug===slug),slug)
})
test("require medical scheduling evidence for a generic Front Desk title",()=>{
 const match=text=>officeMatch("Medical Receptionist",{title:"Front Desk",availability:{status:"open"},desc:text,employerText:text,requirements:text})
 assert.equal(match("Check in patients, update medical records and schedule visits."),true)
 assert.equal(match("Check in hotel guests and schedule events."),false)
})
test("exclude hiring holds even when an old Apply button remains",()=>{
 const row={url:"https://nanahealthcare.applytojob.com/apply/ojJoIMfub7/Office-Assistant-Operations-Support",company:"NANA",title:"Office Assistant",location:"Atlanta, GA"}
 const check=status=>pageRecord(row,{url:row.url,buttons:["Apply"],text:"Office Assistant Atlanta GA "+status+" Manage daily schedules and records.".repeat(18)},Date.now())
 assert(check("Join the team."))
 assert.equal(check("Hiring for this position has been put on hold at this time."),undefined)
})
import {workweek} from "../requirements.mjs"
import {inspect} from "../availability.mjs"
test("explicit no weekends does not cancel an otherwise complete Monday-Friday schedule",()=>{
 const classify=extra=>workweek({availability:{status:"open"},title:"Front Desk",employerText:"No nights, weekends, or holiday shifts. Type: Full-time Schedule: 8-hour shift Monday to Friday No weekends. "+extra})
 assert.equal(classify(""),"confirmed")
 assert.equal(classify("No weekends off until January."),"conflict")
 assert.equal(classify("Occasional Saturdays required."),"conflict")
 assert.equal(classify("Weekend shifts in December."),"conflict")
})
test("hourly DOE salary remains a range, but bonuses and estimates do not pass",async()=>{
 const j={url:"https://recruiting.paylocity.com/recruiting/jobs/Details/4416141/Atlanta-Fibroid-Center/Front-Desk",location:"Lawrenceville, GA",title:"Front Desk"}
 const check=pay=>inspect(j,async()=>new Response('<button>Apply</button>Front Desk Lawrenceville GA '+ 'Schedule appointments and manage patient records. '.repeat(22)+'<div class="job-listing-header">Salary Description</div><div>'+pay+'</div>'))
 assert.deepEqual((await check("$20-$22 hourly, DOE")).band,[20,22,"hour"])
 assert.equal((await check("$20-$22 hourly, bonus included")).band,undefined)
 assert.equal((await check("Estimated $20-$22 hourly, DOE")).band,undefined)
})
