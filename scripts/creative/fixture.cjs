// Temporary video scene builder. Written to disk only for localhost captures.
// Never overwrite or remove pages outside this generator's ownership.
const fs=require("node:fs");
const root='apps/web/app/capture';
const folder='thoughts/shared/video/2026-12-10-feature-tour/capture/';
const read=f=>fs.readFileSync(f,"utf8");
const marker='// Local studio capture only. Remove before committing.\n';
const scenes=['map','[scene]'];
if(process.argv.includes('--clean')){
  for (const f of scenes) {
    const target=root+'/'+f+'/page.tsx';
    if(!fs.existsSync(target))continue;
    if(!read(target).startsWith(marker))throw Error('Not a studio capture: '+target);
    fs.unlinkSync(target);
    if(!fs.readdirSync(root+'/'+f).length)fs.rmdirSync(root+'/'+f);
  }
  if(fs.existsSync(root) && !fs.readdirSync(root).length)fs.rmdirSync(root);
  process.exit(0);
}
if(process.env.NODE_ENV==='production'||fs.existsSync(root))throw Error('Use a separate, clean development checkout.');

for(const f of ['map','[scene]']) fs.mkdirSync(root+'/'+f,{recursive:true});
fs.writeFileSync(root+'/map/page.tsx',marker+read(folder+'harness-map-page.tsx.txt'),{flag:'wx'});
const home=read("apps/web/app/dashboard/page.tsx");
const hero=home.slice(home.indexOf('          <section data-dashboard-home-hero'),home.indexOf('          {homeCards ?')).replaceAll(" as Route","");
const s=read(folder+'harness-scene-page.tsx.txt')
.replaceAll('fontClassName=""','').replaceAll('Marketing Manager','Product Marketing Manager').replaceAll('q.accent || "green"','q.accent || "blue"')
.replace('if (scene === "course") {',`if(scene==="home"){
 const activeProject={title:"Turn a launch brief into a campaign"};
 const topRecommendation={title:"Writing product copy"};
 const continuationText="Next up · Compare your email drafts with the original brief";
 return <DashboardShell activeTab="home" headerTitle="Good morning, Maya" headerSubtitle="Your learning plan and projects" initialUser={USER}>
 <div className="relative p-10 max-w-6xl mx-auto w-full pb-24"><div data-dashboard-home-content="1">${hero}</div></div></DashboardShell>
 }
 if (scene === "course") {`)
.replace('import { notFound }','import Link from "next/link";\nimport { notFound }');
fs.writeFileSync(root+'/[scene]/page.tsx',marker+s,{flag:'wx'});
