import {test} from 'node:test'
import assert from 'node:assert/strict'
import {evaluateJob,shortlist} from '../matching.mjs'
const j={id:'aa',title:"Office Assistant",location:"Chicago, IL",pay:[22,26,"hour"],listed:true,requirements:"Office and inventory experience",minYears:1,education:"High school"}
const criteria={currentPay:"18",floor:"21",unit:"hour",history:"Office and inventory experience",education:"1",years:"2"}
test("an increase is established only from a listed comparable minimum",()=>{
 const score=(job={},prefs={})=>evaluateJob({...j,...job},{...criteria,...prefs})
 assert.equal(score().delta,4)
 for(const patch of [{pay:[18,30,"hour"]},{pay:[20,27,"hour"]},{pay:[null,31,"hour"]},{pay:[62000,null,"year"]},{listed:false},{estimated:true}])assert.equal(score(patch).raise,false)
 assert.equal(score({},{currentPay:""}).raise,false)
})
test("credential, physical and scheduling conflicts stay out of the shortlist",async()=>{
 const jobs=[{...j,minYears:4},{...j,education:"Bachelor’s degree"},{...j,requirements:"Inventory, lift up to 50 pounds"},{...j,kind:"Hybrid"}]
 assert.equal((await shortlist({jobs},{criteria:{...criteria,office:true,limits:"remote only"}})).jobs.length,0)
})
test("no recommendation without independent supporting evidence for this opening",async()=>{
 const check=async (patch={},job={},prefs={})=>(await shortlist({jobs:[{...j,...job}]},{criteria:{...criteria,...prefs}},async()=>[{fit:"supported",reason:"Inventory",index:0,id:j.id,...patch}])).jobs[0].screen.match
 assert.equal(await check(),true)
 for (const patch of [{id:"other"},{fit:"unknown"},{unknown:"Check certification"}])assert.equal(await check(patch),false)
 assert.equal(await check({},{requirements:"Inventory license required"}),false)
 assert.equal(await check({},{},{years:""}),false)
 assert.equal(await check({},{},{currentPay:""}),false)
})

test("hybrid limits exclude in-person jobs and hold unknown office schedules for review",async()=>{
 const criteriaHybrid={...criteria,limits:"Hybrid in Austin, up to three days a week in the office"}
 const posted={...j,kind:"Hybrid",desc:"The role is hybrid, with 3 days a week in office, and is based in Austin."}
 const check=(patch={})=>evaluateJob({...posted,...patch},criteriaHybrid)
 assert.equal(check().verify.length,0)
 assert.ok(check({kind:"In-Person"}).gaps.length)
 assert.ok(check({desc:"4 days per week on-site"}).gaps.length)
 assert.ok(check({desc:"Hybrid work"}).verify.length)
 assert.ok(evaluateJob({...posted,title:"Senior Product Manager"},{...criteriaHybrid,requested:"Product Manager"}).verify.includes("Check seniority"))
})

test("a reach search may show a disclosed experience gap but never sells it as a match or relaxes a work constraint", async()=>{
 const role={...j,company:"A",minYears:4,availability:{status:"open"}}
 const rank=async(job,prefs={},reach=true)=>(await shortlist({jobs:[job],requireLive:true},{reach,criteria:{...criteria,...prefs}},async()=>[{fit:"supported",index:0,id:j.id,reason:"Inventory"}])).jobs
 assert.equal((await rank(role,{},false)).length,0)
 const [lead]=await rank(role)
 assert.ok(lead?.screen.reach?.includes("4+ years"))
 assert.equal(lead.screen.match,false)
 assert.ok(!lead.screen.experienceFit&&!lead.screen.priority)
 assert.equal((await rank({...role,kind:"On site"},{limits:"remote only"})).length,0)
 assert.equal((await rank({...role,education:"Bachelor’s degree"})).length,0)
})
