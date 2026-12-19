// Agency listings often use generic payroll titles. Only include them when
// the employer actually describes the requested work in the requisition.
const rules=[
 [/^(?:patient scheduler|patient services representative|scheduling coordinator|medical receptionist)$/i,/^patient services coordinator$/i,
  s=>/schedule|scheduling/i.test(s)&&/patient visits|appointments/i.test(s)],
 [/^(?:IT support specialist|help desk technician|desktop support technician)$/i,/^IT coordinator$/i,
  s=>/windows/i.test(s)&&/help desk|technical support/i.test(s)],
 [/^(?:office assistant|administrative assistant|front desk coordinator|member services representative|order entry clerk|customer support specialist)$/i,/^customer service representative(?: [12])?$/i,
  s=>/customer service and administrative support/i.test(s)&&/data entry/i.test(s)&&/payments/i.test(s)],
 [/^(?:warehouse associate|inventory clerk|shipping and receiving clerk)$/i,/^(?:warehouse )?material handler(?: (?:1st|2nd) shift)?$/i,
  s=>/warehouse|shipping|receiving/i.test(s)&&/order|stock|handl|inventory/i.test(s)],
 [/^(?:shipping and receiving clerk|inventory clerk)$/i,/^shipping and receiving coordinator$/i,
  s=>/shipping|receiving/i.test(s)&&/warehouse|inventory/i.test(s)],
 [/^(?:medical (?:office )?receptionist|patient services representative)$/i,/^(?:front desk|patient care coordinator)$/i,
  s=>/\bpatients?\b/i.test(s)&&/schedul|check[- ]?in|appointments?/i.test(s)&&/medical records?|\bEMR\b|front office/i.test(s)],
 [/^(?:order entry clerk|customer service representative|customer support specialist|office assistant|scheduling coordinator|member services representative)$/i,/^customer success representative$/i,
  s=>/customer service/i.test(s)&&/orders/i.test(s)&&/phone and email/i.test(s)&&!/quota|commission/i.test(s)],
 [/^(?:inventory clerk|warehouse associate|shipping and receiving clerk)$/i,/^warehouse inventory specialist$/i,
  s=>/inventory accuracy|inventory control/i.test(s)&&/scanning devices/i.test(s)],
 [/^(?:scheduling coordinator|customer support specialist)$/i,/^customer service representative$/i,
  s=>/appointment scheduling/i.test(s)&&/customer calls|phone calls|inbound/i.test(s)],
 [/^(?:office assistant|office coordinator|administrative assistant|administrative coordinator)$/i,/^office (?:personnel administrator|administrative coordinator)(?: \(full time\))?$/i,
  s=>/administrative/i.test(s)&&/filing|clerical|answer.{0,20}telephone|correspondence|records/i.test(s)],
 [/^(?:accounts receivable clerk|billing clerk|billing specialist)$/i,/^accounts receivable specialist$/i,
  s=>/customer (?:payments|refunds|service)/i.test(s)&&/billing|credit memos/i.test(s)],
 [/^(?:shipping and receiving clerk|warehouse associate|warehouse worker|inventory clerk)$/i,/^material handler$/i,
  s=>/warehouse/i.test(s)&&/picking|receiving|inventory|orders/i.test(s)],
 [/^IT Support Specialist$/i,/^IT,? Support Technician$/i,s=>/desktop support|end.user support|service desk/i.test(s)],
 [/^medical (?:office )?receptionist$/i,/^front (desk|office) clerk\b/i,s=>/patient/i.test(s)&&/clinical|clinic|medical record/i.test(s)],
 [/^accounts payable\b/i,/^(?:accountant(?: i{1,2})?|accounting (?:assistant|clerk|specialist|associate))$/i,
  s=>/\baccounts payable\b/i.test(s.slice(0,620))&&/\b(?:invoices?|vendor payments?|purchase orders?)\b/i.test(s)],
 [/^medical (?:office )?receptionist$/i,/\b(?:mri|imaging|dental|surgery|orthopedic|clinic|pediatric|medical)\b.{0,40}\breceptionist\b/i,
  s=>/\bpatients?\b/i.test(s)&&/schedul|check[- ]?in|appointments?|front desk/i.test(s)],
 [/^(?:medical (?:office )?)?receptionist$/i,/^(?:medical )?front desk (?:coordinator|associate|receptionist)$/i,
  s=>/\bpatients?\b/i.test(s)&&/schedul|check[- ]?in|appointments?/i.test(s)],
 [/^administrative (?:assistant|coordinator)$/i,/^office (?:personnel )?administrator(?: \(full time\))?$/i,
  s=>/\badministrative\b/i.test(s)&&/clerical|correspondence|records|filing|files|schedule/i.test(s)]
]
export const officeCandidate=(term,title)=>rules.some(([query,role])=>query.test(term)&&role.test(title))
export const officeMatch=(term,j)=>j.availability?.status==="open"&&rules.some(([query,role,test])=>
 query.test(term)&&role.test(j.title)&&test(j.employerText||""))

