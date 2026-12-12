import { readFileSync } from "node:fs";
import { join } from "node:path";
import React from "react";
import { StudioMark } from "./studio-identity";

type Portrait = "maya" | "ops" | "marcus" | "lab";
const art = new Map<Portrait, string>();

// The two paths account for the server function and offline workspace exports.
// Only the four brand illustrations are ever accepted.
function portrait(name: Portrait) {
  let source = art.get(name);
  if (!source) {
    let bytes: Buffer;
    try {
      bytes = readFileSync(join(process.cwd(), "lib/og/art", name + ".jpg"));
    } catch {
      bytes = readFileSync(join(process.cwd(), "apps/web/lib/og/art", name + ".jpg"));
    }
    source = "data:image/jpeg;base64," + bytes.toString("base64");
    art.set(name, source);
  }
  return source;
}

export type PrintCopy = {
  art: Portrait;
  heading: [string, string];
  size?: number;
  category: string;
  label: string;
  points: string[];
  text?: string;
  cta: string;
  note?: string;
  fine: string;
};

const display = { fontFamily: "Bricolage Grotesque", fontWeight: 700 } as const;
const ink = "#13172b";
const blue = "#2245e8";
const muted = "#4a5268";

// Compose each placement at native resolution. Keep type, price, and branding
// away from the tap targets overlaid by the Instagram story viewer.
export function CampaignPrint({ format, copy }: { format: "feed" | "story" | "square"; copy: PrintCopy }) {
  const square = format === "square";
  const story = format === "story";
  const top = story ? 255 : square ? 44 : 62;
  const size = copy.size ?? (square ? 95 : 107);
  const seam = story ? 1240 : square ? 856 : 1050;
  const wide = copy.points.some((p) => p.length > 22);
  const photo = square ? 518 : wide ? 562 : 612;
  const rail = 1080 - photo - 84;
  const pointSize = wide ? 42 : square ? 45 : 49;
  return (
    <div style={{display:"flex",width:1080,height:"100%",background:"#f5f7fe",fontFamily:"DM Sans",fontWeight:600, color:ink, position:"relative"}}>
      <img alt="" src={portrait(copy.art)} height={Math.round(photo*660/640)} width={photo} style={{position:"absolute",right:0,top:seam-Math.round(photo*660/640)}} />
      <div style={{ display:"flex",position:"absolute",left:64,top,width:952,alignItems:"center",justifyContent:"space-between"}}>
        <div style={{...display,display:"flex",fontSize:42,letterSpacing:-1.5,alignItems:"center",gap:17}}>
          <StudioMark size={64} />My AI Skill Tutor
        </div>
        <div style={{display:"flex",fontSize:31,color:muted}}>{copy.category}</div>
      </div>
      <div style={{...display,display:"flex",flexDirection:"column",position:"absolute",top:top+(square?98:123),left:57,letterSpacing:-4.3,fontSize:size,lineHeight:1.01}}>
        <div style={{display:"flex"}}>{copy.heading[0]}</div>
        <div style={{display:"flex",color:blue}}>{copy.heading[1]}</div>
      </div>
      <div style={{display:"flex",flexDirection:"column",position:"absolute",top:top+(square?302:370),left:66,width:rail,height:seam-top-(square?335:402),justifyContent:"center"}}>
        <div style={{display:"flex",alignItems:"center",marginBottom:square?22:30,color:muted,fontSize:29,letterSpacing:-0.6}}>
          <div style={{display:"flex",background:"#ffbd17",width:23,height:23,borderRadius:12,marginRight:16}}/>
          {copy.label}
        </div>
        {copy.points.map((point,index)=>(
          <div key={point} style={{display:"flex",flexDirection:"column",color:index === copy.points.length-1 && index>0 ? blue : ink}}>
            {index>0 && <svg viewBox="0 0 36 48" width="34" height="47" style={{marginTop:12,marginBottom:10}}><path d="M18 3v38M3 26l15 15 15-15" fill="none" stroke="#2245e8" strokeWidth={4.2} strokeLinecap="round" strokeLinejoin="round"/></svg>}
            <div style={{...display,display:"flex",fontSize:pointSize,letterSpacing:-1.4,lineHeight:1.06}}>{point}</div>
          </div>
        ))}
        {copy.text && <div style={{display:"flex",fontSize:square?31:34,marginTop:26,color:muted,lineHeight:1.27,letterSpacing:-0.6}}>{copy.text}</div>}
      </div>
      <div style={{display:"flex",flexDirection:"column",background:"white",position:"absolute",width:1080,top:seam,bottom:0,padding:square?"29px 64px":"42px 64px",borderTop:"2px solid #e0e4ee"}}>
        <div style={{display:"flex",alignItems:"center",gap:34}}>
          <div style={{display:"flex",alignItems:"center",color:"white",borderRadius:21,background:blue,padding:square?"20px 37px":"23px 37px",fontSize:copy.cta.length>24?34:39,letterSpacing:-0.8}}>
            {copy.cta}
            <svg viewBox="0 0 40 40" width={37} height={37} style={{marginLeft:25}}><path d="M3 20h32M22 6l14 14-14 14" stroke="white" strokeWidth={4} strokeLinecap="round" strokeLinejoin="round" fill="none"/></svg>
          </div>
          {copy.note && <div style={{display:"flex",fontSize:30,letterSpacing:-0.4}}>{copy.note}</div>}
        </div>
        <div style={{display:"flex",marginTop:square?22:27,color:muted,fontSize:copy.fine.length>125?25:28,letterSpacing:-0.35,lineHeight:1.28}}>{copy.fine}</div>
      </div>
    </div>
  );
}
