import test from 'node:test'
import assert from 'node:assert/strict'
import {compareJobs} from '../matching.mjs'
import {adjacentTitles} from '../related.mjs'
import {startingRate} from '../posting.mjs'
const options={title:"Receptionist",location:"Atlanta, GA",radius:20,focused:true,autoRelated:true}
const prefs={floor:18,unit:"hour",history:"I answered phones and maintained appointment records."}
test("related searches fail independently and never invent a new title from free text",async()=>{
 const called=[]
 const out=await compareJobs(async q=>{
   called.push(q)
   if(q.title==="Office Assistant")throw Error('down')
   return {jobs:[],sources:["Employer posting"],queries:[q.title],national:"available"}
 },options,prefs)
 assert.equal(called.length,3)
 assert(called.every(c=>c.radius===20&&c.location===options.location))
 assert.deepEqual(out.searchedTitles,["Receptionist","Scheduling Coordinator"])
 assert(out.partial)
 assert.deepEqual(adjacentTitles("Order Entry Clerk"),["Customer Service Representative","Office Assistant"])
 assert.deepEqual(adjacentTitles("unknown"),[])
 assert.deepEqual(adjacentTitles("MEDICAL RECEPTIONIST"),["Patient Services Representative","Office Assistant"])
 await assert.rejects(compareJobs(async()=>{throw Error("provider down")},options,prefs),/provider down/)
})
test("related and exact modes respect duplicate, pay, location and role constraints",async()=>{
 const count=[]
 const row={company:"Example",title:"Office Assistant",location:"Atlanta, GA",url:"https://example.org/job/1",id:"a",distance:4,desc:"Office assistant. Pay $20 per hour.",listed:true,pay:[20,24,"hour"],availability:{status:"open"}}
 const search=async q=>{count.push(q.title);return {jobs:[row,{...row,id:"second",url:row.url+"-2"},{...row,company:"Far",distance:21},{...row,company:"Low",pay:[17,22,"hour"]},{...row,company:"Unrelated",title:"Senior Manager"}]}}
 const out=await compareJobs(search,options,prefs)
 assert.deepEqual(out.jobs.map(j=>j.company),["Example"])
 assert.equal(out.jobs[0].query.title,"Office Assistant")
 count.length=0
 await compareJobs(search,{...options,autoRelated:false},prefs)
 assert.deepEqual(count,["Receptionist"])
})
test("earnings with an explicit hourly range stay distinct from bonuses and unknown units",()=>{
 assert.deepEqual(startingRate("What You'll Earn 20-22/hour based on experience").pay,[20,22,"hour"])
 for(const s of ["Earn 20-22","What You'll Earn 22-20/hour based on experience","Potential bonus What You'll Earn 20-22/hour based on experience","What You'll Earn 20-22/week based on experience"])assert(!startingRate(s))
})
