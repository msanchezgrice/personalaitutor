import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import React from "react";
import { expect, test, vi } from "vitest";
import { ImageResponse } from "../../apps/web/node_modules/next/og.js";
import { loadCareerMapOgFonts } from "@/components/career-map/og-image";
import { CampaignPrint, type PrintCopy } from "@/lib/og/campaign-print";
import { modelLabPrints } from "@/lib/ad-creatives";
import { AD_LANDINGS } from "@/lib/ad-landings";
import { GET as renderAd } from "@/app/api/og/ad/[id]/route";

vi.stubGlobal("React", React);

const sizes = { square: 1080, feed: 1350, story: 1920 };
const free = { category:"Free Career Map", cta:"Get my free map", note:"No sign-up needed", fine:"Paste your résumé or describe your last job. Get four matches and see which skills carry over." };
const copy: Record<string,PrintCopy> = {
  "career-map-c": { ...free, art:"maya", heading:["Find your", "next job title."], label:"Free Career Map",points:["One résumé. Four matches."],text:"See the titles US employers use for work like yours.",fine:"Compare the skills you already have, what to learn next and where to apply." },
  "career-map-a": { ...free, art:"ops", heading:["Ran a team?", "Start with that."], label:"Example",points:["“I planned shifts and coached new hires.”"],text:"Describe your work in your own words." },
  "career-map-b": { ...free, art:"lab", heading:["What would you", "search for next?"],label:"Your starting point",points:["The work you already do."],text:"Translate your experience into job titles you can look up." },
  "next-project": { ...free, art:"marcus", heading:["Pick a job title.", "Build a project."],label:"Your next move",points:["Start with a free map."],text:"Then choose a skill to practice.",fine:"The map is free. Guided courses and portfolio tools are available with a paid plan." },
  "experience": { ...free, art:"ops", heading:["Years in retail?", "Count that in."], label:"Example",points:["Store Manager"],text:"Scheduling and team training are skills worth mapping." },
  "positioning": { ...free, art:"maya", heading:["Same experience.", "A different title."],label:"Career planning",points:["Search with new words."],text:"Try a job title that fits what you do." },
  "practice": { ...free, art:"lab", heading:["Which AI skill", "should I learn?"],label:"Career planning",points:["Start with a role."],text:"See what you know and what to practice next." },
  "show-work": { ...free, art:"ops", heading:["Show how", "you use AI."],label:"Portfolio",points:["A project tells a story."],text:"Start with a role. Build toward a project you can explain.",fine:"Your Career Map is free. Personal tutoring and the portfolio builder are on paid plans." },
  "job-goal": { ...free, art:"marcus", heading:["A course for", "the job you want."],label:"Personal AI tutor",points:["What would you like to build?"],text:"Find your job title first.",fine:"The Career Map is free. Choose a paid plan for a personal course and guided projects." },
};

const publicDir = path.resolve(__dirname, "../../apps/web/public/ads/2026-12");
const out = path.resolve(__dirname, "../../tmp/campaign");
test("export career, portfolio and Model Lab placements", async () => {
  const fonts = await loadCareerMapOgFonts();
  expect(fonts).toHaveLength(2);
  mkdirSync(out, {recursive:true});
  mkdirSync(publicDir, {recursive:true});
  async function save(name: string, res: Response, height: number, alias?: string) {
    expect(res.status).toBe(200);
    const data = Buffer.from(await res.arrayBuffer());
    expect(data.readUInt32BE(16)).toBe(1080);
    expect(data.readUInt32BE(20)).toBe(height);
    writeFileSync(path.join(out,name+".png"),data);
    if (alias) writeFileSync(path.join(publicDir,alias+".png"),data);
  }
  for (const [name, variant] of Object.entries(copy)) {
    for (const format of Object.keys(sizes) as (keyof typeof sizes)[]) {
      const height = sizes[format];
      await save(`${name}-${format}`,new ImageResponse(React.createElement(CampaignPrint,{ format, copy: variant }), { width:1080,height,fonts }),height,format==="feed"&&name.startsWith("career-map-")?name:undefined);
    }
  }
  const aliases:Record<string,string> = { interview:"train-own-model-a-4x5", base_vs_yours:"train-own-model-b-4x5", three_steps:"train-own-model-c-9x16" };
  for (const id of Object.keys(modelLabPrints)) {
    const landing = AD_LANDINGS.find(item=>item.id===id)!;
    await save(id+"-"+landing.adFormat, await renderAd(new Request(`http://localhost/api/og/ad/${id}`), {params:Promise.resolve({id})}),sizes[landing.adFormat],aliases[id]);
  }
},120000);
