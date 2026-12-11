const L='http://localhost:6397', P='https://www.myaiskilltutor.com';
const DASH='[data-dashboard-settings-menu]{visibility:hidden!important}';
const RESUME=[
 'Maya Ortiz, Senior Marketing Manager',
 '\nKiteborne Games, 2018 - 2025',
 '\n- Planned 4 global game launches',
 '\n- Wrote player emails to 12M players',
 '\n- Grew a 90k-member Discord community',
 '\n- Ran paid campaigns on 6 ad networks'];
module.exports=[
{id:'mapform',url:P+'/map',run:async a=>{
  const ta=await a.box('ta','textarea'); await a.box('submit','button:has-text("Remap my résumé")');
  await a.shot('mapform_empty');
  await a.p.locator('textarea').first().click(); await a.shot('mapform_focus');
  const clip={x:ta.x-6,y:ta.y-6,width:ta.width+12,height:ta.height+12};
  let k=0; for(const line of RESUME){ const half=Math.ceil(line.length/2);
    await a.p.keyboard.type(line.slice(0,half)); await a.shot('mapform_t'+(k++),{clip});
    await a.p.keyboard.type(line.slice(half)); await a.shot('mapform_t'+(k++),{clip}); }
  await a.p.locator('button:has-text("Remap my résumé")').first().hover(); await a.shot('mapform_full');
}},
{id:'result',url:L+'/tour-capture/map',wait:3500,run:async a=>{
  await a.shot('result_top'); await a.box('title','h1');
  await a.scrollTo('h2:has-text("Your 4 matched job titles")',30);
  await a.box('count','text=About 3,549 US postings'); await a.box('li','a:has-text("LinkedIn") >> nth=0');
  await a.box('in','a:has-text("Indeed") >> nth=0'); await a.box('go','a:has-text("Google") >> nth=0');
  await a.shot('result_card');
  await a.p.locator('a:has-text("LinkedIn")').first().hover(); await a.shot('result_card_hover');
  await a.scrollTo('text=What counted from what you wrote',120); await a.box('counted','text=What counted from what you wrote'); await a.shot('result_counted');
}},
{id:'roles',url:P+'/roles',run:async a=>{ await a.box('lede','text=137 jobs and the 471 titles'); await a.shot('roles_top');
  await a.p.mouse.wheel(0,640); await a.p.waitForTimeout(600); await a.shot('roles_2');
  await a.p.mouse.wheel(0,900); await a.p.waitForTimeout(600); await a.shot('roles_3'); }},
{id:'role',url:P+'/roles/marketing-manager',run:async a=>{ await a.box('count','text=About 3,549 US postings'); await a.shot('role_top'); }},
{id:'teacher',url:P+'/careers-after/teacher',run:async a=>{ await a.shot('teacher_top'); }},
{id:'tools',url:P+'/tools',run:async a=>{ await a.shot('tools_top'); }},
{id:'mcp',url:P+'/mcp',run:async a=>{ await a.shot('mcp_top'); await a.scrollTo('text=Add it to your assistant',40); await a.shot('mcp_add'); }},
{id:'pricing',url:P+'/',run:async a=>{ await a.scrollTo('text=The map is free. Building the proof is one plan.',60); await a.box('paid','text=90-Day Career Switch >> nth=0'); await a.shot('pricing'); }},
{id:'home',url:P+'/',wait:3000,run:async a=>{ await a.shot('home_top'); }},
{id:'site',url:L+'/tour-capture/site',css:DASH,wait:2500,run:async a=>{
  for(const s of ['Plain','Ledger','Night','Signal']) await a.box('s_'+s,`[data-testid="site-style-${s.toLowerCase()}"]`);
  await a.shot('site_plain');
  for(const s of ['Ledger','Night','Signal']){ await a.p.locator(`[data-testid="site-style-${s.toLowerCase()}"]`).click(); await a.shot('site_'+s.toLowerCase(),{wait:900}); }
  await a.p.locator('[data-testid="site-style-plain"]').click(); await a.p.waitForTimeout(600);
  await a.scrollTo('text=Cover image',220); await a.box('gen','button:has-text("Generate") >> nth=0'); await a.shot('site_cover');
}},
{id:'sitegen',url:L+'/tour-capture/site',css:DASH,wait:2500,hang:['site-image'],run:async a=>{
  await a.scrollTo('text=Cover image',220); await a.p.locator('button:has-text("Generate")').first().click(); await a.shot('site_cover_drawing',{wait:900});
}},
{id:'public',url:L+'/tour-capture/public',wait:2000,run:async a=>{ await a.shot('public_top'); await a.box('title','text=Marketing Manager >> nth=0');
  await a.scrollTo('h2:has-text("Try my model")',60); await a.box('run','button:has-text("Run both")'); await a.box('tuned','text=Squad up. Season 4 drops Friday.'); await a.shot('public_model');
  await a.scrollTo('h2:has-text("Build log")',60); await a.shot('public_log'); }},
{id:'demo',url:P+'/u/demo',wait:2500,run:async a=>{ await a.shot('demo_top'); await a.scrollTo('text=Try the proof live',30); await a.shot('demo_tool'); }},
{id:'badge',url:P+'/verify/demo-ai-workflow-ops',run:async a=>{ await a.shot('badge_top'); }},
{id:'log',url:L+'/tour-capture/log',css:DASH,run:async a=>{ await a.shot('log_list'); }},
{id:'logedit',url:L+'/tour-capture/log?edit=1',css:DASH,run:async a=>{ await a.shot('log_edit'); }},
{id:'lesson',url:L+'/tour-capture/lesson',css:DASH,run:async a=>{ await a.shot('lesson_top'); await a.scrollTo('text=Then do it, with your tutor',60); await a.box('ask','text=Ask your tutor about this lesson'); await a.shot('lesson_tutor'); }},
{id:'course',url:L+'/tour-capture/course',css:DASH,run:async a=>{ await a.shot('course_top'); }},
];
