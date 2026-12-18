"use client"
import { useState } from "react"
import type { Guide } from "./guides"
import s from "./style.module.css"
import { captureAnalyticsEvent } from "@/lib/analytics"

export function Worksheet({guide:g}:{guide:Guide}){
  const [bullet,setBullet]=useState("")
  const [interest,setInterest]=useState("")
  const [story,setStory]=useState("")
  const [message,setMessage]=useState("")
  function save(){
    const note=[g.title+" • Application notes", "", "Résumé bullet",bullet.trim()||"[What I did and what changed]","","Why I chose this job",interest.trim()||"[One reason I like this job or company]","","A work example",story.trim()||"[What happened, what I did and how it ended]","","Before sending","• Replace any brackets with your own facts.","• Check the employer, title, required skills and hours.","• Remove confidential details and confirm every claim."].join("\n")
    const url=URL.createObjectURL(new Blob([note],{type:"text/plain;charset=utf-8"}))
    const link=document.createElement("a")
    link.download=g.slug+"-worksheet.txt"
    link.href=url
    link.click()
    setTimeout(()=>URL.revokeObjectURL(url),5000)
    captureAnalyticsEvent("application_worksheet_download",{role:g.slug})
    setMessage("Keep your downloaded notes. This page won’t save your answers.")
  }
  return <section id="worksheet" className={s.sheet+" ph-no-capture ph-mask"} data-ph-no-capture="">
    <div className={s.kicker}>Free worksheet</div>
    <h2>Put it in your own words</h2>
    <p>Optional worksheet. Your notes won’t carry over to your draft. Download them before leaving.</p>
    <label>What did you handle at work?<textarea value={bullet} onChange={e=>setBullet(e.target.value)} placeholder={g.before} /></label>
    <label>Why this job?<textarea value={interest} onChange={e=>setInterest(e.target.value)} placeholder="Pick one responsibility that interests you." /></label>
    <label>What’s one time you made a difference?<textarea rows={4} value={story} onChange={e=>setStory(e.target.value)} placeholder="Describe a problem, what you did and the result." /></label>
    <button type="button" onClick={save}>Download my notes ↓</button>
    <small role="status">{message}</small>
  </section>
}
