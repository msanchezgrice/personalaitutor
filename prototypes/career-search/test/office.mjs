import {test} from "node:test"
import assert from "node:assert/strict"
import {inspect,probeTarget} from "../availability.mjs"
import {earlyOpening,compareJobs} from "../matching.mjs"
const url="https://www.randstadusa.com/jobs/308/ab_1234567/accounting-specialist_atlanta/"
const job={title:"Accounting Specialist",company:"Randstad USA",location:"Atlanta, Georgia",url}
const desc="Process invoices and match them against purchase orders. Reconcile vendor statements and handle accounts payable. ".repeat(5)
const raw={"@type":"JobPosting",title:job.title,description:desc,url,identifier:{value:"AB_1234567"},datePosted:new Date().toISOString(),validThrough:new Date(Date.now()+86400000).toISOString(),employmentType:["TEMPORARY","FULL_TIME"],hiringOrganization:{name:job.company},jobLocation:{address:{addressLocality:"Atlanta",addressRegion:"GA",addressCountry:"US"}},baseSalary:{currency:"USD",value:{minValue:25,maxValue:30,unitText:"HOUR"}}}
const page=(j,button='',row=job)=>inspect(row,async()=>new Response('<link rel="canonical" href="'+row.url+'"><script type="application/ld+json">'+JSON.stringify(j)+'</script>'+button))
test("staffing rates require the same live job, USD, city, agency and application ID",async()=>{
 const cta='<a aria-disabled="false" href="/jobs/apply/308/AB_1234567/">Apply</a>'
 const j=await page(raw,cta)
 assert.equal(j.status,'open')
 assert.equal(j.commitment,'Contract')
 assert.deepEqual(j.band,[25,30,'hour'])
 assert.notEqual((await page(raw,cta.replace('1234567','9999999'))).status,'open')
 assert.notEqual((await page(raw,cta.replace('false','true'))).status,'open')
 assert.notEqual((await page({...raw,jobLocation:{address:{addressLocality:"Atlanta",addressRegion:"TX"}}},cta)).status,'open')
 assert.notEqual((await page({...raw,validThrough:'2020-01-01'},cta)).status,'open')
 assert.equal((await page({...raw,baseSalary:{...raw.baseSalary,currency:'CAD'}},cta)).band,undefined)
 assert.equal(probeTarget(url.replace(".com/",".com.bad.net/")),null)
 assert.equal(probeTarget(url+"?next=/admin"),null)
})
test("Robert Half primary posting is a lead until the browser confirms the application",async()=>{
 const row={...job,url:"https://www.roberthalf.com/us/en/job/atlanta-ga/accounting-specialist/00900-0013500000-usen",company:"Robert Half"}
 const v={...raw,employmentType:"Temp to Perm",url:undefined,hiringOrganization:{name:row.company},baseSalary:{currency:"USD",value:{minValue:"25",maxValue:"29",unitText:"Hourly"}}}
 const r=await page({mainEntity:v},'',row)
 assert.equal(r.status,"posted")
 assert.deepEqual(r.band,[25,29,"hour"])
 assert.notEqual((await page({mainEntity:{...v,title:"Bookkeeper"}},'',row)).status,'posted')
})
test("office aliases must describe the requested work and meet the floor before appearing",async()=>{
 const q={title:"Accounts Payable Specialist",radius:25,location:"Atlanta, GA",focused:true},p={history:"I match purchase orders and vendor payments.",floor:22,unit:"hour"}
 const j={...job,id:"1",desc,employerText:desc,availability:{status:"open"},distance:6,pay:[25,30,"hour"],listed:true}
 assert.ok(earlyOpening(j,q,p))
 assert.equal(earlyOpening({...j,desc:"Support audit",employerText:"Report on invoices and audits"},q,p),undefined)
 assert.equal(earlyOpening({...j,pay:[21,32,"hour"]},q,p),undefined)
 assert.equal(earlyOpening({...j,title:"Accounting Manager"},q,p),undefined)
 const med={...q,title:"Medical Receptionist"}
 assert.equal(earlyOpening({...j,title:"Front Desk Coordinator"},med,p),undefined)
 assert.ok(earlyOpening({...j,title:"Front Desk Coordinator",desc:"Check in dental patients and schedule appointments",employerText:"Check in dental patients and schedule appointments"},med,p))
 assert.equal((await compareJobs(async()=>({jobs:[j]}),q,p)).jobs.length,1)
})

