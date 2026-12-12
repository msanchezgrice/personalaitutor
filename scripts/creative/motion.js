// Clocked canvas composition, rendered by films.cjs. Coordinates use a 1600x900
// stage for the full film and 900x1600 / 900x1125 for Reels and feed.
async function initFilm({encoded,width,height,key,fps,seq}){
  const images={};
  await Promise.all(Object.entries(encoded).map(async ([id,src])=>{
    const image=new Image();image.src=src;await image.decode();images[id]=image;
  }));
  await Promise.all([document.fonts.load("730 100px Display"),document.fonts.load("620 40px Body")]);
  const canvas=document.querySelector("canvas");
  const c=canvas.getContext("2d",{alpha:false}), W=width>height?1600:900,H=height/width*W;
  const ink="#13172b",cobalt="#2245e8",deep="#1932aa",paper="#f5f7fe",sky="#e2e9ff",gold="#ffbd17",muted="#4a5268";
  const clamp=(v)=>Math.min(1,Math.max(0,v)), ease=v=>1-(1-clamp(v))**4;
  const smooth=v=>clamp(v)**2*(3-2*clamp(v));
  const mix=(a,b,s)=>a+(b-a)*s;
  const rect=(x,y,w,h,r,color)=>{
    c.beginPath();c.roundRect(x,y,w,h,r);
    if(color){c.fillStyle=color;c.fill()}
  };
  const disk=(x,y,r,fill)=>{c.fillStyle=fill;c.beginPath();c.arc(x,y,r,0,Math.PI*2);c.fill()};
  function type(value,x,y,size,color=ink,face="Display",weight=715,max=W-x,align="left"){
    c.save();
    c.font=weight+" "+size+"px "+face;
    c.letterSpacing=-size*(face==="Display"?.04:.017)+"px";
    const fit=Math.min(1,max/c.measureText(value).width);
    if(fit<1){c.font=weight+" "+size*fit+"px "+face;c.letterSpacing=-size*fit*(face==="Display"?.04:.017)+"px"}
    c.textBaseline="alphabetic";c.textAlign=align;c.fillStyle=color;
    c.fillText(value,x,y);
    c.restore();
  }
  function mark(x,y,size=38,reverse=false){
    c.drawImage(images[reverse?"reverse":"logo"],x,y-size*1.1,size*1.47,size*1.47);
    type("My AI Skill Tutor",x+size*1.95,y,size,reverse?"white":ink,"Display",730);
  }
  function lockup(label,dark=false){
    mark(74,81,34,dark);
    type(label,W-74,81,26,dark?"white":deep,"Body",640,650,"right");
  }
  let t=0,progress=0,appear=1;
  function lines(parts,x,y,size,gap,w,accent=1,color=ink,accentColor=cobalt){
    parts.forEach((v,i)=>{
      const u=ease((t-i*.07)/.38);
      c.save();c.globalAlpha*=u;
      type(v,x,y+i*gap+(1-u)*32,size,i===accent?accentColor:color,"Display",735,w);
      c.restore();
    });
  }
  function photo(name,x,bottom,width){
    const img=images["photo-"+name],h=width*(img.height/img.width);
    const shift=1-ease((t+.025)/.64);
    c.drawImage(img,x+shift*36,bottom-h+70*shift,width,h);
  }
  function bar(text,sub=""){
    c.fillStyle=ink;c.fillRect(0,754,1600,146);
    c.fillStyle=gold;c.fillRect(0,754,15,146);
    c.fillRect(0,754,W*progress,5);
    type(text,73,839+(1-appear)*14,48,"white","Display",685,sub?965:1440);
    if(sub)type(sub,1528,837,25,"#dbe3ff","Body",560,462,"right");
  }
  function cursor(x,y,click,arrival=0){
    const enter=smooth((t-arrival)/.78);
    if(t<arrival)return;
    c.save();c.translate(x+130*(1-enter),y+63*(1-enter));
    c.globalAlpha*=enter;
    const dt=t-click;
    if(dt>=0&&dt<.5){
      c.save();c.globalAlpha*=1-clamp(dt*2);c.strokeStyle=gold;c.lineWidth=6;c.beginPath();c.arc(0,0,9+50*ease(dt*2),0,2*Math.PI);c.stroke();c.restore();
    }
    const s=1-Math.max(0,1-Math.abs(dt)*7)*.18;
    c.scale(s,s);c.shadowColor="#13172b40";c.shadowBlur=4;c.shadowOffsetY=4;
    c.lineWidth=3;c.strokeStyle="white";c.lineJoin="round";c.fillStyle=ink;
    c.beginPath();c.moveTo(0,0);c.lineTo(3,39);c.lineTo(13,30);c.lineTo(21,47);c.lineTo(29,43);c.lineTo(21,27);c.lineTo(36,25);c.closePath();c.fill();c.stroke();c.restore();
  }
  function panel(name,view,box,pointer=null,overlay=null){
    // One uniform print scale per capture, even when the composition is cropped.
    const [x,y,w,h]=box, [sx,sy,sw]=view, sh=sw*h/w;
    const image=images[name], factor=1.5;
    const dx=x,dy=y+(1-appear)*26;
    c.save();c.shadowColor="#1932aa24";c.shadowBlur=45;c.shadowOffsetY=20;rect(dx,dy,w,h,23,"white");c.restore();
    c.save();rect(dx,dy,w,h,23);c.clip();
    c.drawImage(image,sx*factor,sy*factor,sw*factor,sh*factor,dx,dy,w,h);
    const px=a=>dx+(a-sx)*w/sw,py=b=>dy+(b-sy)*w/sw;
    if(overlay)overlay(px,py,w/sw);
    c.restore();c.save();rect(dx,dy,w,h,23);c.strokeStyle="#13172b24";c.lineWidth=1.4;c.stroke();c.restore();
    if(pointer)cursor(px(pointer[0]),py(pointer[1]),pointer[2],pointer[3]);
  }
  function wipe(time){
    if(time<0||time>.34)return;
    c.save();
    c.translate(mix(-620,W+30,smooth(time/.34)),0);c.transform(1,0,-.24,1,0,0);
    c.fillStyle=cobalt;c.fillRect(-40,0,280,H);
    c.fillStyle=gold;c.fillRect(240,0,45,H);c.restore();
  }
  function underline(x,y,width,delay){
    const a=smooth((t-delay)/.62);
    if(!a)return;
    c.save();c.beginPath();c.moveTo(x,y);
    c.quadraticCurveTo(x+width*.5*a,y-12*a,x+width*a,y-10*a+11*a*a);
    c.lineWidth=12;c.lineCap="round";c.strokeStyle=gold;c.stroke();c.restore();
  }
  function landscape(id){
    const screen=[110,123,1380,594];
    switch(id){
      case "hook":
        mark(82,108,40);
        photo("maya",839,930,747);
        lines(["What do","employers call","your job now?"],78,339,121,132,755,2);
        underline(85,657,650,1.36);
        type("A free Career Map",83,779,38,muted,"Body",570);break;
      case "paste":{
        lockup("Free Career Map");
        const zoom=smooth((t-.35)/1.12);
        const view=[mix(0,80,zoom),mix(45,363,zoom),mix(1440,670,zoom)];
        panel("home",view,screen,[600,571,4.9,3.86],(px,py,k)=>{
          const reveal=clamp((t-1.52)/2.16);
          if(reveal<=0)return;
          c.save();rect(px(125),py(449),556*k,87*k,0);c.clip();
          c.fillStyle="white";c.fillRect(px(131),py(453),546*k,86*k);
          const rows=[[459,535],[483,255]];
          rows.forEach(([y,w],i)=>{
            const len=Math.floor(w*clamp((reveal-i*.666)/(i?.334:.666)));
            if(len>0)c.drawImage(images.typed,133*1.5,y*1.5,len*1.5,24*1.5,px(133),py(y),len*k,24*k);
          });c.restore();
        });
        bar("Start with your résumé.","No account needed");break;
      }
      case "titles":
        lockup("Maya’s map  /  Fictional example");
        if(t<2.35)panel("map",[92,102,1040],screen);
        else panel("route",[78,86,1179],[106,145,1388,541]);
        bar("See four job titles that fit your work.","Free Career Map");break;
      case "counts":
        lockup("Maya’s map  /  Fictional example");
        panel("roles",[113,86,795],screen,null,(px,py,k)=>{
          const length=ease((t-.65)/.77);
          if(length)c.fillStyle="#ffbd1740",c.fillRect(px(161),py(226),length*642*k,27*k);
        });
        bar("US postings in the past 30 days.","Check date shown with each count");break;
      case "search":
        lockup("Maya’s map  /  Fictional example");
        panel("roles",[123,88,771],screen,[219,341,2.84,1.55]);
        bar("Search LinkedIn, Indeed and Google.");break;
      case "proof":
        c.fillStyle=cobalt;c.fillRect(0,0,W,H);lockup("90-Day Career Switch",true);
        disk(1272,448,196*ease(t/.56),gold);
        lines(["Then build","the proof."],94,427,162,163,1020,5,"white");break;
      case "price":
        c.fillStyle=cobalt;c.fillRect(0,0,W,H);lockup("90-Day Career Switch",true);
        lines(["90 days.","$99 once."],84,402,172,186,935,1,"white",gold);
        type("One payment for the full program.",90,720,39,"white","Body",550);
        photo("ops",966,947,615);break;
      case "site":
        lockup("Example portfolio  /  Maya Ortiz");
        if(t<2.63)panel("profile",[99,0,1160],screen);
        else if(t<3.85)panel("work",[102,53,1150],screen,[595,218,3.77,2.74]);
        else panel("open-work",[102,53,1150],screen);
        bar("Your own portfolio site.","yourname.myaiskilltutor.app");break;
      case "style":
        lockup("Website builder");
        panel(t<1.19?"builder":t<2.42?"signal":"phone-preview",[302,264,1104],[112,116,1376,613],t<1.63?[587,685,1.14,.08]:[1321,282,2.38,1.56]);
        bar("Pick a style. Preview your page.");break;
      case "tool":
        lockup("Interactive project  /  Fictional example");
        panel(t<1.91?"tool":"risk",[154,298,1030],screen,[486,498,1.86,.77]);
        bar("Give visitors a tool they can try.");break;
      case "badge":
        lockup("Demo credential  /  Jordan Ellis");
        panel("badge",[136,132,1060],screen);
        bar("Share a badge anyone can check.");break;
      case "voice":
        lockup("Voice model  /  Fictional example");
        if(t<3.2)panel("voice",[44,122,1098],screen);
        else panel("voice",[91,281,627],screen);
        bar("Compare the same prompt side by side.","Voice model · tuned in context");break;
      case "learn":
        lockup("Your portfolio and course");
        if(t<2.4)panel("work",[110,448,1150],screen);
        else if(t<4.2)panel("course",[284,92,1140],screen);
        else panel("lesson",[366,112,1005],screen);
        bar("Keep a build log. Learn with a tutor.");break;
      case "secret":
        lockup("Example portfolio  /  Maya Ortiz");
        panel("profile",[99,0,1160],screen,null,(px,py,k)=>{
          if(t>1.3){c.fillStyle="#ffbd1755";c.fillRect(px(156),py(163),324*k*ease((t-1.3)/.72),37*k)}
        });
        bar("Show your new title.","Your Career Map stays separate");break;
      case "close":
        mark(82,108,40);photo("maya",842,922,733);
        lines(["Get your free","Career Map."],80,363,119,130,742,1);
        rect(82,609,700,105,21,cobalt);type("myaiskilltutor.com/map",432,677,50,"white","Body",650,638,"center");
        break;
    }
  }
  function vertical(id){
    const top=193;
    mark(69,top+44,43);
    if(id==="hook"||id==="close"||id==="secret"){
      const parts={hook:["What do","employers call","your job now?"],secret:["Show your","new title.","Keep your map","separate."],close:["Get your free","Career Map."]}[id];
      lines(parts,64,409,id==="secret"?98:112,113,776,id==="hook"?2:1);
      if(id==="close"){
        rect(68,612,752,102,16,cobalt);type("myaiskilltutor.com/map",444,680,50,"white","Body",660,680,"center");
      }
      photo(id==="secret"?"ops":"maya",68,1570,765);
      return;
    }
    const params={
      paste:["mobile","Start with a résumé.","Free · No account needed",0,60,430],
      titles:["phone-map","See four job matches.","Fictional example",0,116,450],
      counts:["phone-search","See posting counts.","Dated US postings · Last 30 days",0,269,450],
      search:["phone-search","Start your search.","LinkedIn, Indeed and Google",0,281,450],
    }[id];
    const [name,title,sub,x,y,w]=params;
    type(title,66,370,82,ink,"Display",725,780);
    type(sub,70,447,38,deep,"Body",600,756);
    panel(name,[x,y,w],[70,527,760,id==="titles"?640:id==="counts"?564:756],id==="paste"?[330,428,4.7,3.3]:id==="search"?[174,543,2.8,1.5]:null,(px,py,k)=>{
      if(id==="counts"&&t>1){c.fillStyle="#ffbd174a";c.fillRect(px(40),py(389),k*370*ease((t-1)/.65),k*50)}
    });
    type("myaiskilltutor.com/map",72,1383,39,ink,"Body",600);
  }
  function lab(id) {
    // Feed and story share a central text-safe rectangle.
    const y=height>1500?183:0;
    c.save();c.translate(0,y);
    if(id==="lab-offer"){
      c.fillStyle=cobalt;c.fillRect(0,-y,W,H);mark(68,109,40,true);
      lines(["Train your","own model."],64,323,130,123,775,1,"white",gold);
      type("90-Day Career Switch",67,611,66,"white","Display",690,772);
      type("$99 once",66,737,100,"white","Display",750,774);
      type("Model Lab included",70,811,45,"white","Body",540);
      underline(70,760,373,.95);
      rect(65,909,753,101,18,"white");type("myaiskilltutor.com",440,978,52,deep,"Body",675,675,"center");
      c.restore();return;
    }
    mark(68,108,40);type("Model Lab",830,108,34,deep,"Body",650,257,"right");
    const hooks={interview:["“Have you ever","fine-tuned","a model?”"],compare:["One prompt.","Two models."],steps:["Fine-tune AI","in three steps."]};
    if(hooks[id]){
      const three=id==="interview";
      lines(hooks[id],65,286,three?103:113,105,779,1);
      photo("lab",three?158:138,1116,three?566:660);
      if(height>1500){c.fillStyle=paper;c.fillRect(0,1115,W,330)}
      c.restore();return;
    }
    if(id==="base"||id==="both"){
      type("Illustrative example",67,245,36,deep,"Body",660);
      lines(["Write a launch","email subject."],62,365,93,98,780,4);
      for(const [n,label,line] of [[0,"Base model","Exciting update coming soon!"],[1,"Tuned model","Squad up. Season 4 drops Friday."]]){
        if(n&&id==="base")break;
        const v=n?ease(t/.45):1;
        const by=550+n*219+40*(1-v);
        rect(64,by,772,194,22,n?cobalt:"white");
        type(label,101,by+63,34,n?"#dce5ff":muted,"Body",630);
        c.save();rect(77,by+78,736*(!n&&id==="both"?1:ease((t-.14)/.78)),98,0);c.clip();
        type(line,99,by+139,51,n?"white":ink,"Display",680,702);c.restore();
      }
      c.restore();return;
    }
    const data={
      "lab-input":["Use your own","writing.","Start with five or more samples.","lab",[286,92,862]],
      "lab-run":["Bring the results","to an interview.","Inspect the run and test its output.","runs",[285,84,795]],
      first:["1. Add samples.","","Use writing you have permission to share.","lab",[286,92,862]],
      second:["2. Train the","model.","Fine-tune a LoRA adapter.","train",[299,103,881]],
      third:["3. Compare","the results.","Test both models on the same prompt.","runs",[286,332,831]]
    }[id];
    const [a,b,sub,image,view]=data;
    lines([a,b],61,305,100,106,770,1);
    type(sub,67,b?508:435,41,muted,"Body",580,766);
    panel(image,view,[63,b?572:511,774,b?392:455]);
    type("Example workspace",66,1033,31,deep,"Body",620);
    c.fillStyle=cobalt;c.fillRect(66,1073,765*progress,6);
    c.restore();
  }
  window.drawFilmFrame=frame=>{
    const s=seq.shots.find(u=>u.start<=frame&&frame<u.end);
    t=(frame-s.start)/fps;progress=(frame-s.start)/(s.end-s.start);appear=ease(t/.42);
    c.setTransform(width/W,0,0,width/W,0,0);
    c.fillStyle=paper;c.fillRect(0,0,W,H);
    c.imageSmoothingEnabled=true;c.imageSmoothingQuality="high";
    if(key==="tour")landscape(s.id);
    else if(key==="vertical")vertical(s.id);
    else lab(s.id);
    if(["paste","proof","site","close","lab-offer","first","lab-input","base"].includes(s.id))wipe(t);
    return canvas.toDataURL("image/jpeg",.957).split(",")[1];
  };
}
