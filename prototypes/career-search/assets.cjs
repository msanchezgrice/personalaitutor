// Build one static client bundle and server-render the same landing markup.
// Only repository source runs at build time, never user or listing data.
const fs=require("node:fs"),path=require("node:path"),vm=require("node:vm");
const read=name=>fs.readFileSync(path.join(__dirname,name),"utf8")
const out=path.resolve(__dirname,"../../apps/web/public/career-studio")
fs.mkdirSync(out,{recursive:true})
const write=(name,source)=>{
 const target=path.join(out,name)
 if(!fs.existsSync(target)||fs.readFileSync(target,"utf8")!==source)fs.writeFileSync(target,source)
}
const [frame,pdf,base]=read("web/shell.html").split("<script>")
const styles=["coverage","look","app","flow","quick"].map(n=>read('web/'+n+'.css')).join("\n")
write('studio.css',frame.split('<style>')[1].split('</style>')[0].replace("/*JOB_CSS*/",()=>styles))
const logic=base+'\n'+read("web/engine.js")+"\nconst DB="+JSON.stringify({...JSON.parse(read("data/map.json")),atlas:JSON.parse(read("data/atlas.json"))}).replaceAll("<","\\u003c")+";\n"+
 ["intake","application","pdf","flow","quick"].map(n=>read('web/'+n+'.js')).join("\n")
const html=vm.runInNewContext(logic+'\nhead()+landing()+foot()', {document:{addEventListener(){}}})
const body=frame.split('<body>')[1].replace('<div id="stage"></div>',()=>'<div id="stage" data-step="landing">'+html+'</div>')
write("intro.html",body)
const quick=vm.runInNewContext(logic+'\ns.quick=true;s.step="quickHome";head()+quickHome()+foot()', {document:{addEventListener(){}}})
write("apply.html",frame.split('<body>')[1].replace('<div id="stage"></div>',()=>'<div id="stage" data-step="quickHome">'+quick+'</div>'))
const paste=vm.runInNewContext(logic+'\ns.quick=true;s.step="quickHome";head()+quickHome()+foot()', {document:{addEventListener(){}},location:{search:"?utm_content=paste_job"},URLSearchParams})
write("apply-paste.html",frame.split('<body>')[1].replace('<div id="stage"></div>',()=>'<div id="stage" data-step="quickHome">'+paste+'</div>'))
const titles=vm.runInNewContext(logic+'\ns.quick=true;s.step="quickHome";head()+quickHome()+foot()', {document:{addEventListener(){}},location:{search:"?utm_content=next_title"},URLSearchParams})
write("apply-title.html",frame.split('<body>')[1].replace('<div id="stage"></div>',()=>'<div id="stage" data-step="quickHome">'+titles+'</div>'))
const quiz=vm.runInNewContext(logic+'\ns.quick=true;s.step="quickHome";head()+quickHome()+foot()', {document:{addEventListener(){}},location:{search:"?utm_content=career_quiz"},URLSearchParams})
write("apply-quiz.html",frame.split('<body>')[1].replace('<div id="stage"></div>',()=>'<div id="stage" data-step="quickHome">'+quiz+'</div>'))
const bundle=(logic+"\n"+read("web/events.js")).replaceAll("document.addEventListener(","listen(")
write("studio.js",pdf.split("</script>")[0]+'\n;window.startJobStudio=function(signal){\n"use strict";\nconst listen=(name,cb)=>document.addEventListener(name,cb,{signal});\n'+bundle+'\n};')
