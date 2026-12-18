// Run offline on a trusted, public feed, never in an applicant request.
// node refresh-employer-pages.mjs [public-listings.json] > pages.next.json
// Inspect the count and diff before replacing data/employer-pages.json.
// With no input the current directory is rechecked. Browser receipts expire
// in 24h. No cookies, profile data or credentials are needed by the browser.
import {chromium} from "@playwright/test"
import fs from "node:fs"
import {pageRecord,readPage} from "./employer-pages.mjs"
import {probeTarget} from "./availability.mjs"

const input=JSON.parse(fs.readFileSync(process.argv[2]||new URL("data/employer-pages.json",import.meta.url)))
const queue=[...new Map(input.filter(j=>probeTarget(j.url)&&
 /(?:\.adp\.com|\.paycomonline\.net|\.oraclecloud\.com|\.applytojob\.com|\.paylocity\.com|\.dayforcehcm\.com)$/.test(new URL(j.url).hostname))
 .map(j=>[j.url,j])).values()]
const total=queue.length,rows=[]
const browser=await chromium.launch({channel:"chrome"})
async function visit(){
 while(queue.length){
  const j=queue.shift()
  const page=await browser.newPage({serviceWorkers:"block"})
  try{
   await page.route("**/*",route=>{
    const req=route.request()
    if(req.isNavigationRequest()&&req.url()!==j.url&&req.url()!==probeTarget(j.url))return route.abort()
    return ["image","media","font"].includes(req.resourceType())?route.abort():route.continue()
   })
   const response=await page.goto(j.url,{waitUntil:"domcontentloaded",timeout:16000})
   if(!response?.ok())continue
   await page.waitForFunction(()=>document.body.innerText.length>520&&
     [...document.querySelectorAll('a[href],button,input[type=submit],[role=button]')].some(el=>
       el.getClientRects().length&&!el.disabled&&/^(?:apply|submit application|start application)\b/i.test((el.innerText||el.value||el.getAttribute("aria-label")||"").trim())),null,{timeout:11000})
   const rendered=await page.evaluate(()=>({url:location.href,text:document.body.innerText,
    buttons:[...document.querySelectorAll('a[href],button,input[type=submit],[role=button]')]
     .filter(el=>el.getClientRects().length&&getComputedStyle(el).visibility==="visible"&&!el.disabled&&el.getAttribute("aria-disabled")!=="true")
     .map(el=>(el.innerText||el.value||el.getAttribute("aria-label")||"").trim())}))
   const row=pageRecord(j,rendered,Date.now())
   if(row&&await readPage(row,true))rows.push(row)
  }catch{ /* An unavailable page cannot renew its receipt. */ }
  finally{await page.close()}
 }
}
try{await Promise.all([visit(),visit(),visit()])}finally{await browser.close()}
console.error("Rechecked",rows.length,"of",total)
if(!rows.length)process.exitCode=1
else console.log(JSON.stringify(rows.sort((a,b)=>a.url.localeCompare(b.url)),null,1))
