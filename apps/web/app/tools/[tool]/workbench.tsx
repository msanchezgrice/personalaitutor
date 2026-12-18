"use client"
import {useRef,useState} from "react"
import {build,roles,tasks,type Tool} from "@/lib/application-workbench"
import {captureAnalyticsEvent} from "@/lib/analytics"
import s from "../../application-examples/style.module.css"
import css from "./workbench.module.css"

export function Workbench({tool:t}:{tool:Tool}){
 const blank=t.id==="skills"?[roles[0][0]]:t.id==="bullet"?["Scheduled"]:[]
 const [fields,setFields]=useState<string[]>(blank)
 const [text,setText]=useState<string|null>(null)
 const [message,status]=useState("")
 const out=useRef<HTMLTextAreaElement>(null)
 function change(next:string[]){setFields(next);setText(null);status("")}
 function update(i:number,v:string){const next=fields.slice();next[i]=v;change(next)}
 function track(action:string){captureAnalyticsEvent("application_tool_used",{tool:t.id,action})}
 function save(){
  const url=URL.createObjectURL(new Blob([text||""],{type:"text/plain;charset=utf-8"}))
  const link=document.createElement("a")
  link.href=url;link.download=t.slug+".txt";link.click()
  setTimeout(()=>URL.revokeObjectURL(url),5000)
  status("Download started.");track("download")
 }
 async function copy(){
  try{await navigator.clipboard.writeText(text||"");status("Copied.");track("copy")}
  catch{out.current?.select();status("Text selected. Use Copy on your device.")}
 }
 function field(i:number,label:string,optional=false){
  return <label>{label}{optional?" (optional)":""}<input type="text" required={!optional} maxLength={200} value={fields[i]||""} onChange={e=>update(i,e.target.value)} placeholder={t.sample[i]}/></label>
 }
 return <section className={css.work+" ph-no-capture ph-mask"} data-ph-no-capture="">
 <form className={s.sheet} onSubmit={event=>{
  event.preventDefault()
  const result=build(t.id,fields)
  if(!result){status(t.id==="skills"?"Choose at least one task.":"Fill in the required fields.");return}
  setText(result);status("");track("create")
  requestAnimationFrame(()=>out.current?.focus())
 }}>
 <div className={s.kicker}>Your details</div>
 {t.id==="skills"?<>
  <label>Target job<select value={fields[0]} onChange={e=>update(0,e.target.value)}>{roles.map(([role])=><option key={role}>{role}</option>)}</select></label>
  <fieldset><legend>What have you done at work?</legend>{tasks.map(([id,label])=><label className={css.check} key={id}><input type="checkbox" checked={fields.includes(id)} onChange={e=>change(e.target.checked?[...fields,id]:fields.filter(v=>v!==id))}/>{label}</label>)}</fieldset>
 </>:t.id==="bullet"?<>
  <label>Action verb<select value={fields[0]} onChange={e=>update(0,e.target.value)}>{["Scheduled","Answered","Assisted","Built","Checked","Coordinated","Created","Delivered","Handled","Inspected","Led","Maintained","Managed","Organized","Prepared","Processed","Reconciled","Resolved","Reviewed","Supported","Trained","Updated","Verified"].map(v=><option key={v}>{v}</option>)}</select></label>
  {field(1,"Task or responsibility")}
  {field(2,"How, where or how often?",true)}
  {field(3,"What changed as a result?",true)}
 </>:<>
  {field(0,"Job title")}{field(1,"Company")}{field(2,"Recipient’s name",true)}{field(3,"One sentence about your experience",true)}{field(4,"Your name",true)}
 </>}
 <button type="submit">{t.action} →</button>
 <small>Made in this browser. Save a copy before you leave.</small>
 {text===null&&<div role="status">{message}</div>}
 </form>
 <div className={s.letter}>
 <div className={s.kicker}>{text===null?"Example":"Your editable "+(t.id==="skills"?"skills list":t.id==="bullet"?"résumé bullet":"email")}</div>
 {text===null?<><p className={css.sample}>{build(t.id,t.sample)}</p><small>Fill in your details to replace this example.</small></>:<>
 <textarea ref={out} aria-label="Your editable result" rows={t.id==="bullet"?5:14} value={text} onChange={e=>{setText(e.target.value);status("")}}/>
 <div className={css.actions}><button type="button" disabled={!text.trim()} onClick={copy}>Copy</button><button type="button" disabled={!text.trim()} onClick={save}>Download .txt</button></div>
 <small role="status">{message}</small>
 <p>Review the wording before you use it. Changing your answers resets your edits.</p>
 </>}
 </div>
 </section>
}
