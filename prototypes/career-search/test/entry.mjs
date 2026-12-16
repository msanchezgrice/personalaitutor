import test from "node:test"
import assert from "node:assert/strict"
import * as match from "../matching.mjs"
import * as jobs from "../jobs.mjs"
import * as writer from "../writer.mjs"

const post={title:"Claims Representative",company:"Acme",id:"1",url:"https://example.org/1",location:"Denver, CO",requirements:"Customer service experience",pay:[26,28,"hour"],listed:true}
const input={history:"Cashier. Retail sales and customer service.",years:3,currentPay:19,unit:"hour",floor:22}
const how=(desc,p=input)=>match.evaluateJob({...post,desc},p).entry
test("quote only explicit training terms and separate paid from unspecified",()=>{
 assert.equal(how("We offer six weeks of paid training for new hires.")?.kind,"paid")
 assert.equal(how("We provide on-the-job training.")?.kind,"training")
 assert.equal(how("No prior banking experience is required.")?.kind,"beginner")
 assert.equal(how("Must complete paid training and pass an exam before receiving the annual salary.")?.kind,"paid")
 for(const s of ["Provide training for new employees.","Training manager. Paid vacation.","Paid time off and training.","No paid training is provided.","No experience is required to apply for benefits.","Unpaid training provided.","No prior experience preferred.","Experience running paid training sessions.","Training reimbursement available."])assert.ok(!how(s),s)
})
test("the employer must name a background that the applicant actually has",()=>{
 const desc="One year of retail, sales, or client-facing experience is required. Banking experience is a plus."
 assert.equal(how(desc)?.kind,"transfer")
 assert.match(how(desc).evidence,/retail/i)
 assert.ok(!how(desc,{history:"Graphic design"}))
 assert.ok(!how("Previous nursing experience is required. We sell retail products."))
 assert.equal(how("Candidates with experience in retail or hospitality are welcome.")?.kind,"transfer")
})
test("entry signals never override credentials, pay, or the independent reviewer",async()=>{
 const desc="Paid training provided."
 const row=(patch={})=>({...post,desc,...patch})
 const run=(items)=>match.shortlist({jobs:items},{criteria:input})
 const list=await run([row({id:"low",pay:[12,15,"hour"]}),row({id:"yes"}),row({id:"no",minYears:5}),row({id:"lic",title:"Nurse LVN"})])
 assert.equal(list.jobs[0].id,"yes")
 assert.equal(list.jobs[0].screen.match,false)
 assert.ok(list.jobs.every(j=>j.id!=="no"))
 assert.ok(list.jobs.find(j=>j.id==="lic")?.screen.verify.length)
 assert.ok(!list.jobs.find(j=>j.id==="low")?.screen.priority)
 const q=match.evaluateJob(row({desc:"After training your salary will be $57,000." ,pay:[57000,60000,"year"]}),{...input,currentPay:39000,unit:"year"})
 assert.equal(q.raise,false)
})
test("additional jobs must show an actual alternative entry point and survive a fresh check",async()=>{
 const direct={...post,title:"Administrative Assistant",desc:"Answer calls."}
 const extras=async({queries})=>({sources:["test"],jobs:queries.includes("Administrative Assistant")?[direct]:[
 {...post,id:"a",title:"Claims Adjuster Trainee",url:"https://example.org/2",desc:"Paid training provided."},
 {...post,id:"b",title:"Claims Representative",url:"https://example.org/3",desc:"A training department."}]})
 const search=jobs.makeSearch({token:"",extras}),q={title:direct.title,location:"Denver, CO",entry:true}
 const r=await search(q)
 assert.deepEqual(r.jobs.map(j=>j.id),["1","a"])
 assert.equal((await jobs.verifyJob({...r.jobs[1],query:q},search)).id,"a")
 assert.equal((await search({...q,entry:false})).jobs.length,1)
 assert.ok(!r.jobs.some(j=>j.screen?.match))
})
test("a formal application introduces the job and organization before the example",()=>{
 const letter={opening:"I am applying for the Claims Representative position at Acme. I am drawn to helping people understand how a claim moves forward.",connection:"In my retail role, I help customers interpret store policies and determine what to do next. I built a one-page reference so colleagues could explain our returns process consistently.",closing:"I would welcome a conversation about helping your team guide claimants."}
 assert.equal(writer.letterIssue(letter,post),"")
 assert.ok(writer.letterIssue({...letter,opening:"I reviewed tickets after a saved carts launch."},post))
 assert.ok(writer.letterIssue({...letter,connection:"My experience combines customer support and office support. A clear strength I would bring is communication."},post))
})

