import sources from "./data/board-sources.json" with {type:"json"}

export const boardSources=Object.entries(sources).flatMap(([provider,slugs])=>slugs.map(slug=>({provider,slug})))
// SmartRecruiters returns one page by default. Keep the fetch bounded even
// when a board repeats a page, or is too large for a single worker invocation.
export async function inventory(provider,slug,limited,request=fetch,now=Date.now()){
 const green=provider==="greenhouse"
 const api=green?"https://boards-api.greenhouse.io/v1/boards/"+slug+"/jobs":
   "https://api.smartrecruiters.com/v1/companies/"+slug+"/postings?country=us&limit=100"
 const unique=new Map(),deadline=AbortSignal.timeout(18000)
 for(let offset=0;offset<1200;offset+=100){
  if(limited.has(provider))throw Error("Retry later")
  const r=await request(api+(offset?"&offset="+offset:""),{redirect:"error",signal:deadline})
  if(r.status===403||r.status===429)limited.add(provider)
  if(!r.ok)throw Error("Board unavailable")
  if(Number(r.headers.get("content-length"))>6000000)throw Error("Large board")
  const data=await r.json()
  if(green)return data.jobs
  const rows=data.content
  if(!Array.isArray(rows)||(!rows.length&&data.totalFound>offset))throw Error("Incomplete board")
  const size=unique.size
  for(const post of rows)unique.set(String(post.id),post)
  if(rows.length<100||offset+100>=data.totalFound||size===unique.size||
     rows.every(j=>Date.parse(j.releasedDate)<now-30*86400000))break
  if(request===fetch)await new Promise(resolve=>setTimeout(resolve,340))
 }
 return [...unique.values()]
}
export function unpack(provider,slug,rows){
   const name=rows[0]?.company_name||rows[0]?.company?.name||rows[0]?.company
   if(!name||typeof name!=="string")throw Error("No board name")
   const openings=rows.flatMap(j=>{
    if(provider==="greenhouse"){
     if(!j.absolute_url?.toLowerCase().includes("greenhouse.io/"+slug.toLowerCase()+"/jobs/"))return []
     return [{id:j.id,title:j.title,location:j.location?.name,date:j.first_published}]
    }
    if(j.location?.country!=="us"||j.location?.remote||!j.location?.region)return []
    return [{id:j.id,title:j.name,location:j.location.city+", "+j.location.region,date:j.releasedDate}]
   })
   return {provider,slug,name,openings}
}
