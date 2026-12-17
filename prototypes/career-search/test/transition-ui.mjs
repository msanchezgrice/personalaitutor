import test from "node:test"
import assert from "node:assert/strict"
import {readFileSync} from "node:fs"
import vm from "node:vm"
import {data} from "../jobs.mjs"
const read=f=>readFileSync(new URL("../web/"+f,import.meta.url),"utf8")
const source=[read("shell.html").split("<script>")[2],read("engine.js"),...["intake","application","flow"].map(f=>read(f+".js"))].join("\n")
function render(expression){
 const c=vm.createContext({DB:data("map"),document:{addEventListener(){}}})
 return vm.runInContext(source+'\nObject.assign(s,{key:"warehouse",role:"Warehouse worker",detail:"I tracked orders.",goal:1,step:"goals"});\n'+expression,c)
}
test("a warehouse worker can choose a specific route without losing general options",()=>{
 const h=render("goals()")
 assert.ok(h.includes('data-do="choosepath:logistics"'))
 assert.ok(h.includes('data-do="build"'))
 assert.ok(h.includes('id="hours"'))
})
test("the confirmed job facts are available for drafting but a desk preference is not work experience",()=>{
 const facts=render('s.transition="logistics";s.answers={systems:"yes",desk:"yes",contact:"no"};applicant().items.join(" ")')
 assert.match(facts,/spreadsheet/)
 assert.doesNotMatch(facts,/desk job|coordinated shipments with drivers/)
})
test("a user can review answers on the map, and clearing the transition removes its questions",()=>{
 const h=render('s.transition="logistics";s.answers={systems:"yes"};pathMap()')
 assert.match(h,/data-do="routecheck"/)
 assert.match(h,/Logistics Clerk/)
 const general=render('s.transition="";s.answers={systems:"yes"};pathMap()')
 assert.doesNotMatch(general,/data-do="routecheck"/)
})

