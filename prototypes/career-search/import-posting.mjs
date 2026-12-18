import {lookup} from 'node:dns/promises'
import {get} from 'node:https'
import {Parser} from 'htmlparser2'
import ipaddr from 'ipaddr.js'
import {clean,fail,safeLink} from './jobs.mjs'
import {identifyPosting} from './writer.mjs'

const unavailable='We couldn’t read that page. Copy the job description and paste it here instead.'
const invalid='Use a public https link to one job, or paste the job description.'
export function approvedAddress(value){
  // Restrict outbound requests to ordinary public IPv4 addresses.
  return ipaddr.IPv4.isValid(value)&&ipaddr.parse(value).range()==='unicast'&&!/^192\.0\.0\./.test(value)
}
function checkedUrl(input){
  const href=safeLink(input)
  if(!href||href.length>1500||/[\s<>\\]/.test(input))fail(400,invalid)
  const url=new URL(href)
  if(!/^[a-z0-9.-]+\.[a-z]{2,}$/i.test(url.hostname))fail(400,invalid)
  for(const k of [...url.searchParams.keys()]){
    if(/^(utm_|fbclid|gclid|li_fat_id)/i.test(k))url.searchParams.delete(k)
    if(/token|signature|password|auth|session|secret/i.test(k))fail(400,invalid)
  }
  return url.href
}

// Pin the validated address for each request, including each redirect. Do
// not forward cookies, credentials or any headers from the applicant.
export async function postingPage(input,resolve=lookup){
  const signal=AbortSignal.timeout(7500)
  let current=checkedUrl(input)
  for(let hop=0;hop<=3;hop++){
    const url=new URL(current)
    const addresses=await resolve(url.hostname,{all:true,family:4})
    if(!addresses.length||!addresses.every(x=>approvedAddress(x.address)))fail(400,invalid)
    const page=await new Promise((ok,reject)=>{
      const req=get(url,{agent:false,signal,autoSelectFamily:false,family:4,
        lookup:(_host,_opt,cb)=>cb(null,addresses[0].address,4),
        headers:{'User-Agent':'MyAISkillTutor/1.0 (job preview)','Accept':'text/html,application/xhtml+xml','Accept-Encoding':'identity'}
      },res=>{
        if([301,302,303,307,308].includes(res.statusCode)&&res.headers.location){
          ok({location:res.headers.location});res.destroy();return
        }
        if(res.statusCode!==200||!/^text\/html\b|^application\/xhtml\+xml\b/i.test(res.headers['content-type']||'')){
          reject(Error('Unavailable'));res.destroy();return
        }
        const parts=[]
        let size=0
        res.on('error',reject)
        res.on('data',chunk=>{
          size+=chunk.length
          if(size>2_000_000){res.destroy(Error('Page too large'));return}
          parts.push(chunk)
        })
        res.on('end',()=>ok({html:Buffer.concat(parts).toString('utf8'),url:current}))
      })
      req.on('error',reject)
    })
    if(!page.location)return page
    current=checkedUrl(new URL(page.location,url).href)
  }
  fail(400,unavailable)
}

const cleanLines=s=>s.split(/\r?\n/).map(line=>line.replace(/\s+/g,' ').trim()).filter(Boolean).join('\n')
function extract(html){
  const jobs=[],parts=[],ignore=new Set(['script','style','noscript','svg','nav','footer','form','template','iframe'])
  let skip=0,script=null
  const newline=new Set(['p','div','li','section','main','h1','h2','h3','h4','br','tr','title'])
  function record(item,depth=0){
    if(!item||typeof item!=='object'||depth>6)return
    if(Array.isArray(item)){for(const x of item)record(x,depth+1);return}
    if([item['@type']].flat().includes('JobPosting'))jobs.push(item)
    record(item['@graph'],depth+1)
    record(item.mainEntity,depth+1)
  }
  new Parser({
    onopentag(tag,attrs){
      if(!skip&&tag==='script'&&/^application\/ld\+json/i.test(attrs.type||''))script=''
      if(ignore.has(tag))skip++
      if(!skip&&newline.has(tag))parts.push('\n')
    },
    ontext(s){if(script!==null)script+=s;else if(!skip)parts.push(s)},
    onclosetag(tag){
      if(tag==='script'&&script!==null){
        try{record(JSON.parse(script))}catch{/* A malformed block can still have usable page text. */}
        script=null
      }
      if(ignore.has(tag))skip--
      if(!skip&&newline.has(tag))parts.push('\n')
    }
  }).end(html)
  return {jobs,text:cleanLines(parts.join(''))}
}

function parsedLink(html){
  const {jobs,text}=extract(html)
  if(jobs.length>1)fail(400,'That page lists several jobs. Paste the description of the one you want.')
  const row=jobs[0]
  if(row?.validThrough&&Date.parse(row.validThrough)<Date.now())fail(400,'The deadline on this posting has passed. Try another listing.')
  if(!row&&/job (?:has been closed|is no longer available|not found)|verify you are human|access denied|captcha challenge/i.test(text))fail(400,unavailable)
  const description=typeof row?.description==='string'?extract(row.description).text:text
  return {title:clean(row?.title,140),company:clean(row?.hiringOrganization?.name,120),description}
}
const bounded=(v,max)=>typeof v==='string'&&v.length<=max&&!/[<>@\n]|https?:/i.test(v)?clean(v,max):''
export async function importPosting(input,{read=postingPage,identify=identifyPosting,ai}={}){
  const raw=typeof input==='string'?input.trim():''
  if(raw.length>24000)fail(400,'Paste just the job title, employer, duties and requirements.')
  let title='',company='',description='',url=''
  if(/^(?:https?:\/\/|www\.)\S+$/i.test(raw)){
    url=checkedUrl(/^www\./i.test(raw)?'https://'+raw:raw)
    let page
    try{page=await read(url)}catch{fail(400,unavailable)}
    url=checkedUrl(page.url)
    ;({title,company,description}=parsedLink(page.html))
  }else{
    const embedded=raw.match(/https:\/\/[^\s<>]+/ig)||[]
    if(embedded.length===1&&raw.split(/\n/).some(v=>v.trim()===embedded[0])){
      try{url=checkedUrl(embedded[0])}catch{/* Ignore an unsafe embedded link. */}
    }
    description=cleanLines(raw)
  }
  description=cleanLines(description.replace(/https?:\/\/\S+|\S+@\S+/gi,' '))
  if(description.length<55||description.split(/\s+/).length<10)
    fail(400,url?unavailable:'Paste the job link or include a few sentences about the duties and requirements.')
  title||=description.match(/^(?:job title|position|role|title)\s*:\s*([^\n]+)/im)?.[1]||''
  company||=description.match(/^(?:employer|company|organization)\s*:\s*([^\n]+)/im)?.[1]||''
  title=bounded(title,140)
  company=bounded(company,120)
  if(!title||!company){
    let found
    try{found=await identify(description,ai)}catch{/* Keep their text and ask only for missing information. */}
    if(url&&!title&&!company&&found?.isJob===false)fail(400,unavailable)
    const verbatim=(value,n)=>{
      const candidate=bounded(value,n)
      return description.toLowerCase().includes(candidate.toLowerCase())?candidate:''
    }
    title||=verbatim(found?.title,140)
    company||=verbatim(found?.company,120)
  }
  return {title,company,description:description.slice(0,12000),url,...(description.length>12000?{truncated:true}:{})}
}
