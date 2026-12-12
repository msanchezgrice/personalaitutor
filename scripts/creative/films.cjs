// Run after shoot.cjs. Only project-owned narration, music, UI and artwork.
// Set CREATIVE_DIR for scratch files, VIDEO_OUT for delivery. Pass --proof for contact frames.
const {chromium}=require("@playwright/test");
const path=require("node:path");
const fs=require("node:fs");
const {spawn,execFileSync}=require("node:child_process");
const {once}=require("node:events");
const root=path.resolve(__dirname,"../..");
const assets=path.join(root,"apps/web/public");
const audio=path.join(root,"thoughts/shared/video/2026-12-10-feature-tour/audio");
const dir=path.resolve(process.env.CREATIVE_DIR||"tmp/creative");
const out=path.resolve(process.env.VIDEO_OUT||"tmp/creative/video");
const original=path.join(dir,"original");
const fps=30;
const proof=process.argv.includes("--proof");
const selected=process.argv.slice(2).filter(x=>x!=="--proof");
const target=(name)=>!selected.length||selected.includes(name);
const work=path.join(dir,"animated");
for(const folder of [work,out,original,path.join(dir,"frames")]) fs.mkdirSync(folder,{recursive:true});
const stamp="My AI Skill Tutor";
const ff=(...args)=>execFileSync("ffmpeg",["-hide_banner","-loglevel","error","-y",...args],{stdio:["ignore","inherit","inherit"]});
const secs=f=>Number(execFileSync("ffprobe",["-v","error","-show_entries","format=duration","-of","csv=p=0",f],{encoding:"utf8"}));
const url=(p,mime)=>"data:"+mime+";base64,"+fs.readFileSync(p).toString("base64");
const shot=name=>url(path.join(dir,"shots",name+".png"),"image/png");
const art=name=>url(path.join(assets,"assets/studio",name+"-1240.webp"),"image/webp");
const source=(name)=>{
 const copy=path.join(original,name+".mp4");
 if(!fs.existsSync(copy))throw Error("Missing original recording: "+copy);
 return copy;
};
const master=[
  ["hook",4,1,"What do employers call your job now?"],
  ["paste",5.6,2,"Paste your résumé into the free Career Map. No account needed."],
  ["titles",4.6,3,"It shows the titles employers post for your kind of work."],
  ["counts",5.3,4,"Every count is US postings from the last 30 days, with its date."],
  ["search",3.7,5,"Then search LinkedIn, Indeed and Google."],
  ["proof",2.2,11,"Then build the proof."],
  ["price",4.9,12,"The 90-Day Career Switch is $99, one time."],
  ["site",6.2,13,"Your own site at yourname.myaiskilltutor.app."],
  ["style",3.6,14,"Pick a style and see your real page."],
  ["tool",3.7,15,"A live proof tool visitors can try."],
  ["badge",3.8,17,"Verified skill badges anyone can check."],
  ["voice",6.6,18,"Your voice model, tuned in context. Visitors can compare it with the base model."],
  ["learn",5.7,19,"A build log of what you made, and guided lessons with an AI tutor."],
  ["secret",5.9,20,"Your public page shows your new title. How you got there stays yours."],
  ["close",6.6,21,"Get your free Career Map at myaiskilltutor.com/map."],
];
const timing=n=>{const s=(n%60).toFixed(3).padStart(6,"0");return "00:"+String(Math.floor(n/60)).padStart(2,"0")+":"+s;};
function schedule(scenes){
 let frames=0;
 const shots=scenes.map(([id,duration,voice,line])=>{
   const start=frames;frames+=Math.round(duration*fps);
   return {id,duration,voice,line,start,end:frames};
 });
 return {shots,frames,duration:frames/fps};
}
function mix(name, seq){
 const inputs=["-i",path.join(audio,"music-bed.mp3")];
 const chains=[],channels=[];
 const captions=["WEBVTT",""];
 const musicOnly=!seq.shots[0].voice;
 let channel=1;
 for(const s of seq.shots){
   if(!s.voice)continue;
   const src=fs.readdirSync(path.join(audio,"voice")).find(f=>f.startsWith(String(s.voice).padStart(2,"0")+"-"));
   const wav=path.join(work,"line-"+src+".wav");
   if(!fs.existsSync(wav))ff("-i",path.join(audio,"voice",src),"-af","silenceremove=start_periods=1:start_threshold=-45dB,areverse,silenceremove=start_periods=1:start_threshold=-45dB,areverse,loudnorm=I=-17:TP=-2:LRA=7,aresample=48000","-ac","2",wav);
   const dur=secs(wav),offset=s.start/fps+0.31;
   if(offset+dur>s.end/fps-0.025)throw Error([s.id,"take crosses edit",dur].join(" "));
   captions.push(timing(offset)+" --> "+timing(Math.min(s.end/fps-.06,offset+dur+.22)),s.line,"");
   inputs.push("-i",wav);
   chains.push("["+channel+":a]adelay="+Math.round(offset*1000)+":all=1[v"+channel+"]");
   channels.push("[v"+(channel++)+"]");
 }
 chains.push("[0:a]atrim=duration="+seq.duration+",afade=t=in:d=0.38,afade=t=out:st="+(seq.duration-1.35)+":d=1.35,volume="+(musicOnly?"-4":"-17")+"dB[bed]");
 chains.push("[bed]"+channels.join("")+"amix=inputs="+channel+":duration=first:normalize=0,alimiter=limit=0.88:level=false[mix]");
 const mp=path.join(work,name+".m4a");
 ff(...inputs,"-filter_complex",chains.join(";"),"-map","[mix]","-c:a","aac","-b:a","144k","-ar","48000",mp);
 if(!musicOnly)fs.writeFileSync(path.join(out,(name==="feature-tour-16x9"?"feature-tour":name)+"-en.vtt"),captions.join("\n"));
 return mp;
}
const optimize=["-movflags","+faststart","-metadata","artist="+stamp,"-metadata","comment=Career Map · December 2026"];
const plan=[
 ["tour","feature-tour-16x9",1920,1080,master],
 ["vertical","feature-tour-9x16",1080,1920,master.filter(([id])=>["hook","paste","titles","counts","search","secret","close"].includes(id))],
 ["interview","model-lab-interview-question",1080,1350,[["interview",3.5],["lab-input",3.2],["lab-run",3.7],["lab-offer",4.5]]],
 ["compare","model-lab-same-prompt-two-models",1080,1350,[["compare",3.1],["base",3.3],["both",4.3],["lab-offer",4.5]]],
 ["steps","model-lab-three-steps",1080,1350,[["steps",3.2],["first",2.7],["second",2.8],["third",2.9],["lab-offer",4.5]]]
];
async function render(browser,key,name,width,height,scenes) {
 const seq=schedule(scenes);
 const audioFile=mix(name,seq);
 const p=await browser.newPage({viewport:{width,height}});
 const encoded={};
 const needed=key==="tour"?["home","typed","map","route","roles","search","profile","open-work","builder","signal","phone-preview","tool","risk","badge","voice","log","lesson","course","work"]:
 key==="vertical"?["mobile","phone-map","phone-search","profile"]:["lab","runs","train"];
 for(const key of needed)encoded[key]=shot(key);
 for(const key of ["maya","ops","lab"])encoded["photo-"+key]=art(key);
 const logo=fs.readFileSync(path.join(assets,"assets/branding/logo-mark.svg"),"utf8").replace('viewBox=','width="144" height="144" viewBox=');
 encoded.logo="data:image/svg+xml;base64,"+Buffer.from(logo).toString("base64");
 encoded.reverse="data:image/svg+xml;base64,"+Buffer.from(logo.replace("#162BA5","#a1baff").replace("#2448F4","white")).toString("base64");
 await p.setContent(`<!doctype html><style>
 @font-face{font-family:Display;src:url(${url(path.join(assets,"fonts/bricolage-grotesque.woff2"),"font/woff2")});font-weight:200 800}
 @font-face{font-family:Body;src:url(${url(path.join(assets,"fonts/dm-sans.woff2"),"font/woff2")});font-weight:100 1000}
 *{margin:0}</style><canvas width="${width}" height="${height}"></canvas>`);
 await p.addScriptTag({path:path.join(__dirname,"motion.js")});
 await p.evaluate(data=>initFilm(data),{encoded,width,height,key,fps,seq});
 const silent=path.join(work,name+"-silent.mp4");
 let encoder,finished;
 if(!proof){
   encoder=spawn("ffmpeg",["-hide_banner","-loglevel","error","-y","-f","image2pipe","-framerate",""+fps,"-vcodec","mjpeg","-i","-","-an","-c:v","libx264","-preset","fast","-crf",key==="tour"?"22":"20","-threads","5","-pix_fmt","yuv420p","-g","60","-movflags","+faststart",silent],{stdio:["pipe","inherit","inherit"]});
   finished=once(encoder,"close");
 }
 try{
 for(const scene of seq.shots){
   console.log(name,scene.id,scene.start,scene.end);
   const frames=proof?[Math.ceil(scene.start+(scene.end-scene.start)*.30),Math.floor(scene.start+(scene.end-scene.start)*.82)]:Array.from({length:scene.end-scene.start},(_,i)=>scene.start+i);
   for(const frame of frames){
     const buffer=Buffer.from(await p.evaluate(f=>drawFilmFrame(f),frame),"base64");
     if(proof)fs.writeFileSync(path.join(dir,"frames",key+"-"+height+"-"+String(frame).padStart(4,"0")+".jpg"),buffer);
     else if(!encoder.stdin.write(buffer))await once(encoder.stdin,"drain");
   }
 }
 }finally{
  if(encoder)encoder.stdin.end();
  await p.close();
 }
 if(!proof){
   if((await finished)[0]!==0)throw Error("encoding "+name);
   const video=path.join(out,name+".mp4");
   ff("-i",silent,"-i",audioFile,"-map","0:v","-map","1:a","-c","copy",...optimize,video);
   if(key==="tour"||height===1350) {
     const poster=name.replace(/-(16x9|4x5)$/,"")+"-poster.jpg";
     ff("-ss","2.45","-i",video,"-vf","scale="+(key==="tour"?"1360:-2":"864:-2"),"-q:v","3","-frames:v","1","-update","1",path.join(out,poster));
   }
   console.log("OUTPUT",name,fs.statSync(video).size,secs(video));
 }
}
function shortFilms(){
 const silent=path.join(work,"feature-tour-16x9-silent.mp4");
 for(const [name,skip] of [["the-missing-map-720p",["counts","style","badge","voice"]],["the-missing-map-v2-720p",["counts","tool"]]]){
   const scenes=master.filter(([id])=>!skip.includes(id));
   const seq=schedule(scenes);
   const sound=mix(name,seq);
   const ranges=schedule(master).shots.filter(s=>!skip.includes(s.id)).map(s=>"between(n,"+s.start+","+(s.end-1)+")").join("+");
   ff("-i",silent,"-i",sound,"-vf","select='"+ranges+"',setpts=N/("+fps+"*TB),scale=1280:720:flags=lanczos","-c:v","libx264","-threads","5","-preset","medium","-crf","21","-pix_fmt","yuv420p","-c:a","copy",...optimize,path.join(out,name+".mp4"));
 }
 fs.copyFileSync(path.join(out,"feature-tour-poster.jpg"),path.join(out,"the-missing-map-poster.jpg"));
}
function walkthrough(){
 // Preserve the continuous demo prepared for review. Keep every original
 // frame and add a quiet, branded chapter bar outside the capture.
 const original=source("job-titles-chatgpt-walkthrough");
 const top=path.join(work,"walk-header.png");
 ff("-i",original,"-i",top,"-filter_complex","[0:v]pad=1280:800:31:96:color=0xeff3ff[base];[base][1:v]overlay=0:0:eof_action=repeat[v]","-map","[v]","-c:v","libx264","-crf","18","-preset","medium","-pix_fmt","yuv420p",...optimize,path.join(out,"job-titles-chatgpt-walkthrough.mp4"));
}
(async()=>{
  const browser=await chromium.launch();
  try{
    if(target("walk")){
      const p=await browser.newPage({viewport:{width:1280,height:96}});
      await p.setContent(`<style>@font-face{font-family:Display;src:url(${url(path.join(assets,"fonts/bricolage-grotesque.woff2"),"font/woff2")});font-weight:200 800}body{background:#eff3ff;display:flex;height:96px;align-items:center;gap:14px;font:720 29px Display;letter-spacing:-.03em;color:#13172b;margin:0 31px}svg{width:42px}span{margin-left:auto;font:560 24px Display;color:#1932aa}</style>${fs.readFileSync(path.join(assets,"assets/branding/logo-mark.svg"),"utf8")}My AI Skill Tutor<span>Job Titles Employers Post &nbsp; / &nbsp; ChatGPT walkthrough</span>`);
      await p.evaluate(()=>document.fonts.ready);await p.screenshot({path:path.join(work,"walk-header.png")});await p.close();
      if(!proof)walkthrough();
    }
    for(const [key,name,width,height,scenes] of plan)if(target(key)){
      if(height===1350)for(const [size,h] of [["4x5",1350],["9x16",1920]])await render(browser,key,name+"-"+size,width,h,scenes);
      else await render(browser,key,name,width,height,scenes);
    }
    if(target("shorts")&&!proof)shortFilms();
  } finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
