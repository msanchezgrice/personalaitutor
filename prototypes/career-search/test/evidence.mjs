import test from "node:test"
import assert from "node:assert/strict"
import {startingRate,refinePosting,followUps,orderJobs} from "../posting.mjs"
import {inspect,probeTarget} from "../availability.mjs"
import {shortlist} from "../matching.mjs"
const url="https://credit.wd12.myworkdayjobs.com/External/job/Granger-Indiana/Universal-Banker_R-1234"
const j={url,title:"Universal Banker",company:"Credit",location:"Granger, IN",id:"a",desc:"Retail service",requirements:"Retail experience",pay:[],listed:false,availability:{status:"posted"}}
const detail="Base pay: Starting at $19.25/hour. High school diploma or GED required. "+"Work in a branch helping customers. ".repeat(18)
test("a starting floor needs a base, a period and one consistent amount",()=>{
 for(const text of ["Starting at $24/hr after training","Starting at $19 per hour. Starting at $24 per hour.","Referral bonus: $20 per hour","Up to $25 per hour","Expected earnings of $46,000","Starting pay is $19.", "Target compensation: $18/hr","Starting at $18/month","Base pay: $25 to $20 hourly","Starting at $19/hr for part-time employees"])assert.equal(startingRate(text),null,text)
 assert.deepEqual(startingRate(detail).pay,[19.25,19.25,"hour"])
 assert.deepEqual(startingRate("Annual base salary range: $53,500–$60,000.").pay,[53500,60000,"year"])
 assert.deepEqual(startingRate("Starting pay is $19.00 per hour").pay,[19,19,"hour"])
})
test("apply evidence requires matching employer identity and an explicit application signal",async()=>{
 const base={title:j.title,externalUrl:url,jobReqId:"R-1234",jobPostingSiteId:"External",location:"Granger, Indiana",canApply:true,posted:true,jobDescription:detail,startDate:new Date().toISOString()}
 const probe=opts=>inspect(j,async(u,o)=>{assert.equal(o.redirect,"manual");return Response.json({jobPostingInfo:{...base,...opts}})})
 assert.equal((await probe({})).status,"open")
 for(const opts of [{title:"Teller"},{canApply:false},{posted:false},{location:"South Bend"},{jobReqId:"Z-123"},{externalUrl:url+"not-same"},{jobPostingSiteId:"Internal"}])assert.notEqual((await probe(opts)).status,"open")
 assert.equal(probeTarget("https://recruiting.paylocity.com/Recruiting/Jobs/Details/123456?x=2"),"https://recruiting.paylocity.com/Recruiting/Jobs/Details/123456")
 assert.equal(probeTarget("https://recruiting.paylocity.com/a/b"),null)
})
test("employer quote fills missing pay without mutating shared results or trusting a conflict",()=>{
 const row={...j,employerText:detail}
 const priced=refinePosting(row)
 assert.equal(priced.pay[0],19.25)
 assert.equal(priced.listed,true)
 assert.equal(row.listed,false)
 assert.ok(priced.payEvidence.includes("$19.25"))
 const dispute=refinePosting({...row,listed:true,pay:[21,24,"hour"]})
 assert.equal(dispute.listed,false)
 assert.ok(dispute.rateNote)
})
test("questions use actual requirements and avoid treating preferences as gates",()=>{
 const q=(text,p={})=>followUps({...j,employerText:text},p).map(x=>x.key)
 assert.ok(q(detail).includes("diploma"))
 assert.ok(!q(detail,{education:"2"}).includes("diploma"))
 assert.ok(!q("High school diploma preferred.").includes("diploma"))
 assert.ok(q("Required qualifications: Experience with Microsoft Excel.").includes("excel"))
 assert.ok(q("Must be available to work Saturdays.").includes("weekend"))
 assert.ok(!q("No weekends required.").includes("weekend"))
 assert.ok(!q("Previous Excel experience preferred.").includes("excel"))
})
test("pay, evidence and missing requirements influence ranking without promoting unverified jobs",async()=>{
 const job=(id,status,pay)=>({...j,id,company:id,availability:{status},pay:[pay,pay,"hour"],listed:true,desc:"Retail experience"})
 const opts={title:j.title,criteria:{currentPay:17,unit:"hour",history:"Retail experience"}}
 const {jobs}=await shortlist({jobs:[job("cheaper","open",14),job("closed","closed",28),job("strong","open",20),job("unconfirmed","unknown",32)],requireLive:true},opts,async list=>list.map((x,index)=>({id:x.id,index,fit:"supported",reason:"Retail experience"})))
 assert.deepEqual(jobs.map(z=>z.id),["strong","cheaper","unconfirmed"])
 assert.equal(jobs[0].screen.match,true)
 assert.ok(orderJobs(jobs[0],jobs[1])<0)
})
test("training travel is a precise question with a duration and cannot imply availability",()=>{
 const prompts=followUps({...j,employerText:"New hires require 6-8 weeks of travel for training."})
 assert.equal(prompts.length,1)
 assert.equal(prompts[0].question,"Can you travel for 6-8 weeks to complete training?")
})
