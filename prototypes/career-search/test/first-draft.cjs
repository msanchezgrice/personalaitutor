const {chromium}=require("@playwright/test"),assert=require("node:assert/strict")
const fs=require("node:fs"),path=require("node:path")
const root=path.resolve(__dirname,"../../../apps/web/public/career-studio")
;(async()=>{
 const browser=await chromium.launch({channel:"chrome"})
 try{
 const page=await browser.newPage({viewport:{width:390,height:844}})
 const src=f=>fs.readFileSync(path.join(root,f),"utf8")
 const errors=[]
 page.on('pageerror',e=>errors.push(e.message))
 await page.route("https://example.org/**",r=>r.request().resourceType()==="document"?r.fulfill({contentType:"text/html",body:'<style>'+src('studio.css')+'</style>'+(fs.existsSync(path.join(root,"apply.html"))?src("apply.html"):src("intro.html"))}):r.fulfill({json:{drafts:[]}}))
 await page.goto("https://example.org/apply")
 assert.equal(await page.locator("#detail").count(),1,"one work task should be available before the client bundle")
 await page.fill("#detail","I schedule appointments and answer phones.")
 await page.addScriptTag({content:src('studio.js')})
 await page.evaluate(()=>{window.events=[];window.jobStudio={track:(...args)=>events.push(args)};window.startJobStudio(new AbortController().signal)})
 await page.waitForFunction(()=>events.some(([e])=>e==="step"),null,{timeout:5000})
 assert.equal(await page.inputValue("#detail"),"I schedule appointments and answer phones.")
 await page.click('[data-do="quickNext"]',{timeout:2000})
 assert.equal(await page.inputValue('#query'),"Receptionist")
 assert.equal(await page.locator('#onlyTarget').count(),0)
 assert.deepEqual(errors,[])
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
