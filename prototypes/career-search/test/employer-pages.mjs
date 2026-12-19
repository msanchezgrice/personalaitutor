import test from "node:test"
import assert from "node:assert/strict"
import {startingRate,mergeRate} from "../posting.mjs"
import {inspect} from "../availability.mjs"

test("read hourly base rates from narrative and preserve conflicting and conditional pay as unknown",()=>{
 for(const [s,lo,hi] of [["Pay: $20.00 – $22.00/hour",20,22],["Compensation: $26.48 per hour",26.48,26.48],["Pay rate: $18/hr on W2",18,18],["$20/hr Base Rate",20,20],["Salary: $18.00 To $22.00 Hourly",18,22]])
  assert.deepEqual(startingRate(s)?.pay,[lo,hi,"hour"],s)
 for(const s of ["Compensation $25/hr (Subject to Compensation Study Upon Candidate Selection)","Estimated pay: $39/hr","Target compensation: $80/hr","Bonus pay: $99/hr","Pay: $18 Annually","Pay: $18/hr after training","Holiday pay: $18/hr","Total compensation: $29/hr","Up to $25/hr Base Rate","$20/hr Base Rate. Pay: $16/hr","Overtime pay: $51/hr","Pay: $21/hr + commission"])assert.equal(startingRate(s),null,s)
 assert.equal(mergeRate({listed:true,pay:[21,null,"hour"]},[21,21,"hour"]).listed,true)
 assert.equal(mergeRate({listed:true,pay:[19,22,"hour"]},[21,22,"hour"]).listed,false)
})

test("pay is tied to the exact Paycom requisition, employer, location and clock",async()=>{
 const key="a".repeat(32), host="https://www.paycomonline.net/v4/ats/web.php/"
 const row={url:host+"jobs/ViewJobDetails?job=309223&clientkey="+key,company:"Acme",title:"Customer Service Representative",location:"Austell, Georgia"}
 const raw={"@type":"JobPosting",url:host+"portal/"+key+"/jobs/309223",title:row.title+" - Austell, GA",hiringOrganization:{name:"ACME INC."},description:"Answer customer questions and maintain records. ".repeat(14),datePosted:new Date().toISOString(),jobLocation:{address:{addressLocality:"Austell",addressRegion:"GA",addressCountry:"USA"}},baseSalary:{currency:"USD",value:{minValue:19,maxValue:22,unitText:"HOUR"}}}
 const get=()=>inspect(row,async u=>{assert.equal(u,host+"portal/"+key+"/jobs/309223");return new Response('<script type="application/ld+json">'+JSON.stringify(raw)+'</script>')})
 assert.deepEqual((await get()).band,[19,22,"hour"])
 assert.equal((await get()).status,"posted")
 raw.baseSalary.value.minValue=0
 assert.equal((await get()).band,undefined)
 raw.jobLocation.address.addressRegion="FL"
 assert.equal((await get()).status,"unknown")
 raw.jobLocation.address.addressRegion="GA"
 raw.url+="1"
 assert.equal((await get()).status,"unknown")
})


test("a fresh browser check and a matching live requisition are both required on script-rendered boards",async()=>{
 const {pageRecord,readPage}=await import("../employer-pages.mjs")
 const j={company:"Acme",title:"Customer Service Representative",location:"Austell, Georgia",date:new Date().toISOString().slice(0,10),url:"https://workforcenow.adp.com/mascsr/default/mdf/recruitment/recruitment.html?cid=05ef3f24-b87c-417d-8385-4b7439c6512e&ccId=19000101_000001&jobId=627023&lang=en_US"}
 const info={text:j.title+"\nAustell, GA\nSalary: $19 to $22 hourly. "+"Customer calls and product questions. ".repeat(20),buttons:["Apply"],url:j.url}
 const site={status:"posted",requirements:info.text,band:[19,22,"hour"]}
 const record=pageRecord(j,info,Date.now())
 assert(record)
 assert.equal(pageRecord(j,{...info,buttons:[]},Date.now()),undefined)
 assert.equal(pageRecord(j,{...info,url:j.url.replace("627023","627024")},Date.now()),undefined)
 assert.equal(pageRecord(j,{...info,text:info.text.replace("Austell, GA","Atlanta, GA")},Date.now()),undefined)
 assert.equal((await readPage(record,false,async()=>site)).availability.status,"open")
 assert.equal(await readPage(record,false,async()=>({status:"closed"})),undefined)
 assert.equal(await readPage({...record,at:Date.now()-86400001},false,async()=>site),undefined)
 assert.equal((await readPage(record,false,async()=>({...site,band:[18,20,"hour"]}))).listed,false)
})

test("retail pay uses guaranteed hourly base only, never incentive earnings",()=>{
 assert.deepEqual(startingRate("You can earn $16.00 to $21.00 per hour in base pay, plus up to $18,000 in incentives.")?.pay,[16,21,"hour"])
 assert.equal(startingRate("Earn up to $19 per hour in base pay"),null)
 assert.equal(startingRate("You can earn $17 to $25 per hour in commissions."),null)
 assert.deepEqual(startingRate("Compensation: $26.48 per hour. Work in seasonal conditions.")?.pay,[26.48,26.48,"hour"])
})
test("direct employer search requires matching location, open application and stable requisition",async()=>{
 const {searchCareers}=await import("../employer-pages.mjs")
 const {locate}=await import("../jobs.mjs")
 const response=async()=>Response.json({jobPostings:[
  {title:"Retail Sales Associate",externalPath:"/job/Atlanta-GA/Retail-Sales-Associate_R10000",locationsText:"Atlanta, GA"},
  {title:"Retail Sales Associate",externalPath:"/job/Chicago-IL/Role_R10001",locationsText:"Chicago, IL"},
  {title:"Store Manager",externalPath:"/job/Atlanta-GA/Role_R10002",locationsText:"Atlanta, GA"},
  {title:"Retail Sales Associate",externalPath:"//other.com/role",locationsText:"Atlanta, GA"}
 ]})
 const get=check=>searchCareers(locate("Atlanta, GA"),["Retail Sales Associate"],true,null,response,check)
 const rows=await get(async j=>({status:"open",requirements:"Paid hourly. Base pay $17 per hour. ".repeat(15)}))
 assert(rows.jobs.length>=1)
 assert(rows.jobs.every(j=>j.url.endsWith("_R10000")&&j.pay[0]===17))
 assert.equal((await get(async()=>({status:"posted",requirements:"Hiring now"}))).jobs.length,0)
})

test("Ryder postal suffixes and Ameris branches still require the correct city and an open posting",async()=>{
 const {searchCareers}=await import("../employer-pages.mjs")
 const {locate}=await import("../jobs.mjs")
 const request=async u=>{
   const bank=u.includes("amerisbank.")
   const title=bank?"Bank Teller":"Warehouse Associate"
   const locations=bank?["GA-Atlanta-Piedmont","GA-AtlantaNorth","GA-Macon-West"]:["USA - Atlanta GA 30315","Atlanta IL 61723","Atlanta GA 30315 remote"]
   return Response.json({jobPostings:locations.map((locationsText,n)=>({locationsText,title,externalPath:"/job/Atlanta-GA/Test_R1000"+n}))})
 }
 for(const [term,company] of [["Bank Teller","Ameris Bank"],["Warehouse Associate","Ryder System, Inc."]]){
   const r=await searchCareers(locate("Atlanta, GA"),[term],true,null,request,async j=>({status:j.company===company?"open":"unknown",requirements:"Job description. ".repeat(44)}))
   assert.equal(r.jobs.length,1)
   assert.match(r.jobs[0].url,/R10000$/)
 }
})
