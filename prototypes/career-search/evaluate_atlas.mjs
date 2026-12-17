// Run without any live candidate, employer or API data.
import assert from "node:assert/strict";
import {data, titles, benchmarkFor} from "./jobs.mjs";
import {evaluateJob} from "./matching.mjs";
import engine from "./web/engine.js";

const db=data("map"), e=engine(db);
const profiles=[
  {years:0,goal:0,count:1,level:1},
  {years:3,goal:1,count:2,level:2},
  {years:10,goal:2,count:3,level:3},
  {years:"",goal:1,count:1,level:0}
];
const stats={roles:0,runs:0,directTitle:0,clarify:0,withPaths:0,searches:0,
  usableRoute:0,expanded:0,benchmarkTests:0,byFamily:{}};
for(const [code,o] of Object.entries(db.occupations)){
  const title=o.titles[0], queries=titles(title);
  if(queries.some(q=>o.titles.slice(1).includes(q))) stats.expanded++;
  if(!db.atlas.links[code])continue;
  stats.roles++;
  const hits=e.candidates(title);
  if(hits.some(r=>e.occupationCode(r.key,title)===code)) stats.directTitle++;
  if(hits.length!==1)stats.clarify++;
  const group=stats.byFamily[code.slice(0,2)]??={roles:0,path:0,sameLevelOrUp:0};
  group.roles++;
  if(e.pathways(code).length){group.path++;stats.withPaths++}
  if(e.pathways(code,{higher:true}).length)group.sameLevelOrUp++;
  // A user chooses the intended occupation after any clarification.
  const f=e.form("o:"+code,title);
  for(const {years,goal,count,level} of profiles){
    const choices=f.tasks.slice(0,count).map((_,i)=>i);
    const routes=e.routes(f,goal,"","",goal===2?f.tasks.at(-1):"",choices,f.tasks[0],level,false);
    stats.runs++;
    if(routes.some(r=>r.name&&r.name.length<=92&&titles(r.name).length))stats.usableRoute++;
    for(const p of e.pathways(code,{higher:goal===1})){
      assert.ok(p.gap&&p.shared&&p.task&&p.code!==code);
      if(goal===1)assert.ok(p.level>=0);
      assert.ok(titles(p.query).length);
      stats.searches++;
    }
    // Salary scenarios are test fixtures only. No claim of live inventory.
    const bands={year:[40000,52000,64000],hour:[19,25,32]};
    const market=benchmarkFor({bands},{years});
    const history=f.tasks.slice(0,count).join(" ");
    const reference=market.year[market.at];
    for(const [pay,terms,estimated,expected] of [
      [reference+1000,"Full time",false,"above"],
      [reference-1000,"Full time",false,"below"],
      [reference+25000,"Part-time",false,null],
      [reference+30000,"Full time",true,null]
    ]){
      const v=evaluateJob({title:"Office Assistant",location:"City, ST",desc:terms,estimated,
        requirements:"Office support",listed:true,pay:[pay,null,"year"]},{market,history,years});
      assert.equal(v.match,false);
      assert.equal(v.raise,false);
      if(expected===null)assert.equal(v.scenario,null);
      else assert.equal(v.scenario.position.startsWith(expected),true);
      stats.benchmarkTests++;
    }
  }
}
assert.equal(stats.roles,db.atlas.evaluation.occupations);
assert.equal(stats.runs,stats.usableRoute);
console.log(JSON.stringify(stats,null,2));
