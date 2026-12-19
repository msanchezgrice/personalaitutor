"use client";

import Script from "next/script";
import { useEffect, useRef, useState } from "react";
import { captureAnalyticsEvent } from "@/lib/analytics";
import { versionedAsset } from "@/lib/static-assets";

declare global {
  interface Window {
    startJobStudio?: (signal: AbortSignal) => void;
    jobStudio?: { track: (event:string,action:string,props?:Record<string,number|boolean>)=>void };
  }
}

// The server-rendered CTA can be clicked before React or the studio
// bundle is ready. Keep at most one intent on this particular landing
// page. No form values, navigation or account actions are replayed.
const rememberStart = `(() => {
  const root = document.currentScript?.previousElementSibling;
  if (!root?.querySelector('#stage')) return;
  const remember = event => {
    if (window.jobStudio) return;
    const button = event.target.closest?.('#stage[data-step="landing"] button[data-do="intro"],#stage[data-step="quickHome"] button[data-do]');
    if (button && (['intro','quickNext','pasteOpen','searchInstead'].includes(button.dataset.do) || /^quizArea:[0-8]$/.test(button.dataset.do))) root.dataset.startPending = button.dataset.do;
  };
  root.addEventListener('click', remember);
  root.addEventListener('studio:ready', () => root.removeEventListener('click', remember), {once:true});
})();`;

export function JobStudio({ intro }: { intro: string }) {
  const landing = useRef<HTMLDivElement>(null);
  const [ready,setReady]=useState(false);
  useEffect(()=>{
    if(!ready||!window.startJobStudio) return;
    const owner=new AbortController();
    window.jobStudio={
      track(event, action, props){
        if(!/^[a-z]{1,30}$/i.test(action))return;
        captureAnalyticsEvent("job_studio_"+event,{action,...props});
        // Persist only milestones. Outcomes already track the reveal, job
        // selection, successful draft and employer handoff separately.
        if(event==="step"&&["quickJoin","quickYears","quickChecks","wall"].includes(action)){
          captureAnalyticsEvent("job_studio_outcome",{action});
        }
        if(event==="click"&&action==="quizArea")captureAnalyticsEvent("landing_cta_clicked",{location:"apply",landing_variant:"career_quiz"});
        if(event==="click"&&action==="quickNext")captureAnalyticsEvent("landing_cta_clicked",{location:"apply",landing_variant:new URLSearchParams(location.search).get("utm_content")==="next_title"?"next_title":"first_draft"});
        if(event==="click"&&action==="pasteOpen"&&document.querySelector('#stage[data-step="quickHome"]'))
          captureAnalyticsEvent("landing_cta_clicked",{location:"apply",landing_variant:new URLSearchParams(location.search).get("utm_content")==="paste_job"?"paste_job":"first_draft"});
        if(event==="click"&&action==="intro")captureAnalyticsEvent("landing_cta_clicked",{location:"home",landing_variant:"job_studio"});
      }
    };
    window.startJobStudio(owner.signal);
    const root = landing.current;
    root?.dispatchEvent(new Event("studio:ready"));
    if (root?.dataset.startPending) {
      const action=root.dataset.startPending;
      delete root.dataset.startPending;
      if (["intro","quickNext","pasteOpen","searchInstead"].includes(action) || /^quizArea:[0-8]$/.test(action))
        root.querySelector<HTMLButtonElement>('#stage:is([data-step="landing"],[data-step="quickHome"]) button[data-do="'+action+'"]')?.click();
    }
    return ()=>{owner.abort();delete window.jobStudio};
  },[ready]);
  return <>
    <link rel="stylesheet" href={versionedAsset("/career-studio/studio.css")} />
    <link rel="preload" href={versionedAsset("/career-studio/studio.js")} as="script" />
    <div ref={landing} className="ph-no-capture ph-mask" data-ph-no-capture=""
      onClickCapture={event=>{
        if(!window.jobStudio && event.target instanceof Element &&
          event.target.closest('#stage[data-step="landing"] button[data-do="intro"]')){
          event.currentTarget.dataset.startPending="intro";
        }
      }}
      dangerouslySetInnerHTML={{__html:intro}} />
    <script dangerouslySetInnerHTML={{__html:rememberStart}} />
    <Script src={versionedAsset("/career-studio/studio.js")} onReady={()=>setReady(true)} />
  </>;
}
