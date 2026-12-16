"use client";

import Script from "next/script";
import { useEffect, useState } from "react";
import { captureAnalyticsEvent } from "@/lib/analytics";
import { versionedAsset } from "@/lib/static-assets";

declare global {
  interface Window {
    startJobStudio?: (signal: AbortSignal) => void;
    jobStudio?: { track: (event:string,action:string,props?:Record<string,number|boolean>)=>void };
  }
}

export function JobStudio({ intro }: { intro: string }) {
  const [ready,setReady]=useState(false);
  useEffect(()=>{
    if(!ready||!window.startJobStudio) return;
    const owner=new AbortController();
    window.jobStudio={
      track(event, action, props){
        if(!/^[a-z]{1,30}$/i.test(action))return;
        captureAnalyticsEvent("job_studio_"+event,{action,...props});
        if(event==="click"&&action==="intro")captureAnalyticsEvent("landing_cta_clicked",{location:"home",landing_variant:"job_studio"});
      }
    };
    window.startJobStudio(owner.signal);
    return ()=>{owner.abort();delete window.jobStudio};
  },[ready]);
  return <>
    <link rel="stylesheet" href={versionedAsset("/career-studio/studio.css")} />
    <div className="ph-no-capture ph-mask" data-ph-no-capture="" dangerouslySetInnerHTML={{__html:intro}} />
    <Script src={versionedAsset("/career-studio/studio.js")} onReady={()=>setReady(true)} />
  </>;
}
