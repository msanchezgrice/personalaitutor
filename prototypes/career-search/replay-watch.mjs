import {baseline,refreshDue} from "./watch.mjs"

// Offline evaluation. The caller supplies an initial observation and seven daily
// snapshots. Missing data must be explicit. No networking or delivery here.
export async function replayWeek(spec,scans){
 const utc=t=>Math.floor(t/86400000)
 if(!Array.isArray(scans)||scans.length!==8||!Array.isArray(scans[0]?.result?.jobs))
   throw Error("Supply a baseline and seven daily observations.")
 for(const [i,scan] of scans.entries()){
   if(!Number.isSafeInteger(scan?.now)||utc(scan.now)!==utc(scans[0].now)+i||
      (scan.result!==null&&!Array.isArray(scan.result?.jobs)))
     throw Error("Use consecutive dates and explicitly mark any failed checks.")
 }
 let state=baseline(spec,scans[0].result.jobs,scans[0].now)
 const initial=state.seen,days=[]
 for(const {now,result} of scans.slice(1)){
   const previous=new Set(state.seen)
   const receipt=await refreshDue([{state}],async()=>{
     if(!result)throw Error("Unavailable")
     return result
   },async(_,next)=>{state=next},()=>now)
   if(result&&receipt.failed)throw Error("The supplied snapshot could not be evaluated.")
   days.push({...state.days.at(-1),unread:[...state.unread],
     found:result?state.seen.filter(id=>!previous.has(id)):null})
 }
 return {initial,days}
}
