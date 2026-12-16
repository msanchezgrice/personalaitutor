import test from "node:test"
import assert from "node:assert/strict"
import {compareJobs} from "../matching.mjs"
import {startingRate,followUps} from "../posting.mjs"
import {accessFor} from "../transfer.mjs"
import {locate} from "../jobs.mjs"
import {readEmployer,nearbyEmployerLinks} from "../employers.mjs"
const prefs={history:"Customer support, scheduling and data entry.",unit:"hour",floor:"24",currentPay:"20"}
const args={title:"Claims Examiner",location:"New York, NY",radius:25,transition:"claims",entry:true,compare:true,reverse:true,onlyTarget:true}
const text="You learn sales and service. Upon completion you will be placed in a position anywhere in the United States You gain experience in operations through training on site You gain experience in other roles and learn fleet planning You have a degree or gained relevant professional experience in Sales, Customer Service, Tourism, Hospitality and Management. Earn an hourly rate of $26.91 with a performance bonus. You have completed a bachelor's degree or gained relevant professional experience in Sales, Customer Service, Tourism, Hospitality and Management. You hold a valid driver’s license and have at least 1 year of driving experience. Travel of up to 50% during the first year."
const item={id:"abc",source:"SmartRecruiters",board:"test",title:"Management Trainee",desc:text,url:"https://example.com/abc",company:"Rental",availability:{status:"open"},distance:8,listed:false,pay:[]}
const run=(changes={},a={},p={})=>compareJobs(async q=>({jobs:q.discovery?[]:[{...item,...changes}],requireLive:true}),{...args,...a},{...prefs,...p})
test("a real alternative to a degree can surface an off-path trainee job with its original recheck",async()=>{
 const {jobs}=await run()
 assert.equal(jobs.length,1)
 const j=jobs[0]
 assert.equal(j.track,"skills")
 assert.equal(j.query.title,args.title)
 assert.equal(j.screen.access.kind,"related")
 assert.equal(j.screen.match,false)
 assert.equal(j.screen.raise,true)
 assert.deepEqual(j.pay,[26.91,26.91,"hour"])
 assert.deepEqual(j.screen.questions.map(q=>q.key).slice(0,3),["driving","mobility","placement"])
 assert.ok(!followUps({...item,employerText:text}).some(q=>q.key==="degree"))
})
test("employer evidence distinguishes training, exceptions, preferences and unrelated work",()=>{
 const get=(s,p=prefs)=>accessFor({...item,employerText:s},p)?.kind
 assert.equal(get("Paid training provided for new hires."),"paid")
 assert.equal(get("We train you on all aspects of the role."),"training")
 assert.equal(get("No teaching experience required."),"exception")
 assert.equal(get("We welcome applicants with retail or customer service experience."),"related")
 for(const s of ["Customer service experience preferred.","Unpaid training.","No paid training provided.","You will deliver paid training to customers.","Customer service experience is not accepted.","Bachelor's degree or equivalent experience.","We train our customers."])assert.equal(get(s),undefined,s)
 assert.equal(get("We welcome applicants with retail or customer service experience.",{history:"Cloud engineering"}),undefined)
 assert.equal(accessFor({...item,availability:{status:"posted"},employerText:text},prefs),undefined)
})
test("only comparable pay can clear a strict target on any track",async()=>{
 for(const desc of ["Starting pay $19 per hour.","Pay range $29/hour for part-time work.","Starting pay $64,000 per year.","No base salary posted."]){
  assert.equal((await run({title:"Claims Assistant",desc})).jobs.length,0,desc)
 }
 assert.equal((await run({distance:26},{strictRadius:true})).jobs.length,0)
 assert.equal((await run({},{},{history:"Patient care."})).jobs.length,0)
})
test("salary labels preserve the lower bound and reject ambiguous or contingent pay",()=>{
 assert.deepEqual(startingRate("Salary Description $23.50 - $30.75/Hr")?.pay,[23.50,30.75,"hour"])
 for(const s of ["Potential hourly rate of $36","Salary Description $32/hour after training","Salary Description $33 per hour part-time","Bonus hourly rate of $24.20"])assert.equal(startingRate(s),null,s)
})
test("local training boards require an exact employer apply link and a current address",()=>{
 const p=locate("Phoenix, AZ"),url="https://jobs.spectrum.com/job/phoenix/call-center-sales-representative/4673/104115557120"
 assert.deepEqual(nearbyEmployerLinks([url,url.replace("phoenix","chicago"),url.replace("jobs.","other.")],p,25,"service"),[url])
 const j={"@type":"JobPosting",datePosted:new Date().toISOString(),title:"Call Center Sales Representative",url,description:text,identifier:{value:"2026-94091"},jobLocation:{address:{addressLocality:"Phoenix",addressRegion:"Arizona",addressCountry:"US"}}}
 const read=id=>readEmployer(url,'<script type="application/ld+json">'+JSON.stringify(j)+'</script><a href="https://careers-charter.icims.com/jobs/'+id+'/agent/job/login">Apply</a>',p,25,"service")
 assert.equal(read(94091)?.availability.status,"open")
 assert.notEqual(read(94090)?.availability.status,"open")
 j.jobLocation.address.addressRegion="New York"
 assert.equal(read(94091),undefined)
})

