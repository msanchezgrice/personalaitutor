import test from "node:test"
import assert from "node:assert/strict"
import {filterRate} from "../matching.mjs"
import {boardPlace} from "../employer-pages.mjs"
import {locate,distance} from "../jobs.mjs"
import {workweek} from "../requirements.mjs"
import {inspect} from "../availability.mjs"

test("only verified full-time annual minimums can clear the quick hourly floor",()=>{
 const j={screen:{advertised:true},pay:[37440,56000,"year"],availability:{status:"open",fullTime:true},payEvidence:"Base salary $37,440 to $56,000"}
 const compare=x=>filterRate({...j,...x},{unit:"hour"},true)
 assert.equal(compare({}),18)
 assert.ok(compare({pay:[37439.99,56000,"year"]})<18)
 assert.equal(filterRate(j,{unit:"hour"}),null)
 for(const x of [{availability:{status:"open"}},{rateNote:"conflict"},{payEvidence:""},{estimated:true},{availability:{status:"open",partTime:true,fullTime:true}},{screen:{advertised:false}}])assert.equal(compare(x),null)
 assert.deepEqual(j.pay,[37440,56000,"year"])
})
test("an exact suburban city or ZIP has its own distance and state",()=>{
 const p=locate("Atlanta, GA")
 const q=boardPlace("Forest Park, GA 30297",p)
 assert.ok(q&&distance(p,q.lat,q.lng)>5)
 assert.equal(boardPlace("Marietta, Georgia",p)?.city,"Marietta")
 for(const text of ["Atlanta, IL","Forest Park GA 30303","Atlanta GA or Roswell GA","2 Locations","Atlanta GA Remote"])assert.equal(boardPlace(text,p),undefined)
})
test("contract performance language is distinct from a temporary job",()=>{
 const check=extra=>workweek({title:"Clerk",availability:{status:"open"},employerText:"Employment Type Regular-Full time. Schedule: Monday-Friday 7 am to 5 pm. "+extra})
 assert.equal(check("Follow performance measurement guidelines of the contract."),"confirmed")
 for(const extra of ["Contract role","Temporary position","Occasional Saturdays","On-call rotation"])assert.equal(check(extra),"conflict")
})
test("a government listing requires its own application, correct site, open dates and consistent pay",async()=>{
 const j={title:"Service clerk",company:"Georgia Department of Public Health",location:"Lithonia, Georgia",url:"https://www.governmentjobs.com/careers/georgiadph/jobs/1234567-0/service-clerk"}
 const row={"@type":"JobPosting",title:j.title,hiringOrganization:{name:j.company+" (GA)"},directApply:true,
  jobLocation:{address:{addressLocality:"DeKalb County, GA"}},datePosted:"2026-01-01",validThrough:"2099-01-01",
  baseSalary:{currency:"USD",value:{unitText:"YEAR",minValue:40000,maxValue:45000}},
  description:"DeKalb Public Health. LOCATION: East Health Center. SALARY INFORMATION: $40,000 Annually. "+"Support patients. ".repeat(30)}
 const check=(overrides,button="Apply")=>inspect(j,async()=>new Response('<div data-analytics-job-id="1234567-0" data-analytics-job-type="Full Time Salaried"></div><button id="apply-button" class="btn">'+button+'</button><script type="application/ld&#x2B;json">'+JSON.stringify({...row,...overrides})+'</script>'))
 assert.equal((await check({})).status,"open")
 for(const x of [{title:"Other"},{description:row.description.replace("East","North")},{validThrough:"2001-01-01"},{description:row.description.replace("40,000","42,000")}])assert.notEqual((await check(x)).status,"open")
 assert.notEqual((await check({},"Unavailable")).status,"open")
})
