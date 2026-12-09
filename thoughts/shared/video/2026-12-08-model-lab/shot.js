// node shot.js <html> <width> <height> <outPrefix> <frame,frame,...> [query]
const { chromium } = require('playwright'); const path=require('path');
(async()=>{ const [html,W,H,pre,list,q]=process.argv.slice(2); const browser=await chromium.launch({args:['--font-render-hinting=none','--disable-lcd-text']});
  const page=await browser.newPage({viewport:{width:+W,height:+H},deviceScaleFactor:1}); page.on('pageerror',e=>{console.error('PAGEERROR',e.message);process.exit(1)});
  await page.goto('file://'+path.resolve(html)+(q?('?'+q):'')); await page.evaluate(()=>document.fonts.ready); await page.waitForFunction(()=>window.READY===true);
  for(const f of list.split(',')){ await page.evaluate(n=>window.frame(n),+f); await page.screenshot({path:`${pre}-${String(f).padStart(4,'0')}.png`}); }
  await browser.close(); })();