const routes=new Map([
 ["www.governmentjobs.com",/^\/careers\/georgiadph\/jobs\/\d{7}-0\/[a-z0-9-]{3,115}$/],
 ["careers.dhl.com",/^\/global\/en\/job\/DPDHGLOBAL\d{6,10}ENGLOBALEXTERNALTALENTREEF\/[\w-]{3,110}$/],
 ["careers.hireology.com",/^\/[a-z0-9-]{2,95}\/\d{5,10}\/description$/],
 ["www.randstadusa.com",/^\/jobs\/\d{1,6}\/ab_\d{5,10}\/[\w-]{2,180}\/$/],
 ["www.roberthalf.com",/^\/us\/en\/job\/[\w-]+\/[\w-]+\/\d{5}-\d{10}-usen$/],
 ["www.focuspeople.com",/^\/jobs\/[\w-]+-\d{4,9}\/$/],
 ["jobs.compassgroupcareers.com",/^\/United_States\/job\/[\w%.-]{2,180}\/\d{7,12}\/$/],
 ["careers.dufry.com",/^\/Hudson\/job\/[\w%.-]{2,180}\/\d{7,12}\/$/]
])
export const officeTarget=u=>!u.search&&!u.hash&&!/%(?:2e|2f|5c|25)/i.test(u.pathname)&&routes.get(u.hostname)?.test(u.pathname)
const norm=t=>String(t||"").toLowerCase().replace(/[^a-z0-9]/g,"")
function primary(body){
 for(const m of body.matchAll(/<script[^>]*ld\+json[^>]*>([\s\S]*?)<\/script>/ig)){
  try{
   const row=JSON.parse(m[1]).mainEntity
   if(row?.["@type"]==="JobPosting")return row
  }catch{}
 }
}
function sap(u,body,flatten){
 const field=k=>body.match(new RegExp('itemprop="'+k+'" content="([^"]+)"','i'))?.[1]
 const id=u.pathname.split("/").at(-2)
 const active=body.match(/<a\b[^>]*href="\/talentcommunity\/apply\/(\d+)\/(?:\?[^"]*)?"[^>]*>\s*apply now/i)
 if(active?.[1]!==id||/\bdisabled\b/i.test(active[0]))return
 const desc=body.split(/itemprop="description"[^>]*>/i)[1]?.split(/<div[^>]*class="[^"]*apply|<\/section>|<script/i)[0]
 return {title:flatten(body.match(/itemprop="title"[^>]*>([^<]+)/i)?.[1]),datePosted:field("datePosted"),
  hiringOrganization:{name:field("hiringOrganization")?.replace(/ Careers$/,"")},description:desc,
  jobLocation:{address:{addressLocality:field("addressLocality"),addressRegion:field("addressRegion"),addressCountry:field("addressCountry")}}}
}
// County is the advertised area. Only map a worksite where the department
// explicitly identifies a facility with a known street address.
function publicHealth(u,j,body,raw,flatten,postedBand){
 const id=u.pathname.split("/")[4]
 const org="Georgia Department of Public Health"
 if(!body.includes('data-analytics-job-id="'+id+'"')||!body.includes('data-analytics-job-type="Full Time Salaried"')||
    !/<button id="apply-button" class="[\w -]+">\s*Apply\s*<\/button>/i.test(body)||
    raw?.hiringOrganization?.name!==org+" (GA)"||j.company!==org||raw.title!==j.title||
    raw.jobLocation?.address?.addressLocality!=="DeKalb County, GA"||raw.directApply!==true||
    !(Date.parse(raw.validThrough)>Date.now())||!(Date.parse(raw.datePosted)<=Date.now()))return
 const requirements=flatten(raw.description)
 if(!/LOCATION:\s*East Health Center\b/i.test(requirements)||j.location!=="Lithonia, Georgia"||
    !/DeKalb Public Health/i.test(requirements)||requirements.length<500)return
 const val=raw.baseSalary?.value
 const band=postedBand(val?.minValue,val?.maxValue,val?.unitText,raw.baseSalary?.currency)
 const pay=requirements.match(/SALARY INFORMATION:\s*\$([\d,.]+) Annually/i)
 if(!band||band[2]!=="year"||!pay||+pay[1].replaceAll(",","")!==band[0])return
 return {status:"open",method:"Employer application available",at:Date.now(),requirements,fullTime:true,band}
}
export function inspectOffice(u,j,body,raw,place,flatten,postedBand){
 if(u.hostname==="www.governmentjobs.com")return publicHealth(u,j,body,raw,flatten,postedBand)
 const canonical=body.match(/<link\b[^>]*rel="canonical"[^>]*href="([^"]+)"/i)?.[1]
 if(canonical!==u.href)return
 const host=u.hostname,agency=host==="www.roberthalf.com",retail=host==="careers.dufry.com"
 const freight=host==="careers.dhl.com"
 if(freight){
  const id=raw?.identifier?.value
  if(!/^\d{6,10}$/.test(id)||!u.pathname.includes("DPDHGLOBAL"+id+"ENGLOBAL")||
     raw?.hiringOrganization?.name!=="DPDHL"||!["DHL Group","DHL Supply Chain"].includes(j.company)||
     !body.includes('"applyUrl":"https://cf-apply.jobappnetwork.com/apply/c_dhl/l_en/')||
     !body.match(/"applyUrl":"https:\/\/cf-apply\.jobappnetwork\.com\/apply\/c_dhl\/l_en\/[\w-]+-(\d+)\.html"/g)?.some(s=>s.endsWith("-"+id+'.html"')))return
 }
 const compiled=retail||host==="jobs.compassgroupcareers.com"
 const row=agency?primary(body):compiled?sap(u,body,flatten):raw
 const a=row?.jobLocation?.address,age=Date.now()-Date.parse(row?.datePosted)
 if(!a||!place.city||norm(row.title)!==norm(j.title)||!j.company||(!freight&&norm(row.hiringOrganization?.name)!==norm(j.company))||
    norm(a.addressLocality)!==norm(place.city)||![place.abbr,place.state].includes(a.addressRegion)||
    !["US","USA","United States","United States of America"].includes(a.addressCountry)||!Number.isFinite(age)||age< -86400000||age>30*86400000||
    row.validThrough&&!(Date.parse(row.validThrough)>Date.now())||row.url&&row.url!==u.href)return
 // The same benefits paragraph is appended to both full and part time
 // postings. It does not describe the schedule of a specific vacancy.
 const requirements=flatten(row.description).replace(/\bFull-time and part-time positions (?:are offered|offer) the following benefits(?: to associates)?:/i,"Benefits:")
 if(requirements.length<320)return
 const v=row.baseSalary?.value
 const unit=/^hour(?:ly)?$/i.test(v?.unitText)?"HOUR":v?.unitText
 let band=postedBand(Number(v?.minValue),Number(v?.maxValue),unit,row.baseSalary?.currency)
 if(host==="careers.hireology.com"){
  // Pay must come from this property's own opening, with a current form.
  if(!/<form\b[^>]*data-qa-id="apply-form"/i.test(body)||!/>APPLY NOW<\/a>/i.test(body))return
  if(v?.value!=null&&v.minValue==null&&v.maxValue==null)
   band=postedBand(+v.value,+v.value,unit,row.baseSalary.currency)
 }else if(host==="www.randstadusa.com"){
  const [, ,branch,id]=u.pathname.split("/")
  const cta=body.match(/<a\b[^>]*href="\/jobs\/apply\/(\d+)\/(AB_\d+)\/"[^>]*>\s*apply\s*<\/a>/i)
  if(!cta||cta[1]!==branch||cta[2].toLowerCase()!==id||row.identifier?.value!==cta[2]||
    !/aria-disabled="false"/.test(cta[0])||/\s(?:disabled|hidden)\b/i.test(cta[0]))return
 }else if(host==="www.focuspeople.com"){
  const form=body.match(/<form\b[^>]*id="matador-application-form"[^>]*>[\s\S]*?<\/form>/i)?.[0]
  if(!form?.includes('action="https://www.focuspeople.com/matador/api/application"')||
    !/<input\b(?![^>]*\bdisabled\b)[^>]*type="submit"[^>]*value="Submit Application"/i.test(form))return
  const rate=requirements.match(/\bPay Rate:\s*\$([\d.]+)\s*[-–—]\s*\$([\d.]+) per hour\b/i)
  if(!row.baseSalary&&rate)band=postedBand(+rate[1],+rate[2],"HOUR","USD")
 }else if(retail){
  const rate=requirements.match(/\bAdvertised Compensation:\s*\$([\d.]+)\s*p\/h\b/i)
  if(rate)band=postedBand(+rate[1],+rate[1],"HOUR","USD")
 }
 if(freight){
  // A shift differential cannot be added to the posted base.
  const hourly=requirements.match(/\bPay:\s*\$(\d{1,3}\.\d{2}) per hour\b(?!\s*(?:-|–|to\b))/i)
  if(hourly)band=postedBand(+hourly[1],+hourly[1],"HOUR","USD")
 }
 const commitment=/temp|contract/i.test(row.employmentType)?"Contract":/part[-_ ]?time/i.test(row.employmentType)?"Part-time":""
 return {status:agency?"posted":"open",method:agency?"Published employer listing":"Employer application available",
  at:Date.now(),requirements,...(freight&&!band?{unverifiedRate:true}:{}),...(!commitment&&(row.employmentType==="FULL_TIME"||freight&&row.workHours==="40 hours per week")?{fullTime:true}:{}),...(band?{band}:{}),...(commitment?{commitment}:{})}
}

