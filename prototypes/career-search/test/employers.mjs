import assert from "node:assert/strict"
import test from "node:test"
import * as api from "../jobs.mjs"
const denver=api.locate("Denver, CO")
const url="https://jobs.citizensbank.com/job/denver/citizens-teller/288/104684397904"
const stamp=new Date().toISOString()
const application='<a href="https://hcgn.fa.us2.oraclecloud.com/hcmUI/CandidateExperience/en/sites/CX_5001/jobs/preview/50917/apply/email">Apply</a>'
const listing={url,"@type":"JobPosting",title:"Citizens Teller",identifier:{value:"50917"},jobLocation:{address:{addressCountry:"US",addressLocality:"Denver",addressRegion:"CO"}},datePosted:stamp,employmentType:"Full-time",description:"Cash handling and six months of retail experience required. Help customers with transactions and everyday banking. Starting pay is $22 per hour."}
const doc=(v={},a=application)=>'<script type="application/ld+json">'+JSON.stringify({...listing,...v})+'</script>'+a
const parse=(html,location=denver,path=url,route="bank")=>api.readEmployer?.(path,html,location,25,route)
test("read a local employer rate and verify application identity",()=>{
 const j=parse(doc())
 assert.equal(j?.availability.status,"open")
 assert.equal(j.company,"Citizens")
 assert.deepEqual(j.pay,[22,22,"hour"])
 assert.equal(j.location,"Denver, CO")
 assert.equal(j.distance,0)
 assert.equal(parse(doc({},""))?.availability.status,"posted")
 assert.notEqual(parse(doc({},application.replace("50917","99999")))?.availability.status,"open")
})
test("reject old, expired, foreign, wrong-route and out-of-range postings",()=>{
 assert.ok(parse(doc()))
 for(const v of [{url:url+"-other"},{datePosted:"2022-10-11"},{validThrough:"2020-02-02"},{jobLocation:{address:{addressLocality:"Denver",addressRegion:"CO",addressCountry:"CA"}}},{title:"Mortgage Branch Manager"}])assert.ok(!parse(doc(v)))
 assert.ok(!parse(doc(),api.locate("Chicago, IL")))
 assert.ok(!parse(doc(),denver,url,"health"))
 assert.ok(!parse(doc(),denver,url.replace("citizensbank.com","citizensbank.com.example.org")))
})
test("published SAP jobs require a current posting and a link for that requisition",()=>{
 const u="https://jobs.gxo.com/job/Denver-Logistics-Clerk-CO-80201/1458580200/"
 const html='<div itemtype="http://schema.org/JobPosting"><meta itemprop="datePosted" content="'+stamp+'"><meta itemprop="addressCountry" content="US"><meta itemprop="addressLocality" content="Denver"><meta itemprop="addressRegion" content="CO"><span itemprop="title">Logistics Clerk</span><span itemprop="description">Track shipments and update inventory. Minimum qualifications include experience processing customer orders and paperwork. Pay range $20.50 - $25.00 per hour.</span><a href="/talentcommunity/apply/1458580200/?locale=en_US">Apply now</a></div>'
 const job=parse(html,denver,u,"logistics")
 assert.equal(job?.company,"GXO Logistics")
 assert.deepEqual(job.pay,[20.5,25,"hour"])
 assert.equal(job.availability.status,"open")
 assert.notEqual(parse(html.replace("1458580200","7777777777"),denver,u,"logistics")?.availability.status,"open")
 assert.ok(!parse(html+"This position has been filled.",denver,u,"logistics"))
})
test("the same route in different cities uses different employer URLs, with no duplicates or foreign hosts",()=>{
 const sample=[url,url,url.replace("denver","miami"),url.replace(".com/",".com.example.org/"),url.replace("teller","loan-officer"),url.replace("denver","aurora")]
 assert.deepEqual(api.nearbyEmployerLinks?.(sample,denver,25,"bank"),[url,sample[5]])
})
test("route feed remains usable when the main source is down and never receives an applicant profile",async()=>{
 let got
 const run=api.makeSearch({local:false,extras:async()=>{throw Error("unavailable")},employerSearch:async args=>{got=args;return {jobs:[{title:"Teller",id:"aaa",source:"Test",company:"Branch",url,location:"Denver, CO",pay:[]}],sources:["Citizens"]}}})
 const result=await run({title:"Bank Teller",location:"Denver, CO",radius:25,transition:"bank",entry:true,criteria:{history:"a private fact",currentPay:22}}).catch(()=>null)
 assert.equal(result?.jobs[0]?.title,"Teller")
 assert.equal(got.transition,"bank")
 assert.equal("criteria" in got,false)
 assert.ok(result.partial)
})

test("a place name cannot match an unrelated city with the same last word",()=>{
 const q="https://careers.questdiagnostics.com/job/costa-mesa/phlebotomist-i/38852/104684133904"
 assert.deepEqual(api.nearbyEmployerLinks([q],api.locate("Mesa, AZ"),35,"health"),[])
})
test("a paid training program does not supply a salary floor unless it states the rate during training",()=>{
 const t=parse(doc({description:"Start at the branch with paid training. Pay range $24 to $29 per hour after completing training. Apply today with retail experience."}))
 assert.equal(t.listed,false)
})

test("a suffixed BioLife application keeps the correct posting ID",()=>{
 const url="https://jobs.biolifeplasma.com/job/camp-hill/entry-level-phlebotomist/32806/104663512816"
 const page=doc({url,title:"Entry Level Phlebotomist",identifier:{value:"R0196819"}},'<a data-apply-url="https://takeda.wd502.myworkdayjobs.com/External/job/Denver/Job_R0196819-1/apply">Apply</a>')
 assert.equal(parse(page,denver,url,"health")?.availability.status,"open")
 assert.notEqual(parse(page.replace("_R0196819","_R0111111"),denver,url,"health")?.availability.status,"open")
})
test("conflicting starting rates and ranges require confirmation",()=>{
 const text="Starting Salary: $21 / hour and up. Customer-facing service. The pay range for this position is $20.67 - $25.48 per hour. Full time."
 assert.equal(parse(doc({description:text})).listed,false)
})
test("the employer salary range is annual only with an explicit annual unit or an annual salary label",()=>{
 const text="Annual salary range: $37,000 - $43,680. A training position in a customer service team at a bank. Flexible schedule."
 assert.deepEqual(parse(doc({description:text})).pay,[37000,43680,"year"])
})
test("published listings and microsites with unrelated job ids cannot become automatic matches",()=>{
 const bad=doc({identifier:{value:"50917"}},'<a href="https://hcgn.fa.us2.oraclecloud.com/hcmUI/CandidateExperience/en/sites/CX_5001/jobs/preview/50917/applybogus">Apply</a>')
 assert.notEqual(parse(bad).availability.status,"open")
})

test("salary range language and encoded job descriptions are safe to show",()=>{
 const j=parse(doc({description:"&lt;p&gt;Starting Salary: $21 / hour and up. Customer-facing service. The salary range for this position is $20.67 - $25.48 per hour. Full time.&lt;/p&gt;"}))
 assert.equal(j.listed,false)
 assert.doesNotMatch(j.desc,/&lt;|<p>/)
 assert.match(j.rateNote,/starting rate/i)
})
test("an unspecified pay period shows the posted range without counting a raise",()=>{
 const j=parse(doc({description:"Salary Range: $37,000 - $43,680. A training position in a customer service team at a bank. Flexible schedule."}))
 assert.equal(j.listed,false)
 assert.match(j.rateNote,/\$37,000.*\$43,680.*period/i)
})