test("an office administrator is relevant only with administrative work, location and a current job-specific application",async()=>{
 const row={...job,title:"Office Personnel Administrator (Full Time)",company:"Compass Group",url:"https://jobs.compassgroupcareers.com/United_States/job/Atlanta-OFFICE-GA-30303/1457878700/"}
 const meta=Object.entries({addressLocality:"Atlanta",addressRegion:"GA",addressCountry:"US",hiringOrganization:row.company,datePosted:new Date().toUTCString()}).map(([k,v])=>'<meta itemprop="'+k+'" content="'+v+'">').join("")
 const body='<link rel="canonical" href="'+row.url+'">'+meta+'<a href="/talentcommunity/apply/1457878700/?locale=en_US">Apply now »</a><span itemprop="title">'+row.title+'</span><span itemprop="description">Pay Range: $20.00 to $25.00 per hour. '+("Provide administrative support with filing, records and phone calls. ").repeat(8)+'Full-time and part-time positions are offered the following benefits: a savings plan.</span>'
 const probe=html=>inspect(row,async()=>new Response(html))
 const live=await probe(body)
 assert.equal(live.status,"open")
 assert.equal((await probe(body.replace("apply/1457878700","apply/1111111100"))).status,"unknown")
 const {readPage}=await import("../employer-pages.mjs")
 const result=await readPage({...row,at:Date.now()},true,()=>live)
 assert.deepEqual(result.pay,[20,25,"hour"])
 const q={title:"Administrative Assistant",focused:true,radius:25,location:"Atlanta, GA"},p={floor:20,unit:"hour"}
 assert.ok(earlyOpening({...result,distance:2},q,p))
 assert.equal(earlyOpening({...result,distance:2,employerText:"Run a sales team."},q,p),undefined)
})
test("contract posting pay needs an intact application form and an explicit base rate",async()=>{
 const row={...job,title:"Accountant II",company:"Focus People",url:"https://www.focuspeople.com/jobs/accountant-ii-12345/"}
 const rawJob={...raw,url:row.url,title:row.title,baseSalary:undefined,hiringOrganization:{name:row.company},description:"Pay Rate: $23.00–$25.00 per hour. "+desc,employmentType:"CONTRACTOR"}
 const form='<form id="matador-application-form" action="https://www.focuspeople.com/matador/api/application"><input type="submit" value="Submit Application"></form>'
 assert.deepEqual((await page(rawJob,form,row)).band,[23,25,"hour"])
 assert.equal((await page(rawJob,form.replace("<input","<input disabled"),row)).status,"unknown")
 assert.equal((await page({...rawJob,description:desc+"Up to $25 per hour"},form,row)).band,undefined)
})


test("a medical front desk job can state the schedule in the next bullet",async()=>{
 const {startingRate}=await import("../posting.mjs")
 const text="Greet patients and confirm appointments. Compensation of $23.00 per hour - Schedule: weekends."
 assert.deepEqual(startingRate(text).pay,[23,23,"hour"])
 assert.equal(startingRate("Compensation of $23.00 per hour - $30 per week"),null)
 const q={title:"Medical Receptionist",location:"Atlanta, GA",radius:15,focused:true}
 const row={...job,title:"Weekend MRI Center Receptionist",desc:text,employerText:text,availability:{status:"open"},distance:12}
 assert.ok(earlyOpening(row,q,{history:"I check in patients"}))
 assert.equal(earlyOpening({...row,title:"Weekend Spa Receptionist"},q,{}),undefined)
})
test("a live staffing application can supply the hourly band only for the same job and visible amount",async()=>{
 const applyUrl="https://www.randstadusa.com/jobs/apply/308/AB_1234567/"
 const jobData={applyUrl,atsReference:"AB_1234567",lobId:308,detailsUrl:url,title:job.title,description:desc,
   type:"Temp to Perm",createdDate:Date.now(),expireDate:Date.now()+10000,isRemote:false,quantity:1,
   jobLocation:{city:"Atlanta",stateAbbreviation:"GA"},salary:{min:25,max:30,type:"per hour",currency:"USD"}}
 const run=(diff={})=>inspect(job,async target=>target===applyUrl?
   new Response('<form name="application-form">$25 - $30 per hour</form><script>window.__ROUTE_DATA__ = '+JSON.stringify({jobData:{...jobData,...diff}})+';\n</script>'):new Response("",{status:404}))
 assert.deepEqual((await run()).band,[25,30,"hour"])
 for(const diff of [{atsReference:"AB_7654321"},{quantity:0},{expireDate:1},{salary:{...jobData.salary,min:18}}])
  assert.notEqual((await run(diff)).status,"open")
})


test("hotel desk pay requires a matching property with an active application form",async()=>{
 const j={...job,url:"https://careers.hireology.com/testhotel/123456/description",company:"Test Hotel",title:"Front Desk Agent"}
 const data={...raw,title:j.title,url:j.url,hiringOrganization:{name:j.company},baseSalary:{currency:"USD",value:{value:16,unitText:"hour"}}}
 const form='<a>APPLY NOW</a><form data-qa-id="apply-form"></form>'
 assert.deepEqual((await page(data,form,j)).band,[16,16,"hour"])
 assert.notEqual((await page(data,'<a>APPLY NOW</a>',j)).status,"open")
 assert.notEqual((await page(data,form,{...j,company:"Other"})).status,"open")
})

import {postingPoint} from "../employer-pages.mjs"
test("unknown municipalities do not take down the other employer pages",()=>{
 assert.equal(postingPoint({location:"Unknown, Georgia"}),undefined)
 assert.equal(postingPoint({location:"Chamblee, Georgia",postal:"30341"}).abbr,"GA")
 assert.equal(postingPoint({location:"Chamblee, Georgia",postal:"10001"}),undefined)
})
import {paylocityBase} from "../availability.mjs"
test("only an explicit employer hourly range is counted, excluding sign-on bonuses",()=>{
 const pay="Why Join Test Clinic? $18-$20/hr depending on experience $500.00 sign-on bonus after 90 days"
 assert.deepEqual(paylocityBase(pay),[18,20,"hour"])
 assert.equal(paylocityBase(pay.replace("hr","month")),undefined)
 assert.equal(paylocityBase(pay.replace("$18","Up to $18")),undefined)
 assert.equal(paylocityBase(pay+" or $15-$18/hr"),undefined)
})
import {evaluateJob} from "../matching.mjs"
test("a lift limit isn't a maximum wage",()=>{
 const base={title:"Part-time clinic receptionist",availability:{status:"open",commitment:"Part-time"},listed:true,pay:[18,20,"hour"],payEvidence:"$18-$20/hr"}
 assert.equal(evaluateJob({...base,desc:"Occasional lifting up to 20 pounds."}).advertised,true)
 assert.equal(evaluateJob({...base,desc:"Pay up to $20 per hour."}).advertised,false)
})
