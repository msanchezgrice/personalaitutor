// node render.js <html> <out.mp4> <width> <height> <seconds> [fps=30] [startFrame=0] [extra query]
const { chromium } = require('playwright'); const { spawn } = require('child_process'); const path=require('path'); const fs=require('fs');
(async()=>{
  const [html,out,W,H,secs,fpsArg,q]=process.argv.slice(2); const fps=+(fpsArg||30); const total=Math.round(+secs*fps);
  const browser=await chromium.launch({args:['--font-render-hinting=none','--disable-lcd-text']});
  const page=await browser.newPage({viewport:{width:+W,height:+H},deviceScaleFactor:1});
  page.on('pageerror',e=>{console.error('PAGEERROR',e.message);process.exit(1)});
  await page.goto('file://'+path.resolve(html)+(q?('?'+q):''));
  await page.evaluate(()=>document.fonts.ready); await page.waitForFunction(()=>window.READY===true,null,{timeout:30000});
  const tmp=out.replace(/\.mp4$/,'.tmp.mp4');
  const ff=spawn('ffmpeg',['-v','error','-y','-f','image2pipe','-c:v','mjpeg','-framerate',String(fps),'-i','-','-vf','format=yuv420p','-c:v','libx264','-preset','medium','-crf','15','-pix_fmt','yuv420p','-movflags','+faststart',tmp],{stdio:['pipe','inherit','inherit']});
  const t0=Date.now();
  for(let i=0;i<total;i++){ await page.evaluate(f=>window.frame(f),i); const buf=await page.screenshot({type:'jpeg',quality:95}); if(!ff.stdin.write(buf)) await new Promise(r=>ff.stdin.once('drain',r)); }
  ff.stdin.end(); await new Promise(r=>ff.on('close',r)); fs.renameSync(tmp,out); await browser.close();
  console.log(out,total,'frames',((Date.now()-t0)/1000).toFixed(1)+'s');
})();
