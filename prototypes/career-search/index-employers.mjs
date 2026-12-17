// Refresh the private search index using public board metadata only.
// Run node index-employers.mjs from this directory. Failed reads retain the
// last good observations, subject to the same 30-day expiry at lookup.
import fs from "node:fs"
import {buildDirectory} from "./directory.mjs"
import {boardSources,inventory,unpack} from "./catalog.mjs"
const destination=new URL("./data/employer-index.json",import.meta.url)
const last=JSON.parse(fs.readFileSync(destination)),queue=[...boardSources]
const saved=[],limited=new Set()
async function worker(){
 while(queue.length){
  const {provider,slug}=queue.shift()
  try{
   const rows=process.env.EMPLOYER_INDEX_INPUT?JSON.parse(fs.readFileSync(process.env.EMPLOYER_INDEX_INPUT+"/"+(provider==="greenhouse"?"boards":"smart")+"/"+slug+".json")):await inventory(provider,slug,limited)
   saved.push(unpack(provider,slug,rows))
  }catch{
   const row=last.find(x=>x.provider===provider&&x.slug===slug)
   if(row)saved.push({...row,openings:row.jobs.map(([id,title,location,date])=>({id,title,location,date}))})
   console.warn("Incomplete board",slug)
  }
  if(!process.env.EMPLOYER_INDEX_INPUT)await new Promise(resolve=>setTimeout(resolve,600))
 }
}
await Promise.all([worker(),worker()])
const index=buildDirectory(saved.sort((a,b)=>a.slug.localeCompare(b.slug)))
if(!index.length||index.length<last.length*.7)throw Error("Index incomplete, keep the previous file")
fs.writeFileSync(destination,JSON.stringify(index,null,1)+"\n")
console.log(index.length,"boards",index.reduce((n,b)=>n+b.jobs.length,0),"recent US posting references")
