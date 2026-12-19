// Fetch only the specific public requisition. Never send user text, cookies or
// tokens to an employer, follow redirects, or resolve arbitrary listing URLs.
import {officeTarget,inspectOffice,checkAgencyApplication} from "./office-boards.mjs"
import {boardRate,mergeRate,startingRate} from "./posting.mjs"
import {readLD,programUrl} from "./programs.mjs"
import {clean,locate} from "./jobs.mjs"
const norm=s=>String(s||"").toLowerCase().replace(/[^a-z0-9]/g,"")
const state=(status,method,at=Date.now())=>({status,method,at})
const uncertain=()=>state("unknown","Employer confirmation needed")
const removed=()=>state("closed","Applications unavailable")
const open=()=>state("open","Employer application available")
const cache=new Map()
// Greenhouse can encode punctuation inside HTML a second time. Return plain text only.
const flatten=html=>clean(String(html||"")
 .replace(/&amp;(?=(?:amp|lt|gt|quot|nbsp|#39|#x27|#160|#xa0);)/gi,"&")
 .replace(/&lt;/gi,"<").replace(/&gt;/gi,">").replace(/<[^>]+>/g," ")
 .replace(/&(?:nbsp|#xa0|#160);/gi," ").replace(/&#(?:39|x27);/gi,"'")
 .replace(/&#(?:8211|8212);/g,"–").replace(/&quot;/gi,'"').replace(/&amp;/gi,"&"),8500)
// Dayforce displays these fields separately from the job description.
// Reject ambiguous rates, mixed locations and an unspecified pay period.
function dayforceRate(rec){
 const attrs=rec.jobPostingAttributes
 if(!Array.isArray(attrs)||rec.isoCurrencyRegion!=="USD"||rec.postingLocations.length!==1)return
 const rates=attrs.filter(a=>a.name==="HiringRate"),units=attrs.filter(a=>a.name==="PayType")
 if(rates.length!==1||rates[0].type!=="currency"||units.length!==1||units[0].value!=="Hourly")return
 const rate=rates[0].value
 if(Number.isFinite(rate)&&rate>=7&&rate<=500)return [rate,rate,"hour"]
}
// An explicit base range in the employer's benefits section can precede
// a separate sign-on bonus. Read the hourly range only, never the bonus.
export function paylocityBase(text){
 const found=[...text.matchAll(/\$\s*\d+(?:\.\d{2})?\s*[-–—]\s*\$\d+(?:\.\d{2})?\s*\/\s*(?:hr|hour)\b/gi)]
 if(found.length!==1)return
 const [{index,0:amount}]=found
 if(!/\bWhy Join [\w &.-]{2,45}\?\s*$/i.test(text.slice(0,index))||
    !/^\s+depending on experience\b/i.test(text.slice(index+amount.length)))return
 return startingRate("Pay "+amount)?.pay
}
function paylocityRate(controls){
 const fields=[...controls.matchAll(/<div class="job-listing-header">\s*Salary Description\s*<\/div>\s*<div>([^<>]{1,100})<\/div>/gi)]
 if(fields.length!==1)return
 const value=fields[0][1].trim().replace(/\s+hourly,?\s+DOE$/i," per hour")
 if(!/^\$\d+(?:\.\d\d)?(?:\s*(?:to|[-–—])\s*\$?\d+(?:\.\d\d)?)?\s*(?:per|\/)\s*(?:hour|hr)$/i.test(value))return
 return startingRate("Salary Description "+value)?.pay
}
const hostPatterns=[
 /^jobs\.dayforcehcm\.com$/,
 /^[a-z0-9-]+\.fa\.(?:(?:us2|ocs)\.)?oraclecloud\.com$/,
 /^jobs\.jobvite\.com$/,
 /^www\.careers-page\.com$/,
 /^workforcenow\.adp\.com$/,
 /^([a-z0-9-]+)\.wd\d+\.myworkdayjobs\.com$/,
 /^wd\d+\.myworkdaysite\.com$/,
 /^([a-z0-9-]+)\.icims\.com$/,
 /^(?:recruiting|recruiting2)\.ultipro\.com$/,
 /^[a-z0-9-]+\.applytojob\.com$/,
 /^recruiting\.paylocity\.com$/,
 /^www\.paycomonline\.net$/,
 /^jobs\.gusto\.com$/,
 /^jobs\.smartrecruiters\.com$/,
 /^jobs\.lever\.co$/,
 /^jobs\.ashbyhq\.com$/,
 /^(?:job-boards|boards)\.greenhouse\.io$/
]
export function probeTarget(input){
 try{
  const u=new URL(input)
  if(u.protocol!=="https:"||u.port||u.username||u.password)return null
  if(u.hostname==="jobs.yellowstonelocal.com"){
    const slug=u.pathname.match(/^\/o\/([a-z0-9-]{3,115}-\d{5,10})$/)?.[1]
    return slug&&!u.search&&!u.hash?u.origin+"/api/offers/"+slug:null
  }
  if(officeTarget(u))return u.href
  if(!hostPatterns.some(re=>re.test(u.hostname)))return null
  if(u.hostname==="jobs.ashbyhq.com"){
    const m=u.pathname.match(/^\/([a-zA-Z0-9_-]{1,78})\/[a-f0-9-]{36}(?:\/application)?\/?$/)
    return m?"https://api.ashbyhq.com/posting-api/job-board/"+m[1]+"?includeCompensation=true":null
  }
  if(u.hostname==="jobs.dayforcehcm.com"){
    if(!/^\/en-US\/[\w-]{1,75}\/[\w-]{1,75}\/jobs\/\d{3,10}$/.test(u.pathname))return null
    return u.origin+u.pathname
  }
  if(u.hostname.endsWith(".oraclecloud.com")){
    const match=u.pathname.match(/^\/hcmUI\/CandidateExperience\/en\/sites\/([\w-]{1,64})\/job\/([\w-]{2,32})\/?$/)
    if(!match)return null
    return u.origin+"/hcmRestApi/resources/latest/recruitingCEJobRequisitionDetails?finder=ById;Id="+match[2]+",siteNumber="+match[1]+"&onlyData=true"
  }
  if(u.hostname==="jobs.jobvite.com"||u.hostname==="www.careers-page.com"){
    if(!/^\/[a-zA-Z0-9_-]{1,72}\/job\/[a-zA-Z0-9_-]{6,32}\/?$/.test(u.pathname))return null
    return u.origin+u.pathname.replace(/\/$/,"")
  }
  if(u.hostname==="workforcenow.adp.com"){
   const cid=u.searchParams.get("cid"),cc=u.searchParams.get("ccId"),job=u.searchParams.get("jobId")
   if(u.pathname!=="/mascsr/default/mdf/recruitment/recruitment.html"||
    !/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(cid)||!/^\d{6,20}_\d{1,10}$/.test(cc)||!/^\d{4,12}$/.test(job))return null
   return u.origin+"/mascsr/default/careercenter/public/events/staffing/v1/job-requisitions/"+job+
     "?cid="+cid+"&ccId="+cc+"&lang=en_US&locale=en_US"
  }
  if(u.hostname==="www.paycomonline.net"){
   const id=u.searchParams.get("job"),client=u.searchParams.get("clientkey")
   if(u.pathname!=="/v4/ats/web.php/jobs/ViewJobDetails"||!/^\d{4,10}$/.test(id)||!/^[a-f0-9]{32}$/i.test(client))return null
   return u.origin+"/v4/ats/web.php/portal/"+client+"/jobs/"+id
  }
  if(u.hostname==="recruiting.paylocity.com"&&!/^\/Recruiting\/Jobs\/Details\/\d{4,10}(?:\/[\w-]+){0,2}\/?$/i.test(u.pathname))return null
  if(u.hostname.endsWith(".applytojob.com")&&!/^\/apply\/[\w-]{5,30}\/[\w-]+\/?$/.test(u.pathname))return null
  if(/greenhouse\.io$/.test(u.hostname)){
   const m=u.pathname.match(/^\/([a-zA-Z0-9_-]+)\/jobs\/(\d+)\/?$/)
   return m?"https://boards-api.greenhouse.io/v1/boards/"+m[1]+"/jobs/"+m[2]+"?questions=true&pay_transparency=true":null
  }
  if(!/^\/(?:[a-z0-9._~-]+\/){1,12}[a-z0-9._~-]+\/?$/i.test(u.pathname))return null
  if(/myworkday/.test(u.hostname)&&!u.pathname.includes("/job/"))return null
  if(u.hostname.endsWith(".icims.com")&&!/^\/jobs\/\d+\//.test(u.pathname))return null
  if(u.hostname.endsWith(".ultipro.com")&&!/^\/[\w-]+\/JobBoard\/[\w-]+\/OpportunityDetail$/i.test(u.pathname))return null
  const id=u.searchParams.get("opportunityId")
  u.hash="";u.search=""
  if(u.hostname.endsWith(".ultipro.com")){
   if(!/^[a-f0-9-]{36}$/i.test(id))return null
   u.searchParams.set("opportunityId",id)
  }
  return u.href
 }catch{return null}
}
// Workday's public requisition response carries application status separately
// from JobPosting markup. An unavailable JSON endpoint cannot establish closure.
async function workday(url,j,request){
 const u=new URL(url)
 const path=u.pathname.match(/^\/(?:[a-z]{2}-[A-Z]{2}\/)?([\w-]+)(\/job\/[\w./~-]+)$/)
 if(!u.hostname.endsWith(".myworkdayjobs.com")||!path)return
 const [,site,slug]=path
 try{
  const api=u.origin+"/wday/cxs/"+u.hostname.split(".")[0]+"/"+site+slug
  const res=await request(api,{redirect:"manual",signal:AbortSignal.timeout(2800)})
  if(!res.ok||Number(res.headers.get("content-length"))>1100000)return
  const body=await res.text()
  if(body.length>1100000)return
  const info=JSON.parse(body).jobPostingInfo
  if(!info||info.jobPostingSiteId!==site||!info.jobReqId||!slug.replace(/-\d+$/,"").endsWith("_"+info.jobReqId)&&!slug.endsWith("_"+info.jobReqId))return
  const canonical=probeTarget(info.externalUrl)
  if(!canonical||new URL(canonical).origin!==u.origin||!new URL(canonical).pathname.endsWith("/"+site+slug))return
  const city=norm(j.location?.split(",")[0])
  if(norm(info.title)!==norm(j.title)||!city||!norm(info.location).includes(city))return
  if(info.posted===false||Date.parse(info.endDate)<=Date.now())return removed()
  if(info.canApply!==true||info.posted!==true||info.jobDescription?.length<320||
     !Number.isFinite(Date.parse(info.startDate))||Date.parse(info.startDate)>Date.now()+86400000)return
  // A role can serve customers virtually and still require days at a branch.
  // Trust the verified requisition field, never keywords in a title or benefits.
  const mode=String(info.remoteType||"").trim()
  const workplace=/^hybrid$/i.test(mode)?"Hybrid":/^on[- ]?site$/i.test(mode)?"On site":/^remote$/i.test(mode)?"Remote":null
  const partTime=/^part[- ]?time$/i.test(String(info.timeType||"").trim())
  return {...state("open","Employer is accepting applications"),
    ...(workplace?{workplace}:{}),...(partTime?{partTime}:{}),
    ...(/^full[- ]?time$/i.test(info.timeType?.trim())?{fullTime:true}:{}),
    requirements:flatten([info.timeType,info.remoteType,info.jobDescription].join(" "))}
 }catch{return}
}
// These two hosts publish a server-rendered title, location and requisition-
// specific apply link. Never follow a link or count generic careers navigation.
function hostedApplication(u,j,html){
 const jobvite=u.hostname==="jobs.jobvite.com"
 const heading=jobvite
   ?html.match(/<h2\b[^>]*class=["']jv-header["'][^>]*>([\s\S]{1,490}?)<\/h2>/i)
   :html.match(/<h1\b[^>]*>([\s\S]{1,490}?)<\/h1>/i)
 const place=jobvite
   ?html.match(/<p\b[^>]*class=["']jv-job-detail-meta["'][^>]*>[\s\S]{0,500}?<\/span>([^<]{1,180})/i)
   :html.match(/<i\b[^>]*\bfa-map-marker-alt\b[^>]*><\/i>([^<]{1,180})/i)
 if(!heading||!place)return false
 const [city,region]=flatten(place[1]).split(",")
 const target=locate(j.location)
 if(!target.city||norm(city)!==norm(target.city)||![norm(target.state),norm(target.abbr)].includes(norm(region)))return false
 const title=norm(flatten(heading[1]))
 if(title!==norm(j.title)&&title!==norm(j.title+" - "+target.city))return false
 const path=u.pathname+"/apply"
 return Array.from(html.matchAll(/<a\b([^>]{1,750})>([\s\S]{1,440}?)<\/a>/gi)).some(([link,attrs,label])=>{
   const href=attrs.match(/\shref=["']([^"']+)["']/i)?.[1]
   return (href===path||href===u.origin+path)&&!/\b(?:disabled|hidden)\b/i.test(link)&&/^Apply\b/i.test(flatten(label))
 })
}
// A pay range must state both the unit and currency and a nonzero floor.
export function postedBand(min,max,unit,currency){
 if(currency!=="USD"||!Number.isFinite(min)||!Number.isFinite(max)||min>max)return
 if(unit==="HOUR"&&min>=7&&max<=500)return [min,max,"hour"]
 if(unit==="YEAR"&&min>=14000&&max<=950000)return [min,max,"year"]
}
function adpBand(j){
 if(j.requisitionLocations.length!==1)return
 const fields=j.customFieldGroup.stringFields.filter(x=>x.nameCode?.codeValue==="SalaryRange")
 if(fields.length!==1)return
 const range=String(fields[0].stringValue).trim().match(/^([\d,.]+)(?:\s+to\s+([\d,.]+))?\s+\(USD\)\s+(Hourly|Annually)$/i)
 const {minimumRate:lo,maximumRate:hi}=j.payGradeRange||{}
 if(!range||lo?.currencyCode!=="USD"||hi?.currencyCode!=="USD"||
  +range[1].replaceAll(",","")!==lo.amountValue||+(range[2]||range[1]).replaceAll(",","")!==hi.amountValue)return
 return postedBand(lo.amountValue,hi.amountValue,/hour/i.test(range[3])?"HOUR":"YEAR","USD")
}
export async function inspect(j,request=fetch){
 const url=probeTarget(j.url)
 if(!url)return uncertain()
 try{
  const target=new URL(url)
  if(target.hostname==="www.randstadusa.com"){
    const application=await checkAgencyApplication(target,j,locate(j.location),request,flatten,postedBand).catch(()=>null)
    if(application)return application
  }
  const exact=await workday(url,j,request)
  if(exact)return exact
  const res=await request(url,{redirect:"manual",signal:AbortSignal.timeout(3700)})
  if(res.status===410||res.status===404)return removed()
  if(!res.ok||Number(res.headers.get("content-length"))>1750000)return uncertain()
  const body=await res.text()
  if(body.length>2000000)return uncertain()
  const city=norm(j.location?.split(",")[0])
  if(!city||!j.title)return uncertain()
  if(target.hostname==="jobs.yellowstonelocal.com"){
    const o=JSON.parse(body).offer,place=locate(j.location)
    const age=Date.now()-Date.parse(o?.published_at)
    if(o?.status!=="published"||o.careers_url!==j.url||o.careers_apply_url!==j.url+"/c/new"||
      target.pathname!=="/api/offers/"+o.slug||o.company_name!==j.company||norm(o.title)!==norm(j.title)||
      norm(o.city)!==city||o.state_code!==place.abbr||o.country_code!=="US"||
      !(age>=-86400000&&age<30*86400000)||!o.description||!o.requirements)return uncertain()
    const requirements=flatten(o.description+" "+o.requirements)
    if(requirements.length<320||/no longer accepting applications|position has been filled/i.test(requirements))return uncertain()
    const band=postedBand(+o.salary?.min,+o.salary?.max,o.salary?.period?.toUpperCase(),o.salary?.currency)
    return {...state("posted","Published employer listing"),requirements,fullTime:o.employment_type_code==="fulltime_permanent",...(band?{band}:{})}
  }
  if(url.startsWith("https://api.ashbyhq.com/")){
    const canonical=new URL(j.url).pathname.replace(/(?:\/application)?\/?$/,"")
    const link="https://jobs.ashbyhq.com"+canonical
    const rec=JSON.parse(body).jobs?.find(row=>row.id===canonical.split("/").at(-1)&&row.jobUrl===link)
    if(!rec||!rec.isListed||rec.isRemote||norm(rec.title)!==norm(j.title)||
       rec.applyUrl!==link+"/application")return uncertain()
    const place=locate(j.location)
    const requirements=clean(rec.descriptionPlain,8500)
    const addr=rec.address?.postalAddress
    const local=norm(addr?.addressLocality)===city&&[place.abbr,place.state].includes(addr.addressRegion)
    const named=[place.abbr,place.state].some(st=>requirements.toLowerCase().includes((place.city+", "+st).toLowerCase()))
    if((!local&&!named)||requirements.length<320)return uncertain()
    return {...open(),requirements,commitment:rec.employmentType==="Contract"?"Contract":rec.employmentType==="PartTime"?"Part-time":""}
  }
  if(url.startsWith("https://jobs.dayforcehcm.com/")){
    const raw=body.match(/<script\b[^>]*type="application\/json"[^>]*>([\s\S]*?)<\/script>/i)
    const rec=raw&&JSON.parse(raw[1]).props?.pageProps?.jobData
    if(!rec||!url.endsWith("/"+rec.jobPostingId)||norm(j.title)!==norm(rec.jobTitle)||rec.isInternal!==false)return uncertain()
    if(Date.parse(rec.postingExpiryTimestampUTC)<=Date.now())return removed()
    if(rec.postingStatus!==1||!rec.jobApplicationTemplateId||rec.canApplyAgain!==true||
       !(Date.parse(rec.postingStartTimestampUTC)<=Date.now())||
       !rec.postingLocations?.some(l=>l.isoCountryCode==="US"&&norm(l.cityName)===city&&l.stateCode===locate(j.location).abbr))return uncertain()
    const requirements=flatten(rec.jobPostingContent?.jobDescription)
    const band=dayforceRate(rec)
    return requirements.length>=320?{...open(),requirements,...(band?{band}:{})}:uncertain()
  }
  if(new URL(url).hostname.endsWith(".oraclecloud.com")){
    const rec=JSON.parse(body).items?.[0]
    if(!rec||String(rec.Id)!==new URL(j.url).pathname.split("/").filter(Boolean).at(-1)||
       norm(rec.Title)!==norm(j.title)||rec.PrimaryLocationCountry!=="US"||
       norm(rec.PrimaryLocation?.split(",")[0])!==city||!(Date.parse(rec.ExternalPostedStartDate)<=Date.now()))return uncertain()
    if(Date.parse(rec.ExternalPostedEndDate)<=Date.now())return removed()
    const requirements=flatten([rec.ExternalDescriptionStr,rec.ExternalQualificationsStr].join(" "))
    const fullTime=/^full[- ]time$/i.test(rec.JobSchedule)
    const partTime=/^part[- ]time$/i.test(rec.JobSchedule)
    return requirements.length>=320?{...state("posted","Published employer listing"),requirements,
      ...(fullTime?{fullTime}:{}),...(partTime?{partTime}:{})}:uncertain()
  }
  if(url.startsWith("https://boards-api.greenhouse.io/")){
   const p=JSON.parse(body)
   if(Date.parse(p.application_deadline)<=Date.now())return removed()
   if(!p.questions?.length||probeTarget(p.absolute_url)!==url||norm(p.title)!==norm(j.title)||!norm(p.location?.name).includes(city))return uncertain()
   const band=boardRate(p)
   return {...open(),requirements:flatten(p.content),...(band?{band}:{})}
  }
  if(new URL(url).hostname==="workforcenow.adp.com"){
    const job=JSON.parse(body),f=job.customFieldGroup,site=locate(j.location)
    const id=f?.stringFields?.find(x=>x.nameCode?.codeValue==="ExternalJobID")?.stringValue
    const internal=f?.indicatorFields?.find(x=>x.nameCode?.codeValue==="InternalPostingFlag")?.indicatorValue
    const age=Date.now()-Date.parse(job.postDate)
    if(internal!==false||!id||!new URL(url).pathname.endsWith("/"+id)||norm(job.requisitionTitle)!==norm(j.title)||
       !job.requisitionLocations?.some(({address:a})=>norm(a?.cityName)===city&&a?.countrySubdivisionLevel1?.codeValue===site.abbr)||
       !Number.isFinite(age)||age< -86400000||age>30*86400000)return uncertain()
    const requirements=flatten(job.requisitionDescription)
    // The public requisition does not certify that the application form still works.
    if(requirements.length<320||/no longer accepting applications|position has been filled/i.test(requirements))return uncertain()
    const band=adpBand(job)
    const fullTime=/^(?:regular )?full[- ]time$/i.test(job.workLevelCode?.shortName)
    return {...state("posted","Published employer listing"),requirements,...(fullTime?{fullTime}:{}),...(band?{band}:{})}
  }
  const raw=readLD(target.hostname==="www.governmentjobs.com"?body.replace("ld&#x2B;json","ld+json"):body)
  const visible=flatten(body.replace(/<(?:script|style)\b[^>]*>[\s\S]*?<\/(?:script|style)>/gi," "))
  if(/posting (?:is |has )?(?:closed|expired)|job (?:is )?no longer (?:open|available|posted)|no longer accepting applications|position has been filled|hiring for this position has been put on hold|job not found|page you are looking for doesn.t exist/i.test(visible.slice(0,1400)))return removed()
  if(raw&&Date.parse(raw.validThrough)<=Date.now())return removed()
  const u=new URL(url)
  if(officeTarget(u))return inspectOffice(u,j,body,raw,locate(j.location),flatten,postedBand)||uncertain()
  if(u.hostname==="www.paycomonline.net"){
   const a=raw?.jobLocation?.address,site=locate(j.location)
   const company=s=>norm(String(s).replace(/\b(inc|llc|corp|ltd)\.?$/i,""))
   const age=Date.now()-Date.parse(raw?.datePosted)
   if(raw?.url!==url||!a||norm(a.addressLocality)!==city||a.addressRegion!==site.abbr||
    !["US","USA"].includes(a.addressCountry)||!j.company||company(raw.hiringOrganization?.name)!==company(j.company)||
    ![norm(j.title),norm(j.title+site.city+site.abbr)].includes(norm(raw.title))||
    !Number.isFinite(age)||age< -86400000||age>30*86400000)return uncertain()
   const requirements=flatten([raw.description,raw.responsibilities,raw.qualifications].join(" "))
   const v=raw.baseSalary?.value
   const band=postedBand(v?.minValue,v?.maxValue,v?.unitText,raw.baseSalary?.currency)
   const commitment=/Position Type:\s*PT\d?\b|part[-_ ]?time/i.test([raw.employmentType,raw.description].join(" "))?"Part-time":""
   return requirements.length>=320?{...state("posted","Published employer listing"),requirements,...(commitment?{commitment}:{}),...(band?{band}:{})}:uncertain()
  }
  if(u.hostname==="jobs.jobvite.com"||u.hostname==="www.careers-page.com"){
   const page=body.replace(/<(?:script|style)\b[^>]*>[\s\S]*?<\/(?:script|style)>|<!--[\s\S]*?-->/gi," ")
   if(visible.length<550||!hostedApplication(u,j,page))return uncertain()
   return {...open(),requirements:visible}
  }
  // Workday renders the application control client-side. An exact recent
  // published posting is a lead. Do not promote it to an open application.
  if(raw&&/myworkday/.test(new URL(url).hostname)){
   const id=raw.identifier?.value
   const age=Date.now()-Date.parse(raw.datePosted)
   const addr=[raw.jobLocation].flat().map(x=>x?.address?.addressLocality).join(" ")
   const slug=new URL(url).pathname.split("/job/")[1]||""
   if(typeof id==="string"&&/^[a-z0-9_-]{4,48}$/i.test(id)&&
      (slug.endsWith("_"+id)||slug.replace(/-\d+$/,"").endsWith("_"+id))&&
      [norm(j.title),norm(j.title+" at "+j.location.split(",")[0])].includes(norm(raw.title))&&
      age>=-86400000&&age<=30*86400000&&norm(addr+" "+slug.split("/")[0]).includes(city)&&raw.description?.length>=550)
     return {...state("posted","Published employer listing"),requirements:flatten(raw.description)}
  }
  const controls=body.replace(/<(?:script|style)\b[^>]*>[\s\S]*?<\/(?:script|style)>/gi," ").replace(/<(?:a|button|input)\b[^>]*(?:\bdisabled\b|aria-disabled=["']true["'])[^>]*>/gi," ")
  const apply=/<(?:a|button|input)\b[^>]{0,900}(?:>\s*(?:<[^>]+>\s*){0,3}(?:apply\b|submit application|start application)|value=["'](?:apply|submit application))/i.test(controls)
  if(!apply||visible.length<550||!norm(visible).includes(city)||!norm(visible).includes(norm(j.title)))return uncertain()
  if(raw?.title&&norm(raw.title)!==norm(j.title))return uncertain()
  const requirements=raw?.description?flatten(raw.description):visible
  const paylocity=u.hostname==="recruiting.paylocity.com"
  const band=paylocity&&(paylocityRate(controls)||(!/Salary Description/i.test(controls)&&paylocityBase(requirements)))
  const contracted=u.hostname.endsWith(".applytojob.com")&&/fa-clock-o['"]><\/i>\s*Contracted\s*<\/div>/i.test(controls)
  const commitment=contracted?"Contract":paylocity&&/^part[- ]time\b/i.test(j.title)?"Part-time":undefined
  const fullTime=!commitment&&(u.hostname.endsWith(".applytojob.com")&&raw?.employmentType==="FULL_TIME"||
    paylocity&&/<div class="job-listing-header">\s*Job Type\s*<\/div>\s*<div>\s*Full[- ]time\s*<\/div>/i.test(controls))
  return {...open(),requirements,...(fullTime?{fullTime}:{}),...(band?{band}:{}),...(commitment?{commitment}:{})}
 }catch{return uncertain()}
}
export async function checkEmployer(j,fresh=false){
 if(j.availability?.status==="open"&&(j.board||programUrl(j.url)||["Greenhouse","Greenhouse Direct","Ashby","Lever"].includes(j.source)))return j.availability
 const k=JSON.stringify([j.url,j.location,j.title])
 const prev=cache.get(k)
 if(!fresh&&prev?.until>Date.now())return prev.result
 const result=inspect(j)
 if(cache.size>=130)cache.delete(cache.keys().next().value)
 cache.set(k,{until:Date.now()+120000,result})
 return result
}
export async function attachChecks(rows,fresh=false,emit,check=checkEmployer,limit=10){
 const hosts=new Map()
 const possible=rows.filter(j=>(!j.availability||j.availability.status==="posted"&&j.url?.includes(".myworkdayjobs.com/"))&&probeTarget(j.url))
 const active=possible.filter(j=>{
   const h=new URL(j.url).hostname
   const count=hosts.get(h)||0
   if(count>=3)return false
   hosts.set(h,count+1);return true
 }).slice(0,limit)
 await Promise.all(active.map(async j=>{
  const {requirements,band,...availability}=await check(j,fresh)
  if(availability.unverifiedRate)Object.assign(j,{pay:[],listed:false,payEvidence:""})
  else if(band)Object.assign(j,mergeRate(j,band))
  if(availability.status!=="unknown"||!j.availability)j.availability=availability
  if(requirements)j.employerText=requirements
  if(j.availability?.status==="open")emit?.(j)
 }))
 for(const j of rows)if(!j.availability)j.availability=uncertain()
}
