// Run offline on a trusted, public feed, never in an applicant request.
// node refresh-employer-pages.mjs [public-listings.json] > pages.next.json
// Inspect the count and diff before replacing data/employer-pages.json.
// With no input the current directory is rechecked. Browser receipts expire
// in 24h. No cookies, profile data or credentials are needed by the browser.
import {chromium} from "@playwright/test"
import fs from "node:fs"
import {pageRecord,readPage} from "./employer-pages.mjs"
import {officeTarget} from "./office-boards.mjs"
import {probeTarget} from "./availability.mjs"

const input=JSON.parse(fs.readFileSync(process.argv[2]||new URL("data/employer-pages.json",import.meta.url)))
const queue=[...new Map(input.filter(j=>probeTarget(j.url)&&
 (officeTarget(new URL(j.url))||/(?:\.myworkdayjobs\.com|^jobs\.ashbyhq\.com|\.adp\.com|\.paycomonline\.net|\.oraclecloud\.com|\.applytojob\.com|\.paylocity\.com|\.dayforcehcm\.com)$/.test(new URL(j.url).hostname)))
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
   // Playwright locators also see the public application button in shadow roots.
   await page.getByRole("button",{name:/^(apply|submit application|start application)\b/i})
    .or(page.getByRole("link",{name:/^apply\b/i})).first().waitFor({state:"visible",timeout:11000})
   const buttons=await page.locator('a[href],button,input[type=submit],[role=button]').evaluateAll(els=>els
    .filter(el=>el.getClientRects().length&&getComputedStyle(el).visibility==="visible"&&!el.disabled&&el.getAttribute("aria-disabled")!=="true")
    .map(el=>(el.innerText||el.value||el.getAttribute("aria-label")||"").trim()))
   let text=await page.locator("body").innerText()
   if(new URL(j.url).hostname==="www.roberthalf.com"){
    const city=await page.getByText(j.location,{exact:true}).first().innerText({timeout:2500})
    text=city+"\n"+text
   }
   const rendered={url:page.url(),text,buttons}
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
