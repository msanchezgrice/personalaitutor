// Run with "node scripts/creative/brand.cjs" from an installed workspace.
// No network, user data, or live browser required.
const fs = require("node:fs");
const path = require("node:path");
const { chromium } = require("@playwright/test");
const root = path.resolve(__dirname, "../../apps/web/public");
const file = p => path.join(root, p);
const brand = p => file("assets/branding/" + p);
const data = (p, type) => "data:" + type + ";base64," + fs.readFileSync(file(p)).toString("base64");
const photo = name => data("assets/studio/" + name + "-1240.webp", "image/webp");
const logo = fs.readFileSync(brand("logo-mark.svg"), "utf8");
const reversed = logo.replace("#162BA5", "#91ABFF").replace("#2448F4", "white");
const css = `
@font-face {font-family:Body; font-weight:100 1000;src:url(${data("fonts/dm-sans.woff2","font/woff2")})}
@font-face {font-family:Display;font-weight:200 800;src:url(${data("fonts/bricolage-grotesque.woff2","font/woff2")})}
*{box-sizing:border-box}
html,body{margin:0;width:100%;height:100%;overflow:hidden}
body {font-family:Body;color:#13172b;background:#f5f7fe;}
img,svg{display:block;}
.word{display:flex;align-items:center;letter-spacing:-.035em;gap:.48em;font:730 34px Display;white-space:nowrap;}
.word svg{width:1.45em;height:1.45em;}
h1{font:720 96px/1 Display;letter-spacing:-.046em;margin:0;}
p{margin:0;}
.og {padding:62px 68px;}
.og h1{margin-top:88px;position:relative;z-index:1;}
.og p{font:550 30px/1.32 Body;letter-spacing:-.035em;margin-top:34px;color:#414964;}
.og img{position:absolute;bottom:-20px;right:14px;width:563px;}
.og b{font-weight:inherit;color:#2245e8}
.social {display:flex;justify-content:center;flex-direction:column;position:relative;}
.social img{position:absolute;bottom:-4%;height:98%;right:6%;}
.social h1 {font-size:21vh;z-index:1;}
.social p{font-size:6.6vh;letter-spacing:-.035em;color:#1932aa;font-weight:640;margin-top:4vh;z-index:1;}
.x{padding:0 0 2.8% 24%}
.x img{right:3%;}
.facebook{padding-left:14%;padding-bottom:1.2%}
.facebook h1{font-size:15.5vh;}
.facebook p{font-size:5.2vh;}
.facebook img{height:86%;right:2%;bottom:-2%}
.linkedin {padding-left:24%;}
.linkedin h1{font-size:25vh;}
.linkedin img{right:9%;height:115%;bottom:-19%;}
.linkedin .ribbon{position:absolute;left:-3%;bottom:8%;width:19%;height:31%;background:#2245e8;transform:skewY(-26deg)}
.linkedin p {font-size:9vh;margin-top:6vh}
`;
const word = `<div class="word">${logo}<span>My AI Skill Tutor</span></div>`;
const headline = "Find your<br>next job title.";
const art = `<img src="${photo("maya")}" alt="">`;
const og = `${word}<h1>Find your<br><b>next job title.</b></h1><p>Get four matches based on your<br>experience with a free Career Map.</p>${art}`;

function ico(files) {
  const table = Buffer.alloc(6 + files.length * 16);
  table.writeUInt16LE(1, 2);
  table.writeUInt16LE(files.length, 4);
  let offset = table.length;
  for (const [index, png] of files.entries()) {
    const start = 6 + index * 16;
    table[start] = png.readUInt32BE(16);
    table[start + 1] = png.readUInt32BE(20);
    table.writeUInt16LE(1, start + 4);
    table.writeUInt16LE(32, start + 6);
    table.writeUInt32LE(png.length, start + 8);
    table.writeUInt32LE(offset, start + 12);
    offset += png.length;
  }
  return Buffer.concat([table,...files]);
}

