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
