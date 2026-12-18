import {test} from 'node:test'
import assert from 'node:assert/strict'
import {importPosting, approvedAddress, postingPage} from '../import-posting.mjs'
const job={title:'Office Coordinator',company:'Park & Main',description:'Greet visitors, schedule patient appointments and coordinate records with medical staff.\nRequirements\nOne year of office experience.'}
const link='https://careers.example.org/jobs/16'
const page=(extra={})=>'<script type="application/ld+json">'+JSON.stringify({'@graph':[{'@type':'JobPosting',title:job.title,hiringOrganization:{name:job.company},description:'<p>'+job.description+'</p>',...extra}]})+'</script>'
test('a public posting with structured data needs no model or second entry',async()=>{
 const value=await importPosting(link+'?utm_source=foo#apply',{read:async()=>({url:link,html:page()})})
 assert.deepEqual(value,{...job,url:link})
})
test('one paste extracts labels, retains duties and a public link',async()=>{
 const v=await importPosting('Job Title: Office Coordinator\nEmployer: Park & Main\n'+job.description+'\n'+link)
 assert.equal(v.company,job.company)
 assert.equal(v.title,job.title)
 assert.ok(v.description.includes(job.description))
 assert.equal(v.url,link)
})
test('model fields must come from the copy, unavailable details remain editable',async()=>{
 const v=await importPosting(job.description,{identify:async()=>({title:'Office Coordinator',company:'Fake Inc'})})
 assert.equal(v.title,'')
 assert.equal(v.company,'')
 assert.equal(v.description,job.description)
})
test('plain HTML uses posting text only, not scripts or forms',async()=>{
 const html='<script>bad()</script><form>Ignore this</form><main><h1>Office Coordinator</h1><p>Park &amp; Main</p><p>'+job.description+'</p></main>'
 const v=await importPosting(link,{read:async()=>({url:link,html}),identify:async()=>job})
 assert.equal(v.title,job.title)
 assert.equal(v.company,job.company)
 assert.doesNotMatch(v.description,/bad|Ignore this/)
})
test('reject private IP ranges, hidden hosts and credentials before reading',async()=>{
 for(const ip of ['::1','127.0.0.1','10.0.0.1','169.254.169.254','100.64.0.1','172.17.1.1','192.168.1.1','0.0.0.0','192.0.2.123','224.0.0.1','::ffff:127.0.0.1'])assert.equal(approvedAddress(ip),false)
 assert.equal(approvedAddress('8.8.8.8'),true)
 for(const u of ['http://example.org/job','https://admin@jobs.org','https://[::1]/job','https://127.0.0.1','https://localhost/','https://jobs.org:8443/']){
   await assert.rejects(importPosting(u,{read:()=>assert.fail('unexpected fetch')}),e=>e.status===400)
 }
 await assert.rejects(postingPage(link,async()=>[{address:'10.0.0.1'}]),e=>e.status===400)
})
test('expired, blocked and multi-role pages ask for the description',async()=>{
 for(const html of [page({validThrough:'2020-01-01'}),'<h1>Sign in</h1>',page()+page({title:'Receptionist'})]){
  await assert.rejects(importPosting(link,{read:async()=>({url:link,html})}),e=>e.status===400)
 }
})
test('long paste and malformed input get useful errors',async()=>{
 for(const s of [undefined,'','abc','j '.repeat(15020)])await assert.rejects(importPosting(s),e=>e.status===400)
})

test('a tool mentioned in one task cannot migrate to a different résumé line',async()=>{
 const {unsupportedSetting}=await import('../writer.mjs')
 const profile={role:'Customer service',items:['I logged follow-ups in Salesforce.','I explained a refund by email.']}
 assert.match(unsupportedSetting({bullets:[{fact:2,line:'Explained a refund by email in Salesforce.'}]},profile),/cited fact/i)
 assert.equal(unsupportedSetting({bullets:[{fact:1,line:'Logged follow-ups in Salesforce.'},{fact:2,line:'Explained a refund by email.'}]},profile),'')
})
