import test from 'node:test'
import assert from 'node:assert/strict'
import {data,locate} from '../jobs.mjs'
import engine from '../web/engine.js'
import * as matching from '../matching.mjs'
const e=engine(data("map"))
const ask=(role,key)=>e.transition?.(role,key)
for(const [role,id,topic,titles] of [
 ["Retail cashier","bank",/cash/i,["Bank Teller","Member Service Representative","Personal Banker"]],
 ["Call center representative","claims",/call/i,["Claims Customer Service Representative","Claims Adjuster Trainee","Claims Adjuster"]],
 ["Warehouse associate","logistics",/shipment/i,["Logistics Clerk","Dispatch Coordinator","Logistics Coordinator"]],
 ["Emergency medical technician","health",/credential/i,["Patient Care Technician","Phlebotomy Technician","Certified Hemodialysis Technician"]]
]){
 test(role+" gets its own questions and three distinct destination stages",()=>{
   assert.equal(ask(role)?.id,id)
   assert.match(ask(role).questions.map(q=>q.label).join(" "),topic)
   const p=e.movePlan({role,key:"custom",transition:id})
   assert.deepEqual(p.map(x=>x.title),titles)
   assert.equal(p[1].weeks.length,4)
   assert.equal(p[1].inputs.length,3)
   assert.equal(p[2].steps.length,3)
 })
}
test("route evidence comes only from selected answers for the current path",()=>{
 assert.equal(ask("Retail sales associate")?.id,"bank")
 assert.equal(ask("Medical assistant")?.id,"health")
 assert.equal(ask("Clinical nurse educator"),null)
 assert.equal(ask("Product manager"),null)
 assert.equal(ask("Customer service and administration")?.id,"claims")
 const a=e.transitionFacts("bank",{cash:"yes",saturday:"no",license:"made up",systems:"yes"})
 assert.match(a.history,/cash/i)
 assert.doesNotMatch(a.history,/license|systems|saturday/i)
 assert.equal(a.answers.saturday,"no")
 assert.equal(e.transitionFacts("bank",{cash:"unconfirmed"}).history,"")
 assert.equal(e.transitionFacts("other",{cash:"yes"}).history,"")
})
const make=(title,desc)=>({title,desc,requirements:desc,summary:desc,location:"Chicago, IL",company:"Test",listed:true,pay:[26,29,"hour"],availability:{status:"open"},source:"Employer careers",id:"1"})
const score=(title,desc,route,answers,prefs={})=>matching.evaluateJob(make(title,desc),{transition:route,answers,currentPay:18,unit:'hour',history:"Customer support and retail experience",...prefs})
test("a required Saturday and a negative answer are a real conflict, silence is not consent",()=>{
 const check=answer=>score("Bank Teller","Retail experience. Must work Saturdays.","bank",answer)
 assert.ok(check({saturday:"no"}).gaps.length)
 assert.ok(check({}).verify.some(x=>/saturday/i.test(x)))
 assert.equal(check({saturday:"yes"}).verify.filter(x=>/saturday/i.test(x)).length,0)
})
test("specific conflicts prevent false career transitions",()=>{
 for(const args of [
 ["Claims representative","An active adjuster license is required before hire.","claims",{licensed:"no"}],
 ["Logistics Clerk","Must lift 50 lbs and load trailers.","logistics",{desk:"yes"}],
 ["Phlebotomy Technician","Phlebotomy certification required at hire.","health",{credential:"none"}],
 ["Member Service Representative","This position requires handling cash.","bank",{cash:"no"}],
 ["Claims Trainee","Full time. Required weekend rotation.","claims",{weekend:"no"}]
 ])assert.ok(score(...args).gaps.length,args[0])
 const p=score("Claims Adjuster Trainee","We pay for licensing after hire. Salary after training $26 per hour.","claims",{licensed:"no"})
 assert.deepEqual(p.gaps,[])
 assert.equal(p.raise,false)
})
test("fixed weekly hours, preferred credentials and part-time restrictions are handled separately",()=>{
 assert.ok(score("Teller","Part-time role at the branch","bank",{},{hours:"full"}).gaps.length)
 assert.ok(!score("Patient Care Technician","Certification preferred. We provide training.","health",{credential:"none"}).gaps.length)
})
test("a different occupation or a management job cannot sneak into a targeted local shelf",async()=>{
 const get=async transition=>(await matching.shortlist({jobs:[make("Insurance Sales Manager","Customer support experience."),make("Claims Adjuster Trainee","Customer support experience.")],requireLive:true},{title:"Claims Adjuster Trainee",entry:true,transition,criteria:{transition,history:"Customer support experience."}})).jobs
 assert.deepEqual((await get("claims")).map(j=>j.title),["Claims Adjuster Trainee"])
})

test("transition answers on the server ignore invented experience and any unrecognized path",()=>{
 const prefs=matching.routeCriteria?.({transition:"bank",entry:true},{history:"Retail.",answers:{cash:"yes",free:"A made-up qualification"},hours:"full"})
 assert.match(prefs?.history||"",/cash/)
 assert.equal(prefs.hours,"full")
 assert.equal(prefs.answers.free,undefined)
 assert.equal(matching.routeCriteria({transition:"bank",entry:false},{answers:{cash:"yes"}}).transition,"")
})
test("unpublished, field-only and licensed professional jobs stay out of entry routes",async()=>{
 const run=async(id,title)=>matching.shortlist({jobs:[make(title,"Retail experience")],requireLive:true},{title,transition:id,criteria:{transition:id}})
 for(const [id,title] of [["health","Unposted Plasma Center Technician"],["health","Licensed Practical Nurse - Plasma Center Technician"],["claims","Field Property Claims Adjuster"],["claims","Claims Attorney"]])assert.equal((await run(id,title)).jobs.length,0,title)
})
test("a role below the entered minimum cannot earn an entry-level recommendation",()=>{
 const x=score("Logistics Clerk","Paid training. Retail experience needed.","logistics",{},{floor:29})
 assert.equal(x.priority,false)
 assert.ok(x.verify.some(v=>/minimum/.test(v)))
})
test("training travel is visible even when advertised locally",()=>{
 const r=score("Entry Level Phlebotomist","This position will require 6-8 weeks of travel for training purposes. The company covers expenses.","health",{credential:"none"})
 assert.ok(r.verify.some(msg=>/6-8 weeks.*travel/i.test(msg)))
 assert.equal(r.priority,false)
})
