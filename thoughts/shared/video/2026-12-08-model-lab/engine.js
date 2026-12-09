// Tiny deterministic animation helpers. Every frame is a pure function of t.
const clamp=(x,a=0,b=1)=>Math.max(a,Math.min(b,x));
const EASE={lin:x=>x,out:x=>1-Math.pow(1-x,3),out5:x=>1-Math.pow(1-x,5),in:x=>x*x*x,inout:x=>x<.5?4*x*x*x:1-Math.pow(-2*x+2,3)/2,
  back:x=>{const c1=1.70158,c3=c1+1;return 1+c3*Math.pow(x-1,3)+c1*Math.pow(x-1,2)},expo:x=>x>=1?1:1-Math.pow(2,-10*x)};
// progress of t through [a, a+d]
const pr=(t,a,d,e='out')=>EASE[e](clamp((t-a)/d));
// piecewise keyframes: kf=[[t,v],[t,v],...]
function kf(t,frames,e='inout'){ if(t<=frames[0][0])return frames[0][1]; for(let i=1;i<frames.length;i++){ if(t<=frames[i][0]){const [t0,v0]=frames[i-1],[t1,v1]=frames[i]; return v0+(v1-v0)*EASE[e](clamp((t-t0)/(t1-t0)));} } return frames[frames.length-1][1]; }
const $=s=>document.querySelector(s); const $$=s=>[...document.querySelectorAll(s)];
function st(el,o){ if(typeof el==='string')el=$(el); if(!el)throw new Error('missing element'); 
  if(o.o!==undefined){el.style.opacity=o.o; el.style.visibility=o.o<=0.001?'hidden':'visible';}
  const tr=[]; if(o.x!==undefined||o.y!==undefined)tr.push(`translate(${o.x||0}px,${o.y||0}px)`); if(o.s!==undefined)tr.push(`scale(${o.s})`); if(o.r!==undefined)tr.push(`rotate(${o.r}deg)`);
  if(tr.length)el.style.transform=tr.join(' '); if(o.blur!==undefined)el.style.filter=o.blur>0.05?`blur(${o.blur}px)`:'none';
  if(o.w!==undefined)el.style.width=o.w; if(o.h!==undefined)el.style.height=o.h; if(o.clip!==undefined)el.style.clipPath=o.clip; }
// fade+rise in at a, optional out at b
function appear(t,el,a,{d=0.45,y=18,out=null,od=0.3,s0=1,blur=0}={}){ const p=pr(t,a,d,'out5'); let o=p; let yy=(1-p)*y; let sc=s0+(1-s0)*p; if(out!==null){const q=pr(t,out,od,'in'); o*=1-q; yy-=q*y*0.6;} st(el,{o,y:yy,s:sc,blur:blur*(1-p)}); return p; }
function typed(el,text,p,caret=false){ if(typeof el==='string')el=$(el); const n=Math.round(clamp(p)*text.length); el.textContent=text.slice(0,n); if(caret&&p>0&&p<1){const c=document.createElement('span');c.className='caret';c.textContent='';el.appendChild(c);} }
// SVG path draw: needs pathLength=1
function draw(el,p){ if(typeof el==='string')el=$(el); el.style.strokeDasharray='1'; el.style.strokeDashoffset=String(1-clamp(p)); }
