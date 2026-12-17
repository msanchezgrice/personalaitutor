import test from 'node:test'
import assert from 'node:assert/strict'
import {buildDirectory,selectJobs,jobFamily,readBoardJob} from '../directory.mjs'
import {watchSpec,baseline,advance,refreshDue,watchKey} from '../watch.mjs'
import {followUps} from '../posting.mjs'
import {locate} from '../jobs.mjs'
import {readEmployer} from '../employers.mjs'
const today=new Date().toISOString()
const example={provider:"greenhouse",slug:"spring",name:"Spring",openings:[
 {id:"12345",title:"Customer Service Representative",location:"Chicago, IL",date:today},
 {id:"67890",title:"Customer Service Representative",location:"Phoenix, AZ",date:today},
 {id:"56789",title:"Customer Service Representative",location:"Chicago, IL",date:"2020-01-01"},
 {id:"34567",title:"Executive Director",location:"Chicago, IL",date:today},
 {id:"77777",title:"Customer Service Representative",location:"Remote",date:today}
]}
test("employer inventory is addressable by duty and geography and expires, with no candidate text",()=>{
 const index=buildDirectory([example,{...example,slug:"../bad"}])
 assert.equal(index.length,1)
 const refs=selectJobs(index,locate("Chicago, IL"),25,["Customer service"])
 assert.deepEqual(refs.map(r=>r.id),["12345"])
 assert.equal(selectJobs(index,locate("Boston, MA"),25,["Customer service"]).length,0)
 assert.equal(selectJobs(index,locate("Chicago, IL"),25,["Cloud operations"]).length,0)
 assert.equal(selectJobs(index,locate("Chicago, IL"),25,["Customer service"],Date.now()+32*86400000).length,0)
 assert.ok(jobFamily("Lead Product Manager").length)
})
test("a discovered opening is re-read from the correct employer before it can be shown",async()=>{
 const p=locate("Chicago, IL")
 const [row]=selectJobs(buildDirectory([example]),p,25,["Customer service"])
 const job={title:row.title,location:{name:"Chicago, IL"},id:12345,company_name:"Spring",absolute_url:"https://job-boards.greenhouse.io/spring/jobs/12345",first_published:today,content:"We accept retail experience. Answer customer service calls and schedule appointments. Starting wage $24 per hour."}
 const load=data=>readBoardJob(row,p,25,async url=>{assert.match(url,/^https:\/\/boards-api\.greenhouse\.io\/v1\/boards\/spring\/jobs\/12345/);return Response.json(data)})
 assert.equal((await load(job)).company,"Spring")
 for(const changed of [{id:54321},{title:"Other"},{location:{name:"Chicago, IN"}},{first_published:"2020-02-25"},{absolute_url:"https://example.com/spring"}])
  assert.ok(!await load({...job,...changed}))
})
test("new hourly employer site ties the Apply control to its official board",()=>{
 const url="https://careers.aldi.us/job/chicago/full-time-store-associate/61/104697213040"
 const data={"@type":"JobPosting",datePosted:today,title:"Full-Time Store Associate",url,description:"&bull; Work with customers, handling cash and processing sales. &#8226; Training is included. Starting wage $21.50 per hour.",identifier:{value:"FULLT245533"},jobLocation:{address:{addressLocality:"Chicago",addressRegion:"Illinois",addressCountry:"US"}}}
 const read=host=>readEmployer(url,'<script type="application/ld+json">'+JSON.stringify(data)+'</script><a href="https://'+host+'/ALD1001ALDII/JobBoard/6647d81e-bfc0-495d-9526-499f2b399965/OpportunityDetail?opportunityId=9d9ff8ef-0ba2-4182-bfa5-484b50f0885e">Apply</a>',locate("Chicago, IL"),10,"store")
 assert.equal(read("recruiting2.ultipro.com")?.availability?.status,"open")
 assert.doesNotMatch(read("recruiting2.ultipro.com").employerText,/&bull;|&#8226;/)
 assert.notEqual(read("other.org")?.availability?.status,"open")
})
test("prioritize the missing must-haves over a routine software mention",()=>{
 const j={title:"Service Associate",employerText:"Knowledge of Microsoft Office and Excel. You must have at least 1 year of cash-handling experience. A high school diploma or GED is required. Fluency in Spanish is required."}
 const q=followUps(j,{history:"Worked in retail sales."})
 assert.deepEqual(new Set(q.map(x=>x.key)),new Set(["diploma","cashYear","spanish"]))
 assert.ok(!followUps(j,{history:"Worked in retail sales.",education:"1"}).some(x=>x.key==="diploma"))
 assert.equal(followUps({...j,employerText:"Spanish preferred. Microsoft Office preferred."},{}).length,0)
})
const spec={title:"Bank Teller",location:"Chicago, IL",radius:25,currentTitle:"Cashier",transition:"bank",criteria:{floor:19,currentPay:18,unit:"hour",history:"Call me at 555-1234. Retail sales and customer service.",hours:"full",education:"1",years:4,limits:"private",answers:{cash:"yes",name:"secret"}}}
const post=(id,patch={})=>({id:String(id).padStart(32,"0"),title:"Teller",company:"ACME",location:"Chicago, IL",url:"https://example.org/jobs/"+id,date:today,distance:5,listed:true,pay:[20,24,"hour"],availability:{status:"open",at:Date.now()},screen:{advertised:true,gaps:[]},...patch})
test("saved queries contain only normalized preferences and controlled skills",()=>{
 const q=watchSpec(spec)
 assert.deepEqual(q.skills.sort(),["Customer service","Retail sales"])
 assert.doesNotMatch(JSON.stringify(q),/private|555|secret|history|Call me/)
 assert.equal(watchKey(q),watchKey(watchSpec(q)))
 assert.notEqual(watchKey(q),watchKey(watchSpec({...spec,radius:10})))
 assert.throws(()=>watchSpec({...spec,title:"me@example.org"}))
 assert.throws(()=>watchSpec({...spec,radius:101}))
})
test("only newly discovered, active, in-range openings at the target wage create an alert",()=>{
 const w=baseline(watchSpec(spec),[post(1)])
 const n=advance(w,{jobs:[post(1),post(2),post(2),post(3,{distance:26}),post(4,{listed:false}),post(5,{pay:[18,30,"hour"]}),post(6,{availability:{status:"posted"}}),post(7,{pay:[65000,85000,"year"]}),post(8,{screen:{advertised:true,gaps:["license"]}}),post(9,{date:"2021-11-01"}),post(10,{kind:"Part-time"})]})
 assert.deepEqual(n.unread,[post(2).id])
 assert.equal(advance({...n,unread:[]},{jobs:[post(2)]}).unread.length,0)
 assert.equal(advance(n,{jobs:[]}).unread.length,0)
 assert.equal(advance(n,{jobs:[],partial:true}).unread.length,1)
 assert.equal(advance(n,{jobs:[post(2,{availability:{status:"closed"}})],partial:true}).unread.length,0)
 assert.deepEqual(advance({...n,paused:true},{jobs:[post(3)]}).unread,n.unread)
})
test("a failed saved search preserves its previous results and does not block a different owner",async()=>{
 const w=baseline(watchSpec(spec),[post(1)])
 const records=[{id:"A",state:w},{id:"B",state:w}],saved=[]
 const r=await refreshDue(records,async(_,row)=>{if(row.id==="A")throw Error("No service");return {jobs:[post(2)]}},async(row,next)=>saved.push([row.id,next]))
 assert.equal(r.failed,1)
 assert.equal(saved[0][1].seen.includes(post(1).id),true)
 assert.equal(saved[1][1].unread.length,1)
})


test("a shift and physical duties are distinct, preferred education stays optional",()=>{
 const q=followUps({employerText:"Full-Time Average Hours: 30+ hours per week. Required to lift, carry, and place product weighing up to 45 pounds on shelves. At least 18 years old required. High school diploma or equivalent preferred."},{})
 assert.deepEqual(q.map(x=>x.key),["weeklyHours","shelf"])
})
test("local browser searches cannot alert on unconfirmed locations or stale checks",()=>{
 const w=baseline(watchSpec(spec),[])
 const list=[post(1,{distance:null}),post(2,{distance:25,exactMiles:25.3}),post(3,{availability:{status:'open',at:0}}),post(4,{estimated:true})]
 assert.deepEqual(advance(w,{jobs:list}).unread,[])
})

test("searches stay in the chosen field until related occupations are requested",()=>{
 const side=post(4,{track:"skills",title:"Pharmacy Technician"})
 const bank=post(5,{track:"move",title:"Universal Banker"})
 const narrow=baseline(watchSpec(spec),[])
 const broad=baseline(watchSpec({...spec,related:true}),[])
 assert.deepEqual(advance(narrow,{jobs:[side,bank]}).unread,[bank.id])
 assert.deepEqual(advance(broad,{jobs:[side,bank]}).unread,[side.id,bank.id])
 assert.notEqual(narrow.id,broad.id)
})
