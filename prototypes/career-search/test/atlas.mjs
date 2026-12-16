import test from "node:test";
import assert from "node:assert/strict";
import * as matching from "../matching.mjs";
import * as source from "../jobs.mjs";
import engine from "../web/engine.js";

const benchmark={at:1,year:[40000,50000,65000],hour:[20,25,32]};
const base={title:"Operations Assistant",company:"Example",id:"a",listed:true,pay:[56000,59000,"year"],date:"2026-12-11",requirements:"Office administration and Excel",location:"Chicago, Illinois",desc:"Full time, base salary of $56,000",kind:"In-Person"};
const run=(patch={},prefs={})=>matching.evaluateJob({...base,...patch},{history:"Office administration and Excel",unit:"year",market:benchmark,...prefs});

test("a market scenario can identify upside but cannot confer a raise or eligibility",()=>{
 const r=run();
 assert.equal(r.raise,false);
 assert.equal(r.match,false);
 assert.equal(r.scenario?.position,"above");
 assert.equal(r.scenario.delta,6000);
 assert.equal(r.scenario.pct,12);
 assert.equal(run({pay:[67000,null,"year"]}).scenario.position,"above-upper");
 assert.equal(run({pay:[50000,78000,"year"]}).scenario.position,"below");
});
test("sensitivity uses native hourly percentiles and the user's actual pay overrides it",()=>{
 assert.equal(run({pay:[28,31,"hour"]}).scenario?.delta,3);
 assert.equal(run({pay:[34,null,"hour"]},{market:{...benchmark,hour:[]}}).scenario,null);
 assert.equal(run({estimated:true}).scenario,null);
 assert.equal(run({listed:false}).scenario,null);
 assert.equal(run({pay:[null,99999,"year"]}).scenario,null);
 assert.equal(run({pay:[56000,null,"year"]},{market:{...benchmark,year:[6,4,5]}}).scenario,null);
 assert.equal(run({},{currentPay:70000}).scenario,null);
});
test("project and commission pay, temp roles and reduced hours do not imply steady income",()=>{
 for(const desc of ["This is part-time work","6-month contract","100% commission","Seasonal staff","temporary role for fall","Per diem, 15 hours per week"]){
   const s=run({desc},{currentPay:45000});
   assert.equal(s.raise,false,desc);
   assert.equal(run({desc}).scenario,null);
 }
});
test("an hours or required-license conflict stays out even if the title and pay look good",()=>{
 assert.ok(run({desc:"State license required for this position"}).verify.some(x=>/credential/i.test(x)))
 assert.ok(run({desc:"Schedule includes mandatory overnight shifts"},{limits:"daytime only"}).gaps.length)
});
test("equivalent titles expand searches while explicit level and occupation stay intact",()=>{
 assert.ok(source.titles("Help Desk Analyst").includes("Service Desk Analyst"))
 assert.ok(source.titles("Accounts Payable Clerk").includes("Accounts Payable Specialist"))
 assert.ok(!source.titles("Senior Product Manager").includes("Product Manager"))
});
test("a career path explains a shared skill, gap and real task without assigning an unknown title",()=>{
 const e=engine(source.data("map"));
 const paths=e.pathways?.("43-4051.00")||[];
 assert.ok(paths.length>=3);
 for(const p of paths){
   assert.notEqual(p.code,"43-4051.00");
   assert.ok(p.shared && p.gap && p.task && p.shared!==p.gap);
 }
 assert.deepEqual(e.pathways("unknown"),[]);
});
test("a new specialization with ambiguous local pay falls back to the broader occupation or asks",()=>{
 const e=engine(source.data("map"));
 assert.equal(e.occupationCode?.("o:15-1212.00","Information Security Analyst"),"15-1212.00");
 assert.equal(e.occupationCode("custom","Kitchen astronaut"),null);
 assert.equal(e.occupationCode("warehouse","Warehouse Worker"),"53-7062.00");
});

test("held-out occupations stay out of both ends of training pairs and paths resolve to catalog tasks",()=>{
 const db=source.data("map");
 const report=db.atlas?.evaluation;
 assert.ok(report?.heldOut>100);
 assert.equal(report.leakage,0);
 assert.ok(report.hits10>0 && report.recall10>0 && report.trainingPairs>10000);
 assert.ok(report.syntheticUsers>=2000);
 let count=0;
 for(const key of Object.keys(db.atlas.links)){
  const options=engineOnce(key)
  assert.equal(new Set(options.map(p=>p.code)).size,options.length)
  for(const p of options)assert.ok(db.occupations[p.code]?.tasks.includes(p.task))
  if(options.length)count++
 }
 assert.ok(count>700)
 function engineOnce(k){return e.pathways(k)}
});
const e=engine(source.data("map"))