test("an employer's ADP public listing proves publication only and must agree on id, external status, title and location",async()=>{
 const {inspect,probeTarget}=await import("../availability.mjs")
 const url="https://workforcenow.adp.com/mascsr/default/mdf/recruitment/recruitment.html?cid=e70f0ca0-6efc-4596-a2aa-fdc03a103ed6&ccId=9200148973235_2&jobId=591606&lang=en_US"
 const j={title:"Universal Banker",location:"Wilmette, IL",url}
 const data={postDate:new Date().toISOString(),requisitionTitle:j.title,requisitionLocations:[{address:{cityName:"Wilmette",countrySubdivisionLevel1:{codeValue:"IL"}}}],customFieldGroup:{
 stringFields:[{nameCode:{codeValue:"ExternalJobID"},stringValue:"591606"}],indicatorFields:[{nameCode:{codeValue:"InternalPostingFlag"},indicatorValue:false}]},
 requisitionDescription:"Open to candidates with proven success in hospitality, retail sales/service, or similar customer-facing roles. "+"High school diploma required. ".repeat(20)}
 const request=async u=>{assert.match(u,/job-requisitions\/591606\?cid=/);return Response.json(data)}
 const result=await inspect(j,request)
 assert.equal(result.status,"posted")
 assert.equal(accessFor({availability:result,employerText:result.requirements},{history:"Retail experience"}).kind,"related")
 assert.equal((await inspect({...j,location:"Wilmette, NJ"},request)).status,"unknown")
 assert.equal(probeTarget(url.replace("591606","..")),null)
 data.customFieldGroup.indicatorFields[0].indicatorValue=true
 assert.equal((await inspect(j,request)).status,"unknown")
})
test("a preference or exclusion cannot override the applicant’s own experience",()=>{
 for(const s of ["We do not accept candidates from retail or customer service.", "Unpaid training for three weeks.", "We welcome applicants with retail or customer service experience preferred."]){
  assert.equal(accessFor({...item,employerText:s},prefs),undefined)
 }
})


test("practice completion cannot supply applicant facts and a skipped question still gives next steps",async()=>{
 const vm=await import("node:vm"),{readFileSync}=await import("node:fs")
 const js=readFileSync(new URL("../web/application.js",import.meta.url),"utf8")
 const job={...item,screen:{questions:[{key:"driving",fact:"I have a license."}]},replies:{driving:{choice:"skip"}}}
 const c=vm.createContext({s:{gapProgress:{abc:["driving"]}},job,esc:x=>x})
 const guide=vm.runInContext(js.slice(js.indexOf("const nextActions="),js.indexOf("function followScore("))+"\ngapGuide(job)",c)
 assert.match(guide,/license expiration/)
 assert.match(guide,/aria-pressed="true"/)
 assert.equal(vm.runInContext("confirmedDetails(job).length",c),0)
 job.replies.driving.choice="yes"
 assert.equal(vm.runInContext("confirmedDetails(job)[0]",c),"I have a license.")
 assert.doesNotMatch(vm.runInContext("gapGuide(job)",c),/license expiration/)
})
test("long descriptions stay behind a disclosure and questions remain visible in application review",async()=>{
 const vm=await import("node:vm"),{readFileSync}=await import("node:fs")
 const js=readFileSync(new URL("../web/flow.js",import.meta.url),"utf8")
 const c=vm.createContext({esc:x=>x.replaceAll("<","&lt;")})
 const long="At will employment. ".repeat(100)
 const html=vm.runInContext(js.slice(js.indexOf("function postingExtract"),js.indexOf("function comparison()"))+"\npostingExtract("+JSON.stringify(long+"<script>")+",'Is training on site?')",c)
 assert.match(html,/Is training on site\?.*<details.*<summary>/)
 assert.equal(html.split("<details")[0].includes("At will"),false)
 assert.doesNotMatch(html,/<script>/)
 assert.equal(vm.runInContext("postingExtract('','')",c),"")
})
