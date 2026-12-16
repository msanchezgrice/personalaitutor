// Public BLS / state projection tables via O*NET OnLine. No applicant information is sent.
function csvRow(line){
  const tokens=line.match(/(?:^|,)(?:"(?:[^"]|"")*"|[^,]*)/g)||[]
  return tokens.map(s=>s.replace(/^,/,"").replace(/^"|"$/g,"").replaceAll('""','"'))
}
export function wageArea(csv,place){
  const [header,...lines]=csv.replace(/^\ufeff/,"").split(/\r?\n/);
  if (!/^Location,Annual Low \(10%\),Annual QL \(25%\),Annual Median \(50%\),Annual QU \(75%\)/.test(header))return null;
  const table=lines.map(csvRow).filter(c=>c.length===11)
  const city=place.abbr==="NY"&&/^(brooklyn|queens|staten island|bronx|manhattan|the bronx)$/i.test(place.city)?"New York":place.city
  const metro=city&&table.slice(2).find(([area])=>area.split(",")[0].toLowerCase().split("-").includes(city.toLowerCase()))
  for(const row of [metro,table.find(r=>r[0]===place.state),table.find(r=>r[0]==="United States")]){
    if(!row)continue;
    const read=start=>{
      const ns=row.slice(start,start+3).map(n=>Number(n.replace(/[,$]/g,"")))
      return ns.every(n=>Number.isFinite(n)&&n>0)&&ns[0]<=ns[1]&&ns[1]<=ns[2]?ns:[]
    }
    const year=read(2),hour=read(7)
    if(year.length||hour.length)return {place:row[0],year,hour}
  }
  return null
}
export function outlooks(html){
  const out=[]
  for(const part of html.split(/<dt [^>]*>Projected growth/i).slice(1)){
    const period=part.match(/\b(20\d\d-20\d\d)\b/)?.[1]
    const [amount,open]=Array.from(part.matchAll(/<dd[^>]*>([\s\S]*?)<\/dd>/gi),m=>m[1].replace(/<[^>]+>/g,"").trim())
    const change=amount?.match(/^(-?\d+(?:\.\d+)?)%/)
    if(period&&change&&/^[\d,]+$/.test(open))out.push({period,growth:Number(change[1]),openings:Number(open.replaceAll(",",""))})
  }
  return out
}

const cache=new Map()
async function read(url){
  if(cache.get(url)?.expires>Date.now())return cache.get(url).pending
  const entry={expires:Date.now()+86400000}
  entry.pending=fetch(url,{signal:AbortSignal.timeout(3900),redirect:"error"}).then(async res=>{
    if(!res.ok)throw Error("Unavailable")
    const value=await res.text()
    if(value.length>900000)throw Error("Oversize")
    return value
  }).catch(()=>{entry.expires=Date.now()+60000;return ""})
  if(cache.size>128)cache.delete(cache.keys().next().value)
  cache.set(url,entry)
  return entry.pending
}
export async function marketFor(code,place,db){
  if(typeof code!=="string"||!/^\d{2}-\d{4}\.\d{2}$/.test(code)||!db.occupations[code])return null
  // O*NET's state tables also contain a national row. A national search
  // displays only that row and the explicitly labeled national projection.
  const region=place.abbr||"DC",root="https://www.onetonline.org/link/"
  const src=root+"localwages/"+code+"?st="+region,ts=root+"localtrends/"+code+"?st="+region
  const [csv,trends]=await Promise.all([
    read(root+"localwagestable/"+code+"/LocalWages_"+code+"_"+region+".csv?fmt=csv&st="+region),
    read(ts)
  ])
  const bands=wageArea(csv,place)
  const national=outlooks(trends).find(x=>x.period==="2025-2035")
  if(!bands&&!national)return null
  return {code,title:db.occupations[code].titles[0],src,ts,bands,national}
}


export function benchmarkFor(market,{years,currentPay}){
  if(!market?.bands||Number(currentPay)>0)return null
  const tenure=/^\d{1,2}(?:\.\d)?$/.test(String(years))?Number(years):null
  return {...market.bands,at:tenure===null?1:tenure<2?0:tenure>=8?2:1}
}
