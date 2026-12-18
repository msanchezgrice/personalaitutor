import assert from "node:assert/strict"
import {test} from "node:test"
import {createHash} from "node:crypto"
import {checkPosting,prompts} from "../requirements.mjs"
import reviews from "../data/posting-checks.json" with {type:"json"}
import {startingRate} from "../posting.mjs"

test("only the current, reviewed, open posting with supported pay can be checked",()=>{
 const job={company:"Example",title:"Clerk",url:"https://example.org/1",pay:[20,22,"hour"],listed:true,payEvidence:"$20 per hour",availability:{status:"open"},screen:{advertised:true},employerText:"High school required."}
 const row={company:job.company,title:job.title,url:job.url,years:1,checks:["hs"],sha256:createHash("sha256").update("highschoolrequired").digest("hex")}
 assert.equal(checkPosting(job,row).checks[0].label,prompts.hs)
 for(const patch of [{company:"Other"},{estimated:true},{outside:true},{url:"https://example.org/2"},{payEvidence:""},{pay:[]},{availability:{status:"posted"}},{employerText:"High school required. CPR required."}]){
  assert.equal(checkPosting({...job,...patch},row),undefined)
 }
 assert.equal(new Set(reviews.map(r=>r.url)).size,reviews.length)
 for(const row of reviews)assert(row.checks.length&&row.checks.every(k=>Object.hasOwn(prompts,k)))
})
test("preserve explicit annual lower bounds and reject ambiguous amounts",()=>{
 assert.deepEqual(startingRate("Classification Grade 7 | Range from $63,000.00/yr").pay,[63000,null,"year"])
 assert.deepEqual(startingRate("Salary: $70,000 + per year").pay,[70000,null,"year"])
 assert.equal(startingRate("Compensation $25/hr subject to compensation study"),null)
 assert.equal(startingRate("Range $18.50-$20"),null)
})
import {dueReminder} from "../draft-reminders.mjs"
test("only the relevant reminder for an opted-in verified account, once",()=>{
 const base={verified:true,consent:true,qa:false,suppressed:false,paid:false,age:1,stage:"empty",sent:[]}
 assert.equal(dueReminder(base).id,"start")
 assert.equal(dueReminder({...base,age:24,stage:"draft"}).id,"review")
 assert.equal(dueReminder({...base,age:48,stage:"started"}).id,"follow")
 for(const flags of [{sent:["start"]},{qa:true},{paid:true},{consent:false},{verified:false},{suppressed:true},{age:0.2},{age:24},{age:48,stage:"applied"},{age:72,stage:"started"}]){
  assert.equal(dueReminder({...base,...flags}),undefined)
 }
})
