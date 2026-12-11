// node shoot.cjs <plan.js> : runs capture plan, writes shots/<name>.png and shots/boxes.json
const { chromium } = require('/Users/miguel/Developer/aitutor-design-20261210/node_modules/@playwright/test');
const fs=require('fs'); const path=require('path');
const EXE='/Users/miguel/.cache/hyperframes/chrome/chrome-headless-shell/mac_arm-158.0.8127.107/chrome-headless-shell-mac-arm64/chrome-headless-shell';
const plan=require(path.resolve(process.argv[2]));
const only=process.argv[3]?process.argv[3].split(','):null;
fs.mkdirSync('shots',{recursive:true});
const boxesFile='shots/boxes.json'; const boxes=fs.existsSync(boxesFile)?JSON.parse(fs.readFileSync(boxesFile)):{};
const HIDE='html,body,*{scroll-behavior:auto!important} nextjs-portal{display:none!important} *{caret-color:transparent!important} ::-webkit-scrollbar{display:none}';
(async()=>{const b=await chromium.launch({executablePath:EXE});
for(const job of plan){ if(only&&!only.includes(job.id))continue;
 const ctx=await b.newContext({viewport:{width:job.w||1440,height:job.h||810},deviceScaleFactor:2});
 const p=await ctx.newPage();
 await p.route('**/api/**', r=>{const u=r.request().url();
   if(job.mock){for(const [k,v] of Object.entries(job.mock)) if(u.includes(k)) return r.fulfill({status:200,contentType:'application/json',body:JSON.stringify(v)});}
   if(job.hang&&job.hang.some(h=>u.includes(h))) return;
   if(u.startsWith('http://localhost')) return r.fulfill({status:200,contentType:'application/json',body:'{"ok":true}'});
   return r.continue();});
 await p.goto(job.url,{waitUntil:'networkidle',timeout:120000}).catch(e=>console.log('nav',e.message));
 await p.addStyleTag({content:HIDE+(job.css||'')});
 await p.waitForTimeout(job.wait||1500);
 const api={p, shot:async(name,opts={})=>{await p.waitForTimeout(opts.wait||300); const o={path:`shots/${name}.png`}; if(opts.clip)o.clip=opts.clip; await p.screenshot(o); console.log('shot',name);},
   box:async(name,sel)=>{const el=typeof sel==='string'?p.locator(sel).first():sel; const bb=await el.boundingBox(); boxes[`${job.id}.${name}`]=bb; return bb;},
   scrollTo:async(sel,offset=0)=>{await p.locator(sel).first().evaluate((el,off)=>{const r=el.getBoundingClientRect(); let s=el.parentElement; while(s&&s!==document.body&&s!==document.documentElement){const oy=getComputedStyle(s).overflowY; if((oy==='auto'||oy==='scroll')&&s.scrollHeight>s.clientHeight+5){const sr=s.getBoundingClientRect(); s.scrollTop+=r.top-sr.top-off; return;} s=s.parentElement;} window.scrollTo(0,window.scrollY+r.top-off);},offset); await p.waitForTimeout(500);} };
 await job.run(api);
 fs.writeFileSync(boxesFile,JSON.stringify(boxes,null,1));
 await ctx.close();
}
await b.close();})().catch(e=>{console.error(e.stack);process.exit(1)});