(async () => {
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage();
    // The ad renderer uses Satori, which cannot decode WebP. Prepare only
    // the four small derivatives it actually needs, using the campaign paper.
    const artDir = path.join(root, "../lib/og/art");
    fs.mkdirSync(artDir, { recursive: true });
    await page.setViewportSize({ width: 640, height: 660 });
    for (const name of ["maya", "lab", "ops", "marcus"]) {
      const markup = name === "marcus"
        ? `<div style="position:absolute;background:#ffbd17;inset:75px 30px 5px 30px;border-radius:50%"></div>
           <div style="position:absolute;background:#2245e8;left:0;top:255px;width:640px;height:90px;transform:rotate(-22deg)"></div>
           <div style="position:absolute;inset:20px 0 0;background:url(${photo("examples")}) 0 100% / 200% 200% no-repeat"></div>`
        : `<img src="${photo(name)}" style="width:100%;height:100%;object-fit:contain;object-position:center bottom">`;
      await page.setContent(`<!doctype html><style>${css}</style><body>${markup}</body>`);
      await page.screenshot({ path: path.join(artDir, name + ".jpg"), type: "jpeg", quality: 92 });
    }
    if (process.argv.includes("--art-only")) return;
    async function render(width, height, markup, className = "", style = "") {
      await page.setViewportSize({width,height});
      await page.setContent(`<!doctype html><style>${css}</style><body class="${className}" style="${style}">${markup}</body>`);
      await page.evaluate(async () => {
        await document.fonts.ready;
        await Promise.all([...document.images].map(i => i.decode()));
        for(const item of document.querySelectorAll("p,h1,.word")){
          const r = item.getBoundingClientRect();
          if(r.left < 0 || r.bottom > innerHeight || r.top < 0 || item.scrollWidth > (innerWidth - r.left) + 1) throw Error(item.textContent + " overflows");
        }
      });
      return page.screenshot({omitBackground:true});
    }

    const image = await render(1200,630,og,"og");
    fs.writeFileSync(brand("career-map-1200x630.png"), image);
    fs.writeFileSync(brand("og_image_light.png"), image);
    fs.writeFileSync(file("assets/social_media_banner.png"), image);
    for(const [name,cls,w,h] of [
      ["twitter_header_light.png","x",1500,500],
      ["linkedin_banner_light.png","linkedin",2256,382],
      ["facebook_cover_light.png","facebook",1640,720],
    ]) {
      const content = `<div class="ribbon"></div><h1>${cls==="linkedin"?"Find your next job title.":headline}</h1><p>Free Career Map at myaiskilltutor.com</p>${art}`;
      fs.writeFileSync(brand(name), await render(w,h,content,"social " + cls));
    }
    fs.writeFileSync(brand("brand_wordmark_logo.png"), await render(1060,165, word.replace('class="word"','class="word" style="font-size:100px"'), "", "background:transparent;display:grid;align-items:center"));
    fs.writeFileSync(brand("brand_brain_icon.svg"), logo);
    const icon = (size, ratio) => render(size,size,reversed.replace('viewBox=', `style="width:${ratio}%;transform:translate(-2%,5%)" viewBox=`), "", "display:grid;place-items:center;background:#2245e8;");
    for(const [name,size,ratio] of [
      ["icon-192.png",192,68],["icon-512.png",512,68],["apple-touch-icon.png",180,68],
      ["maskable.png",512,58],["brand_logo_icon.png",1024,62]
    ]) fs.writeFileSync(brand(name),await icon(size,ratio));
    const files = [];
    for(const size of [16,32,48]) files.push(await render(size,size,logo,"","background:transparent"));
    fs.writeFileSync(file("favicon.ico"), ico(files));
  } finally {
    await browser.close();
  }
})().catch(error=>{console.error(error);process.exitCode=1;});