test("a business threshold, sign-on bonus or conditional premium is not base pay",()=>{
 for(const desc of ["Clients with annual revenues between $500K and $2.5 million. Pay Range $31/hr.","Manage a portfolio of $500,000 in assets.","A $500,000 annual sales goal."]){
  const s=match.evaluateJob({...post,desc,pay:[500000,500000,"year"]},{...input,unit:"year",currentPay:40000})
  assert.equal(s.raise,false);assert.equal(s.unrelatedPay,true)
 }
 assert.equal(match.evaluateJob({...post,desc:"The pay range is $26-$28 per hour."},input).raise,true)
})
test("do not confuse trainees with trainers or count unsupported transfers",()=>{
 for(const text of ["We provide training to customers.","No prior experience is required to access training benefits.","Paid training is not available.","The position requires teaching paid training sessions."])assert.ok(!how(text),text)
 const s=how("Two weeks of paid training. Nursing license required.")
 assert.match(s.evidence,/Two weeks of paid training/)
})

test("retail service can support a branch role but an exception needs checking",()=>{
 const j={...post,requirements:"6+ months of customer-interacting experience, or equivalent demonstrated through work experience, training, military experience, or education. SAFE registration at time of employment"}
 const s=match.evaluateJob(j,{history:"Retail sales and customer assistance",currentPay:17,unit:"hour"})
 assert.equal(s.entry?.kind,"transfer")
 assert.ok(s.verify.some(x=>x.includes("registration")))
 assert.equal(s.match,false)
})
test("an unrelated senior role does not jump ahead on a training perk",()=>{
 const m=match.evaluateJob({...post,title:"VP, Commercial Banking",desc:"Paid training available."},input)
 assert.equal(m.priority,false)
 assert.ok(m.verify.includes("Check seniority"))
})
test("reject a cover letter that uses an interchangeable inventory of tasks",()=>{
 const d={opening:"I am writing to apply for the Claims Representative role at Acme. I would like to help callers.",connection:"My background includes customers, retail and support. In one example, I answered a phone. That kind of experience would be useful in this new role.",closing:"I would welcome the chance to speak with you."}
 assert.ok(writer.letterIssue(d,post))
})

test("project contracts are not treated as permanent pay upgrades",()=>{
 const s=match.evaluateJob({...post,desc:"A contract role. Paid training available."},input)
 assert.equal(s.priority,false)
 assert.equal(s.raise,false)
})

test("a generic HR title cannot stand in for HR business partner experience",()=>{
 const j={...post,title:"HR Business Partner, Functions",requirements:"5 years as an HR business partner or generalist"}
 assert.ok(match.evaluateJob(j,{history:"Federal human resources",years:6}).verify.some(x=>x.includes("generalist")))
 assert.ok(!match.evaluateJob(j,{history:"HR generalist",years:6}).verify.some(x=>x.includes("generalist")))
})
test("trim filler only when a full statement of interest follows",()=>{
 assert.equal(writer.trimLeadIn("I am applying for this job. I want to do this work because I enjoy helping people."),"I am applying for this job. I enjoy helping people.")
 const opening="I am applying for this job. I want this work because moving closer matters to me."
 assert.equal(writer.trimLeadIn(opening),opening)
})