test("each path has specific employer searches separate from current openings",()=>{
 for(const [route,name] of [['bank','Citizens'],['claims','Aflac'],['logistics','Expeditors'],['health','BioLife']]){
  const html=render('employerDirectory("'+route+'")')
  assert.match(html,new RegExp(name))
  assert.match(html,/Check for local openings/)
  assert.doesNotMatch(html,/class="paper vacancy|Check my fit/)
 }
 assert.equal(render('employerDirectory("any")'),'')
})

test("both choices and the commute offer appear ahead of the collapsed title and location form",()=>{
 const h=render('s.lane="now";s.result={currentTitle:"Warehouse Associate",query:"Logistics Clerk",place:"Denver, CO",national:"available",radius:25,expandedRadius:35,queries:[],jobs:[{outside:true,track:"move"}]};results()')
 assert.ok(h.indexOf('data-do="scope:current"')>0)
 assert.ok(h.indexOf('data-do="scope:current"')<h.indexOf('id="query"'))
 assert.match(h,/<details class="editSearch"><summary>Edit search/)
 assert.doesNotMatch(h,/class="fartherSection"/)
})
test("when the visitor has expanded distance, never tell them to expand again",()=>{
 const h=render('s.showFarther=true;s.viewTrack="move";s.lane="now";s.result={currentTitle:"Warehouse Associate",query:"Logistics Clerk",place:"Denver, CO",national:"available",radius:25,expandedRadius:35,queries:[],jobs:[{id:"abc",source:"Example",company:"ABC",location:"Denver",kind:"On site",outside:true,track:"move",pay:[],url:"https://example.org",title:"Logistics Clerk",summary:"Job",distance:27}]};results()')
 assert.match(h,/class="fartherSection"/)
 assert.doesNotMatch(h,/Use the distance option above/)
})

test("job answers supply only affirmative, posting-specific evidence and remain optional",()=>{
 const start='s.job={id:"first",screen:{questions:[{key:"office",question:"Used Office?",fact:"I used Microsoft Office."}]}};'
 assert.match(render(start+'questionPanel({...s.job,availability:{status:"open"}})'),/Used Office\?/)
 for(const choice of ["no","skip","yes"]){
  const result=render(start+'s.job.replies={office:{choice:"'+choice+'"}}; [followScore(s.job),applicant().items.join(" ")]')
  assert.equal(result[1].includes("Microsoft Office"),choice==="yes")
  assert.equal(Math.sign(result[0]),choice==="yes"?1:choice==="no"?-1:0)
 }
 assert.doesNotMatch(render(start+'s.job.replies={office:{choice:"yes"}};s.job={id:"second"};applicant().items.join(" ")'),/Office/)
})
test("no employer or answer markup enters the follow-up UI",()=>{
 const html=render('questionPanel({id:"abc",availability:{status:"open"},screen:{questions:[{key:"detail",question:"<img src=x>",quote:"<script>alert(1)</script>"}]}})')
 assert.doesNotMatch(html,/<img|<script>/)
 assert.match(html,/Not sure/)
})

test("every map card opens listings and the two stretch paths explain uncertainty",()=>{
 const html=render('s.transition="logistics";pathMap()')
 for(const name of ["now","month","future"])assert.ok(html.includes('data-do="path:'+name+'"'))
 assert.equal((html.match(/openings</gi)||[]).length,2)
 assert.match(html,/Reach role/)
 assert.doesNotMatch(html,/Start my plan|Explore this goal|Practice a skill|30 days|4 weeks/)
 const events=read("events.js")
 assert.doesNotMatch(events.slice(events.indexOf('if(k==="path"'),events.indexOf('if(k==="week"')),/go\("(month|future)"\)/)
})
test("a minimum pay preference never defaults to an empty skill tab when another tab has open jobs",()=>{
 assert.equal(render('s.floor="27";firstTrack({reverse:{},jobs:[{track:"move",availability:{status:"open"}}]})'),"move")
})
test("the company brief and learning checklist come after the user marks an application submitted",()=>{
 const setup='s.job={id:"abc",title:"Logistics Clerk",company:"Express <Goods>",location:"Chicago, IL",source:"Board",kind:"Hybrid",distance:7,pay:[],summary:"Schedule pickups and notify customers of delays.",url:"https://example.org",availability:{status:"open"},screen:{verify:["Check shift"],questions:[]}};'
 const card=render(setup+'s.result={jobs:[s.job]};vacancy(s.job)')
 assert.doesNotMatch(card,/gapGuide|Prepare for this role/)
 const brief=render(setup+'interviewBrief(s.job,{stage:"applied",coach:"Use an example about routes.",profile:{items:[]}})')
 assert.match(brief,/Express &lt;Goods&gt;/)
 assert.match(brief,/Schedule pickups/)
 assert.match(brief,/gapGuide/)
 assert.match(brief,/roleQuiz/)
 assert.doesNotMatch(brief,/<Goods>|before applying/)
 assert.equal(render(setup+'interviewBrief(s.job,{stage:"draft"})'),"")
})
test("an early employer card shows posting links while checks run, without a premature fit verdict",()=>{
 const html=render('earlyCard({company:"Cloud & Co",title:"PM <Data>",location:"Austin, TX",url:"https://example.org/j/1200"})')
 assert.match(html,/Cloud &amp; Co/)
 assert.match(html,/PM &lt;Data&gt;/)
 assert.match(html,/https:\/\/example.org\/j\/1200/)
 assert.doesNotMatch(html,/Qualified|Check my fit|higher pay|<Data>/i)
})
test("a stretch search with unverified results offers a direct return to local alternatives",()=>{
 const h=render('s.lane="month";s.transition="logistics";s.result={query:"Dispatch Coordinator",place:"Naperville, IL",national:"available",radius:25,queries:[],jobs:[{id:"abc",source:"Example",company:"ABC",location:"Naperville",kind:"On site",pay:[],url:"https://example.org",title:"Dispatch Coordinator",summary:"Job",distance:9,availability:{status:"unknown"}}]};results()')
 assert.ok(h.includes('data-do="path:now"'))
 assert.match(h,/Logistics Clerk/)
 assert.match(h,/id="uncheckedJobs"[^>]+open/)
 assert.doesNotMatch(h,/How to get ready|Work sample/)
})