// The apply page is smaller than the search landing page and embeds a single
// requisition. Cross-check the visible hourly rate before trusting its data.
export async function checkAgencyApplication(u,j,place,request,flatten,postedBand){
 const [, ,branch,ref]=u.pathname.split("/")
 const url=u.origin+"/jobs/apply/"+branch+"/"+ref.toUpperCase()+"/"
 const res=await request(url,{redirect:"manual",signal:AbortSignal.timeout(2600)})
 if(!res.ok||Number(res.headers.get("content-length"))>1100000)return
 const html=await res.text()
 if(html.length>1100000||!/<form\b[^>]*name="application-form"/i.test(html))return
 const raw=html.match(/window\.__ROUTE_DATA__\s*=\s*([^\n]+?);[\t ]*(?:\r?\n|<\/script>)/)?.[1]
 if(!raw)return
 const row=JSON.parse(raw).jobData
 const a=row?.jobLocation,s=row?.salary,age=Date.now()-row?.createdDate
 if(!a||!place.city||row.applyUrl!==url||row.detailsUrl?.toLowerCase()!==u.href.toLowerCase()||
   row.atsReference!==ref.toUpperCase()||String(row.lobId)!==branch||row.isRemote!==false||
   norm(j.company)!=="randstadusa"||norm(row.title)!==norm(j.title)||norm(a.city)!==norm(place.city)||
   a.stateAbbreviation!==place.abbr||!Number.isFinite(age)||age< -86400000||age>30*86400000||
   !(row.expireDate>Date.now())||!(row.quantity>0))return
 const text=flatten(html.replace(/<(?:script|style)\b[^>]*>[\s\S]*?<\/(?:script|style)>/gi," "))
 const rate=text.match(/\$([\d.]+)\s*[-–]\s*\$([\d.]+)\s+per hour\b/i)
 if(!rate||s?.type!=="per hour"||s.min!==+rate[1]||s.max!==+rate[2])return
 const band=postedBand(s.min,s.max,"HOUR",s.currency)
 const requirements=flatten(row.description?.replace(/&#x24;/gi,"$"))
 if(!band||requirements.length<320)return
 return {status:"open",method:"Employer application available",at:Date.now(),requirements,band,
   ...(/temp|contract/i.test(row.type)?{commitment:"Contract"}:{})}
}