const csv = 'Location,Annual Low (10%),Annual QL (25%),Annual Median (50%),Annual QU (75%),Annual High (90%),Hourly Low (10%),Hourly QL (25%),Hourly Median (50%),Hourly QU (75%),Hourly High (90%)\nUnited States,1,3,6,7,9,1,2,3,4,5\nNew York,1,4,7,8,9,1,2,3,4,5\nCentral East New York nonmetropolitan area,1,2,3,4,5,n/a,n/a,n/a,n/a,n/a\n"New York-Newark-Jersey City, NY-NJ",1,"$40,000","$61,150","$72,000",90000,1,19,30,35,40';
test("wage areas use the actual metro, never a state substring or hidden cross-period conversions",()=>{
 const res=source.wageArea?.(csv,source.locate("New York, NY"));
 assert.equal(res?.year?.[1],61150);
 assert.equal(source.wageArea(csv,source.locate("Buffalo, NY")).year[1],7);
 assert.equal(source.wageArea(csv,source.locate("")).year[1],6);
 assert.equal(source.wageArea("Error",source.locate("OH")),null);
});
test("trend parser keeps state and US periods distinct and refuses a missing forecast",()=>{
 const html='<dt class="col">Projected growth <small>(2024-2034)</small></dt><dd>2%</dd><dt>Projected annual job openings</dt><dd>1,500</dd><dt class="col">Projected growth <small>(2025-2035)</small></dt><dd>-4%</dd><dt>Projected annual job openings</dt><dd>9,100</dd>';
 assert.deepEqual(source.outlooks?.(html),[{period:"2024-2034",growth:2,openings:1500},{period:"2025-2035",growth:-4,openings:9100}]);
 assert.deepEqual(source.outlooks("unknown"),[]);
});
test("product paths are grounded in published occupational relationships or an explicit bridge",()=>{
 const db=source.data("map");
 const paths=e.pathways("43-4051.00");
 assert.ok(paths.every(p=>db.occupations["43-4051.00"].related.includes(p.code)));
 assert.ok(e.pathways("53-7062.00").some(p=>p.code==="43-5071.00"));
});
test("a market comparator keeps stronger options ahead of otherwise equal lateral openings",async()=>{
 const jobs=[{...base,id:"low",pay:[42000,58000,"year"]},base]
 const res=await matching.shortlist({jobs},{title:base.title,criteria:{history:base.requirements,market:benchmark}});
 assert.equal(res.jobs[0].id,"a");
 assert.equal(res.jobs[0].screen.match,false)
});

test("NY boroughs share the metro while a different Brooklyn cannot silently move to NYC",()=>{
 assert.equal(source.wageArea(csv,source.locate("Brooklyn, NY")).year[1],61150)
 assert.equal(source.wageArea(csv,{city:"Brooklyn",state:"Ohio",abbr:"OH"}).year[1],6)
});
test("use a conservative reference by related tenure and keep user pay authoritative",()=>{
 const bands={year:[40000,50000,65000],hour:[20,25,32]};
 for(const [years,i] of [["",1],["0",0],["1.5",0],["5",1],["8",2],["invalid",1]]){
   assert.equal(source.benchmarkFor({bands},{years}).at,i)
 }
 assert.equal(source.benchmarkFor({bands},{currentPay:16}),null);
 assert.equal(source.benchmarkFor(null,{}),null);
});
test("canonical job searches use the catalog across groups without adding senior or unrelated terms",()=>{
 const families=new Set()
 let expanded=0
 for(const [code,job] of Object.entries(source.data('map').occupations)){
   const variants=source.titles(job.titles[0])
   if(variants.some(t=>job.titles.slice(1).includes(t))){
     families.add(code.slice(0,2));expanded++;
   }
 }
 assert.ok(expanded>=500,"expanded "+expanded)
 assert.ok(families.size>=22)
 assert.ok(!source.titles("Accountants and Auditors").includes("Audit Partner"))
 assert.deepEqual(source.titles("Niche Custom Role"),["Niche Custom Role"])
});
test("the pay goal does not suggest dropping a preparation level to earn more",()=>{
 assert.ok(e.pathways("29-1141.00",{higher:true}).every(p=>p.level>=0));
 assert.equal(e.pathways("53-7062.00")[0].query,"Inventory Control Specialist")
 assert.equal(e.occupationCode("product","Product Manager"),null)
})
test("a category tagged at the end of a different job is not a matching title",()=>{
 const candidate=(query,title)=>source.normalize({
  _id:"role",job_title:title,company_name:"Example",locations:[{country:"United States",city:"Chicago",region:"Illinois"}],
  description:"A real job description",application_link:"https://example.com/jobs/2"
 },source.locate(""),25,[query])
 assert.equal(candidate("Design Manager","Account Technology Manager (ATM) - IC Design & Verification"),null);
 assert.equal(candidate("Cloud Engineer","Product Quality Engineer, Google Cloud"),null);
 assert.ok(candidate("Cloud Engineer","Senior Cloud Infrastructure Engineer"));
 assert.ok(candidate("Design Manager","Manager, Design"));
 assert.ok(candidate("Design Manager","Manager, Studio Design"));
 assert.ok(candidate("Systems Engineer","Engineer Systems 3"));
 assert.equal(candidate("Training Manager","Manager in Training"),null);
 assert.equal(candidate("Design Manager","Project Manager, Data Center Design"),null);
 assert.ok(candidate("Customer Service Representative","Customer Service Representative – Client Support"));
});
test("a shared title cannot hide a different technical field or required specialty",()=>{
 for(const [title,history] of [
   ["Electrical Design Manager","Graphic designer working on brand and marketing design"],
   ["Senior HVAC Design Manager","Illustrator working on brand design"],
   ["Nurse Educator – Pediatrics","Nursing and teaching in cardiology"],
   ["Product Quality Engineer – Semiconductor","Cloud operations and DevOps"]
 ]){
   const result=run({title},{history})
   assert.ok(result.verify.some(t=>t.startsWith("Confirm experience in ")),title)
 }
 assert.ok(!run({title:"Electrical Design Manager"},{history:"Electrical systems design"}).verify.some(t=>t.startsWith("Confirm experience in ")))
})
