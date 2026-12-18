const {chromium}=require("@playwright/test"),assert=require("node:assert/strict")
const fs=require('node:fs'),path=require('node:path')
const asset=n=>fs.readFileSync(path.join(__dirname,'../../../apps/web/public/career-studio',n),'utf8')
;(async()=>{
 const browser=await chromium.launch({channel:'chrome'})
 try{
 const p=await browser.newPage({viewport:{width:375,height:812}})
 const errors=[]
 p.on('pageerror',e=>errors.push(e.message))
 const link='https://careers.example.org/office'
 let input
 await p.route('https://example.org/**',async r=>{
   if(r.request().resourceType()==='document')return r.fulfill({contentType:'text/html',body:'<style>'+asset('studio.css')+'</style>'+asset('apply-paste.html')})
   if(r.request().url().endsWith('/extract')){
     input=r.request().postDataJSON().input
     return input==='https://blocked.example.org/'?r.fulfill({status:400,json:{error:'Paste the description instead.'}}):r.fulfill({json:{company:input===link?'Park & Main':'',title:'Office Coordinator',description:'Confirm appointments and check in patients. Keep the records in order.',url:input===link?link:''}})
   }
   return r.fulfill({json:{drafts:[]}})
 })
 await p.goto('https://example.org/apply?utm_content=paste_job')
 assert.equal(await p.locator('#stage textarea,#stage input').count(),1)
 await p.fill('#postInput',link)
 await p.addScriptTag({content:asset('studio.js')})
 await p.evaluate(()=>{window.events=[];window.jobStudio={track:(...args)=>events.push(args)};window.startJobStudio(new AbortController().signal)})
 await p.waitForFunction(()=>events.some(([e])=>e==="step"),null,{timeout:3500})
 assert.equal(await p.inputValue('#postInput'),link)
 const click=k=>p.locator('[data-do="'+k+'"]').first().click({timeout:3500})
 await click('pasteOpen')
 await p.waitForSelector('#detail',{timeout:3500})
 assert.equal(input,link)
 assert.equal(await p.inputValue('#postCompany'),'Park & Main')
 assert.equal(await p.inputValue('#postUrl'),link)
 assert.equal(await p.locator('[data-do="pasteDraft"]').count(),1)
 assert.equal(await p.locator('.pathnav').innerText().catch(()=>"" ).then(s=>s.includes('Openings')),false)
 await p.fill('#detail','I checked in patients and scheduled appointments.')
 await click('quickHome')
 await p.fill('#postInput','https://blocked.example.org/')
 await click('pasteOpen')
 await p.waitForFunction(()=>document.querySelector('#error')?.innerText.includes('instead'),null,{timeout:3000})
 assert.equal(await p.inputValue('#postInput'),'https://blocked.example.org/')
 await p.fill('#postInput','I have a role without an employer name.')
 await click('pasteOpen')
 await p.waitForSelector('#postCompany',{timeout:3000})
 assert.equal(await p.inputValue('#postCompany'),'')
 assert.equal(await p.inputValue('#postUrl'),'')
 assert.equal(await p.inputValue('#detail'),'I checked in patients and scheduled appointments.')
 assert.ok(!JSON.stringify(await p.evaluate(()=>events)).includes(link))
 assert.deepEqual(errors,[])
 console.log('Landing, early paste, import, blocked link, retry and privacy passed.')
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
