// Collect the product screens for the tour. Use only the temporary scenes
// built from the fictional marketing track. Refuse non-loopback servers.
const { chromium } = require("@playwright/test");
const fs = require("node:fs");
const path = require("node:path");
const base = process.env.CAPTURE_URL || "http://localhost:6418";
if (new URL(base).hostname !== "localhost") throw Error("Local development only");
const dest = path.resolve(process.env.CREATIVE_DIR || "tmp/creative", "shots");
fs.mkdirSync(dest,{recursive:true});
const include = process.argv.slice(2);
(async()=>{
  const browser = await chromium.launch();
  const context = await browser.newContext({
    viewport:{width:1440,height:928}, deviceScaleFactor:1.5,
    extraHTTPHeaders:{"Sec-GPC":"1","accept":"*/*"},reducedMotion:"reduce"
  });
  await context.route("**/*", route=>{
    const req=route.request(), u=new URL(req.url());
    if((!["data:","blob:"].includes(u.protocol)&& u.origin !== base) || u.pathname === "/gemini-runtime.js" || !["HEAD","GET"].includes(req.method()))return route.abort();
    return route.continue();
  });
  const p=await context.newPage();
  p.setDefaultTimeout(12_000);
  const go=async(url,width=1440,height=928)=>{
    await p.setViewportSize({width,height});
    const response=await p.goto(base+url+(url.includes("?")?"&":"?")+"pb_traffic_type=qa",{waitUntil:"domcontentloaded",timeout:90_000});
    if(!response?.ok()) throw Error("page "+url+" unavailable");
    if(url.startsWith("/capture/")&&!url.match(/^\/capture\/(public|map)/)){
      await p.evaluate(async url=>{
        await Promise.all(["/styles.css","/fonts/fa/css/all.min.css"].map(href=>new Promise((resolve,reject)=>{
          const l=document.createElement("link"); l.rel="stylesheet";l.href=href;l.onload=resolve;l.onerror=reject;document.head.append(l);
        })));
        for(const tag of [document.documentElement,document.body])tag.dataset.path=url.replace("/capture/","/dashboard/").split("?")[0];
      },url);
    }

    await p.waitForFunction(()=>document.body.innerText.trim().length>40);
    await p.evaluate(()=>document.fonts.ready);
    await p.waitForTimeout(550);
    await p.evaluate(()=>document.querySelector("nextjs-portal")?.remove());
  };
  const shot=async(name,selector=null,top=70)=>{
    if(selector){
      const el=p.locator(selector).first();
      await el.waitFor({state:"visible"});
      await el.evaluate((el,offset)=>{
        el.scrollIntoView({block:"start",behavior:"instant"});
        let node=el.parentElement;
        while(node&&node!==document.body&&node.scrollHeight<=node.clientHeight)node=node.parentElement;
        const s=(node&&node!==document.body&&node.scrollTop>0)?node:document.scrollingElement;
        s.scrollTop+=el.getBoundingClientRect().top-offset;
      },top);
    }
    await p.evaluate(()=>Promise.all([...document.images].filter(i=>!i.loading||i.loading!=="lazy"||i.getBoundingClientRect().top<innerHeight).map(i=>i.decode().catch(()=>{}))));
    await p.waitForTimeout(170);
    const info=await p.evaluate(()=>Object.fromEntries([...document.querySelectorAll("[data-testid],h1,h2,h3,button,#hero-background,summary")].map(el=>{
      const {x,y,width:w,height:h}=el.getBoundingClientRect();
      if(w<=0||y>=innerHeight||y+h<0)return null;
      return [el.getAttribute("data-testid")||el.id||el.innerText.slice(0,45),{x,y,w,h}];
    }).filter(Boolean)));
    fs.writeFileSync(path.join(dest,name+".json"),JSON.stringify(info,null,2));
    await p.screenshot({path:path.join(dest,name+".png"),animations:"disabled",caret:"hide"});
    console.log(name, Object.keys(info).slice(0,9).join(" / ").slice(0,145));
  };
  const capture=async(key,run)=>{
    if(include.length&&!include.includes(key))return;
    try{await run()}catch(err){console.error("FAILED",key,err.message.slice(0,180));process.exitCode=1}
  };
  try{
    await capture("home",async()=>{
      await go("/",1440,800);await shot("home");
      const message="I managed game launches, planned email campaigns and grew an online community.";
      await p.locator("#hero-background").fill(message);await shot("typed");
      await go("/",430,864);await p.locator("#hero-background").fill(message);await shot("mobile");
    });
    await capture("map",async()=>{
      await go("/capture/map",1330,870);await shot("map");
      await shot("route",'[aria-label="Your route"]',100);
      await shot("roles",'[data-testid="career-map-primary-card"]',105);
      await shot("search",'[data-testid="role-search"]',392);
      await shot("translate",'#career-map-translations',104);
      await go("/capture/map",450,890);await shot("phone-map");
      await shot("phone-search",'[data-testid="role-search"]',490);
    });
    await capture("public",async()=>{
      await go("/u/maya-ortiz",1360,900);await shot("profile");
      await shot("work",'#proof-site-built',80);
      await p.getByTestId("sample-work").first().locator("summary").click();await shot("open-work","#proof-site-built",80);
      await go("/u/demo",1340,920);await shot("demo");
      console.log("demo", await p.locator("h2").allInnerTexts());
      await shot("tool", "text=Try the proof live",80);
      const tab=p.getByTestId("proof-tool-tab-risk-review-auditor");
      await tab.click();
      await shot("risk", "text=Try the proof live",80);
      console.log("tool selected",await tab.getAttribute("aria-pressed"),await tab.getAttribute("aria-selected"));
    });
    await capture("builder",async()=>{
      await go("/capture/site?style=plain");await shot("builder");
      const theme=p.getByTestId("site-style-signal");
      await theme.click({position:{x:8,y:8}});await p.waitForTimeout(550);await shot("signal");
      console.log("design",await theme.getAttribute("data-selected"));
      await p.getByTestId("website-device-mobile").click();await shot("phone-preview");
    });
    await capture("voice",async()=>{
      await go("/capture/public?accent=blue",1200,800);await shot("voice",'[data-testid="profile-voice-model"]',90);
    });
    await capture("lab",async()=>{
      await go("/capture/lab");await shot("lab");await shot("train","#lab-train",128);await shot("runs","#lab-runs",128);
      console.log("lab",await p.locator("h3").allInnerTexts());
    });
    await capture("learning",async()=>{
      for(const scene of ["lesson","course","log"]){
        await go("/capture/"+scene);await shot(scene);
        if(scene==="lesson")await shot("example","#course-example",160);
      }
    });
    await capture("badge",async()=>{await go("/verify/demo-ai-workflow-ops",1330,900);await shot("badge");});
  }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
