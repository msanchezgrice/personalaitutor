// Run against the Next preview with PREVIEW_URL. Hold the studio bundle
// until after the first click, both before and after React has started.
const {chromium} = require("@playwright/test")
const assert = require("node:assert/strict")

async function testLanding(origin, token) {
  const host = new URL(origin).origin
  const browser = await chromium.launch({channel:"chrome"})
  try {
    for(const delay of [0,1250]){
      const page=await browser.newPage({viewport:{width:390,height:844}})
      let release,seen=false
      const held=new Promise(resolve=>{ release=resolve })
      try{
        await page.route(host+"/**",async route=>{
          const request=route.request()
          if(new URL(request.url()).pathname.endsWith("/career-studio/studio.js")){
            seen=true
            await held
          }
          if(!token)return route.continue()
          const headers=await request.allHeaders()
          await route.continue({headers:{...headers,"x-vercel-protection-bypass":token}})
        })
        await page.goto(host+"/?pb_traffic_type=qa",{waitUntil:"commit"})
        const start=page.locator('[data-do="intro"]').first()
        await start.waitFor()
        if(delay)await page.waitForTimeout(delay)
        await start.click()
        release()
        await page.locator("#role").waitFor({timeout:12000})
        assert.equal(seen,true)
        await page.fill("#role","Teacher")
        await page.waitForTimeout(1100)
        assert.equal(await page.inputValue("#role"),"Teacher")
        console.log("First click passed after",delay,"ms")
      }finally{
        release()
        await page.close()
      }
    }
    assert.equal(browser.contexts().flatMap(c=>c.pages()).length,0)
  }finally{await browser.close()}
}
module.exports=testLanding
if(require.main===module)testLanding(process.env.PREVIEW_URL,process.env.VERCEL_AUTOMATION_BYPASS_SECRET)
