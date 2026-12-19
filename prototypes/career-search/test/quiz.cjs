const {chromium}=require("@playwright/test")
const fs=require("node:fs"),assert=require("node:assert/strict"),path=require("node:path")
const asset=name=>fs.readFileSync(path.join(__dirname,"../../../apps/web/public/career-studio",name),"utf8")
;(async()=>{
 const b=await chromium.launch({channel:"chrome"})
 try{
  const p=await b.newPage({viewport:{width:375,height:812}})
  p.setDefaultTimeout(3500)
  const errors=[],searches=[]
  p.on("pageerror",e=>errors.push(e.message))
  await p.route("https://example.org/**",async r=>{
   const req=r.request()
   if(req.resourceType()==="document")return r.fulfill({contentType:"text/html",body:"<meta charset=utf-8><style>"+asset("studio.css")+"</style>"+asset("apply-quiz.html")})
   if(req.url().endsWith("/jobs")){
    searches.push(req.postDataJSON())
    return r.fulfill({json:{place:"Atlanta, GA",jobs:[],sources:[]}})
   }
   return r.fulfill({json:{drafts:[]}})
  })
  await p.goto("https://example.org/apply?utm_content=career_quiz")
  assert.equal(await p.locator("textarea").count(),0)
  assert.equal(await p.locator("[data-do^='quizArea:']").count(),9)
  await p.addScriptTag({content:asset("studio.js")})
  await p.evaluate(()=>{window.events=[];window.jobStudio={track:(...args)=>events.push(args)};window.startJobStudio(new AbortController().signal)})
  await p.waitForFunction(()=>events.some(([e])=>e==="step"))
  const click=k=>p.locator('[data-do="'+k+'"]').first().click()
  for(let i=0;i<9;i++){
   for(let g=0;g<4;g++){
    await click("quizArea:"+i)
    await click("quizGoal:"+g)
    const offered=await p.locator(".titlePick strong").allTextContents()
    assert.equal(new Set(offered).size,3)
    assert.doesNotMatch(await p.innerText("main"),/undefined|\$19|Create an account/)
    assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
    await click("pickTitle:0")
    assert.equal(await p.inputValue("#query"),offered[0])
    assert.equal(await p.isChecked("#weekdays"),g===0)
    await click("titleIdeas")
    await click("quickHome")
   }
  }
  assert.equal(searches.length,0)
  await click("quizArea:2");await click("quizGoal:0");await click("pickTitle:0")
  await p.fill("#floor","19")
  await click("quickFind")
  await p.waitForSelector('#stage[data-step="results"]')
  assert.equal(searches.length,1)
  const q=searches[0]
  assert.equal(q.title,"Medical Receptionist")
  assert.equal(q.location,"Atlanta, GA")
  assert.equal(+q.criteria.floor,19)
  assert(q.strictRadius&&q.autoRelated)
  assert.doesNotMatch(JSON.stringify(q.criteria),/patient|healthcare|medical/i)
  assert(!await p.evaluate(()=>events.some(([,action])=>action==="quickJoin")))
  assert.deepEqual(errors,[])
  console.log("36 quiz paths, title selection, back, radius, pay, evidence isolation and guest search passed.")
 }finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
