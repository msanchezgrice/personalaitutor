// Run offline with node index-programs.mjs > /tmp/locations.json, review and
// replace data/locations.json. Only the locator goes into source control.
import {programUrl,fetchProgram} from "./programs.mjs"
import {setTimeout as sleep} from "node:timers/promises"
const index=async url=>{
 const r=await fetch(url,{redirect:'error',signal:AbortSignal.timeout(18000)})
 if(!r.ok)throw Error("Sitemap unavailable")
 return Array.from((await r.text()).matchAll(/<loc>([^<]+)<\/loc>/g),x=>x[1])
}
const feed=(await index("https://careers.safelite.com/sitemap.xml")).find(u=>/^https:\/\/careers\.safelite\.com\/sitemap-[a-f0-9]+-en\.xml$/.test(u))
const rows=[]
async function run(feed){
 const urls=[...new Set((await index(feed)).filter(programUrl))]
 let failed=0
 for(const u of urls){
  try{
   const job=await fetchProgram(u)
   if(job){const row=[job.location,job.date,u];rows.push(row);if(process.argv.includes("--progress"))console.error(JSON.stringify(row))}
  }catch(e){
   if(/429|403/.test(e.message)||++failed>10)throw e
  }
  await sleep(560)
 }
}
if(!feed)throw Error("Missing locator sitemap")
await run(feed)
console.log(JSON.stringify(rows.sort()))
