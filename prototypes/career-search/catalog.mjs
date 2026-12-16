import sources from "./data/board-sources.json" with {type:"json"}

export const boardSources=Object.entries(sources).flatMap(([provider,slugs])=>slugs.map(slug=>({provider,slug})))
export async function inventory(provider,slug,limited){
 const api=provider==="greenhouse"?"https://boards-api.greenhouse.io/v1/boards/"+slug+"/jobs":
   "https://api.smartrecruiters.com/v1/companies/"+slug+"/postings?country=us&limit=100"
 if(limited.has(provider))throw Error("Retry later")
 const r=await fetch(api,{redirect:"error",signal:AbortSignal.timeout(10000)})
 if(r.status===403||r.status===429)limited.add(provider)
 if(!r.ok)throw Error("Board unavailable")
 if(Number(r.headers.get("content-length"))>6000000)throw Error("Large board")
 const data=await r.json()
 return provider==="greenhouse"?data.jobs:data.content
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
