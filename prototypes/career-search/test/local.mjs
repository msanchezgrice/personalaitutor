import test from 'node:test'
import assert from 'node:assert/strict'
import {locate} from '../jobs.mjs'
import {smartJob,localTerms} from '../local.mjs'
import {programJob,programTypes,programUrl} from '../programs.mjs'
import {probeTarget,inspect} from '../availability.mjs'
import {shortlist,evaluateJob} from '../matching.mjs'

const past=n=>new Date(Date.now()-n*86400000).toISOString()
const city=locate("Denver, CO")
const url="https://jobs.smartrecruiters.com/Expeditors/744000000000012-office"
const role={id:"744000000000012",active:true,visibility:"PUBLIC",releasedDate:past(2),postingUrl:url,applyUrl:url+"/apply",name:"Office Clerk",company:{name:"Expeditors"},
 location:{city:"Denver",region:"CO",country:"US"},jobAd:{sections:{jobDescription:{text:"<p>Customer service. Pay range: $21.50–$26 per hour.</p>"},qualifications:{text:"Customer service."}}}}
test("employer board needs an active, local, public listing with a matching application",()=>{
 const job=smartJob("Expeditors",role,city,25)
 assert.equal(job.availability.status,"open")
 assert.deepEqual(job.pay,[21.50,26,"hour"])
 for(const overrides of [{active:false},{visibility:"PRIVATE"},{releasedDate:past(31)},{applyUrl:url.replace("012","033")},{location:{...role.location,city:"Boulder"}},{location:{...role.location,remote:true}}])
   assert.equal(smartJob("Expeditors",{...role,...overrides},city,5),undefined)
 assert.equal(smartJob("Unknown",role,city,5),undefined)
 assert.ok(localTerms("Warehouse clerk").includes("Operations Clerk"))
})
const tech="https://careers.safelite.com/auto-glass-installation-technician-trainee/job/"+"B".repeat(32)
const json=d=>'<script type="application/ld+json">'+JSON.stringify({"@type":"JobPosting",...d})+'</script>'
const job={title:"Auto Glass Installation Technician Trainee",url:tech,identifier:{value:"JR8991"},datePosted:past(2),jobLocation:{address:{addressCountry:"US",addressLocality:"Denver",addressRegion:"CO"}},directApply:true,description:"Paid training, starting at $23.20/hour. After training earn $28/hour."}
const link='<a href="https://belron.wd3.myworkdayjobs.com/Test/job/Denver/Test_JR8991/apply">Apply</a>'
test("training rate is the entry rate and nearby postings cannot supply the apply link",()=>{
 assert.deepEqual(programJob(tech,json(job)+link).pay,[23.2,23.2,'hour'])
 for(const override of [{validThrough:past(1)},{datePosted:past(32)},{directApply:false},{url:tech+"x"}])assert.equal(programJob(tech,json({...job,...override})+link),undefined)
 assert.equal(programJob(tech,json(job)+link.replace('8991','8992')),undefined)
 assert.ok(programTypes("Medical assistant").includes("Walgreens"))
 assert.ok(!programTypes("Product manager").includes("Safelite"))
 assert.ok(!programUrl(tech+"?from=123"))
})
test("posting probes cannot follow external arbitrary URLs",()=>{
 for(const u of ["https://example.com/job","https://jobs.lever.co.example.org/a/b","https://user@jobs.lever.co/a/b","http://jobs.lever.co/a/b","https://jobs.lever.co:8080/a/b","https://jobs.lever.co/a/%2f"])assert.equal(probeTarget(u),null)
 assert.equal(probeTarget('https://jobs.lever.co/a/b?tracking=x'),"https://jobs.lever.co/a/b")
})
const rec={company:"Example",url:"https://jobs.lever.co/example/123",title:"Member Services",location:"Denver, CO",id:"123",pay:[25,28,"hour"],listed:true,requirements:"Retail sales experience",desc:"Retail sales experience"}
const html="Member Services in Denver. "+"A day in the office. ".repeat(50)
test("removed pages, redirects, empty shells and disabled controls cannot verify availability",async()=>{
 for(const [status,body,expected] of [[404,"","closed"],[410,"","closed"],[302,"","unknown"],[429,"","unknown"],[200,html,"unknown"],[200,html+"<button disabled>Apply</button>","unknown"],[200,html+"<button>Apply</button>","open"],[200,html.replace("Denver","Miami")+"<button>Apply</button>","unknown"]]){
  const q=await inspect(rec,async(_,opts)=>{assert.equal(opts.redirect,"manual");return new Response(body,{status})})
  assert.equal(q.status,expected)
 }
})
test("a structured Workday record alone is posted, never an application check",async()=>{
 const row={...rec,url:"https://example.wd5.myworkdayjobs.com/Test/job/Denver-CO/Member-Services_R-7777"}
 const d={title:rec.title,description:html,datePosted:past(5),identifier:{value:'R-7777'}}
 assert.equal((await inspect(row,async()=>new Response(json(d)))).status,'posted')
 assert.equal((await inspect(row,async()=>new Response(json({...d,title:"Intern"})))).status,'unknown')
})
const criteria={history:"Retail sales",currentPay:17,unit:"hour"}
test("even a favorable model cannot promote an unverified or closed listing",async()=>{
 const jobs=["open","unknown","posted","closed"].map(status=>({...rec,id:status,availability:{status}}))
 const result=await shortlist({jobs,requireLive:true},{criteria,title:rec.title},async list=>list.map((j,index)=>({index,id:j.id,fit:"supported",reason:"Retail sales"})))
 assert.deepEqual(result.jobs.map(j=>j.id),['open','posted','unknown'])
 assert.deepEqual(result.jobs.map(j=>!!j.screen.match),[true,false,false])
 assert.equal(result.jobs[2].screen.raise,false)
})
test("target figures, field work and missing proof are not verified upgrades",async()=>{
 const target=evaluateJob({...rec,desc:"The targeted pay for this role is: $25 per hour."},criteria)
 assert.equal(target.raise,false)
 assert.ok(evaluateJob({...rec,title:"Auto Glass Installation Technician Trainee"},{...criteria,office:true}).gaps.length)
 const result=await shortlist({jobs:[{...rec,requirements:"",availability:{status:"open"}}],requireLive:true},{criteria,title:rec.title},async()=>{throw Error("no requirements")})
 assert.equal(result.jobs[0].screen.match,false)
})

test("keep entry programs out of senior searches and field work out of desk searches",()=>{
 assert.deepEqual(programTypes("Clinical nurse educator"),[])
 assert.deepEqual(programTypes("Senior mechanical engineer"),[])
 assert.ok(evaluateJob({...rec,title:"Customer Service - Self Storage"},{...criteria,office:true}).gaps.length)
 const listing={...role,jobAd:{sections:{jobDescription:{text:"Earn $14.50 Per Hour. Paid time off."}}}}
 assert.deepEqual(smartJob("Expeditors",listing,city,25).pay,[14.50,14.50,"hour"])
})

test("an explicit hourly base rate after a referral benefit remains usable",()=>{
 const j={...rec,desc:"Employee Referral Program Bonus The position pays $20.00-$28.00 per hour",pay:[20,28,"hour"]}
 assert.equal(evaluateJob(j,criteria).raise,true)
 assert.equal(evaluateJob({...j,desc:"Employee Referral Program Bonus $20 per referral"},criteria).raise,false)
})
