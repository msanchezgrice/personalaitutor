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
