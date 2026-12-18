import assert from 'node:assert/strict'
import test from 'node:test'
import {createHash} from "node:crypto"
import {workweek} from '../requirements.mjs'
import {deliver,identity} from '../draft-reminders.mjs'
import {officeMatch,officeTarget} from '../office-boards.mjs'
import {startingRate} from '../posting.mjs'

test("require both full-time evidence and a weekday shift without conflicting duties",()=>{
 const job={title:"Clerk",availability:{status:"open"},employerText:"Full time schedule. Monday through Friday, 7 am to 4 pm."}
 assert.equal(workweek(job),"confirmed")
 assert.equal(workweek({...job,employerText:job.employerText+" Exposure to seasonal conditions."}),"confirmed")
 for(const conflict of ["Alternate Saturdays","occasional weekends","rotating shifts","on call","PRN","temporary role","part-time contract","5 days in a 6-day period","Contracted"]){
   assert.equal(workweek({...job,employerText:job.employerText+" "+conflict}),"conflict")
 }
 for(const employerText of ["Monday to Friday 8am-4pm","Full time position. Training Monday-Friday 8am-4pm","Full time employees get benefits. Shift Mon-Fri","Full time schedule. Office hours Monday through Friday."]){
    assert.equal(workweek({...job,employerText}),"unknown")
 }
 assert.equal(workweek({...job,availability:{status:"open",fullTime:true},employerText:"8am-5pm, Monday-Friday"}),"confirmed")
 assert.equal(workweek({...job,availability:{status:"posted"}}),"unknown")
 assert.deepEqual(startingRate("Pay Range : $22.00 per hour to $23.00 per hour").pay,[22,23,"hour"])
})
test("nearby roles require matching duties and an active requisition",()=>{
 const job={title:"Accounts Receivable Specialist",employerText:"Process customer refunds, billing and credit memos",availability:{status:"open"}}
 assert(officeMatch("Billing Clerk",job))
 assert(!officeMatch("Bank Teller",job))
 assert(!officeMatch("Billing Clerk",{...job,employerText:"Sell customer subscriptions"}))
 const link="https://careers.dhl.com/global/en/job/DPDHGLOBAL11205228ENGLOBALEXTERNALTALENTREEF/Material-Handler"
 assert(officeTarget(new URL(link)))
 assert(!officeTarget(new URL(link+"?redirect=bad")))
})
test("preview and unconfirmed accounts cannot send, receipts prevent repeats and withdrawal wins",async()=>{
 const now=Date.now(),email="person@sample.invalid"
 const pref={enabled:true,qa:false,fingerprint:createHash('sha256').update(email).digest('hex')}
 const u={id:"test",createdAt:now-25*3600000,primaryEmailAddressId:'e',emailAddresses:[{id:'e',verification:{status:'verified'},emailAddress:email}],privateMetadata:{applicationRemindersV1:pref}}
 let sends=0
 const ops={now:()=>now,get:async()=>u,prepare:async()=>({send:true}),progress:async()=>({paid:false,stages:['draft']}),send:async({key,to,rule})=>{
   assert.equal(to,email);assert.equal(rule.id,'review');assert.match(key,/^application-v1-[a-f0-9]{64}-review$/)
   sends++;return {ok:true,messageId:"example"}
 },record:async(id,name,receipt)=>{pref[name]=receipt}}
 assert.equal(identity({...u,createdAt:now-73*3600000},now),undefined)
 for(const patch of [{enabled:false},{qa:true},{fingerprint:'other'}]){
   const old={...pref};Object.assign(pref,patch);assert.equal(await deliver("test",ops),"skip");Object.assign(pref,old)
 }
 for(const state of [{paid:true,stages:['draft']},{paid:false,stages:['draft','applied']}]){
   assert.equal(await deliver("test",{...ops,progress:async()=>state}),"skip")
 }
 assert.equal(await deliver("test",{...ops,prepare:async()=>({send:false})}),"held")
 assert.equal(await deliver("test",{...ops,prepare:async()=>{pref.enabled=false;return {send:true}}}),"skip")
 pref.enabled=true
 assert.equal(await deliver("test",ops),"accepted")
 assert.equal(await deliver("test",ops),"skip")
 assert.equal(sends,1)
})

import {inspect,probeTarget} from '../availability.mjs'
test("verify third-party recruiter, role, actual city and live application before using its hourly range",async()=>{
 const j={url:"https://jobs.yellowstonelocal.com/o/office-assistant-12345678",title:"Office Assistant",location:"Atlanta, Georgia",company:"Yellowstone Local"}
 const post={company_name:j.company,city:"Atlanta",state_code:"GA",country_code:"US",published_at:new Date().toISOString(),
  careers_url:j.url,careers_apply_url:j.url+"/c/new",status:"published",title:j.title,slug:"office-assistant-12345678",
  description:"Office administration. ".repeat(24),requirements:"Calendar management and record keeping.",
  salary:{min:"20",max:"22",period:"hour",currency:"USD"},employment_type_code:"fulltime_permanent"}
 const run=patch=>inspect(j,async()=>Response.json({offer:{...post,...patch}}))
 assert.equal(probeTarget(j.url+"?ref=other"),null)
 assert.equal(probeTarget(j.url+"/c/new"),null)
 assert.deepEqual((await run({})).band,[20,22,"hour"])
 assert.equal((await run({})).status,"posted")
 for(const patch of [{city:"Marietta"},{title:"Other"},{company_name:"Another agency"},{careers_apply_url:"https://example.com"},{status:"expired"},{requirements:""}]){
   assert.equal((await run(patch)).status,"unknown")
 }
})
