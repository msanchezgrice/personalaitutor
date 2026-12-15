import { QA_BROWSER_CHECK } from "@/lib/traffic-type";

export function buildPosthogInitScript(apiKey: string, host: string) {
  const safeApiKey = JSON.stringify(apiKey);
  const safeHost = JSON.stringify(host);

  return `
!function(t,e){
var o,n,p,r;
e.__SV||(window.posthog=e,e._i=[],e.init=function(i,s,a){
function g(t,e){var o=e.split(".");2==o.length&&(t=t[o[0]],e=o[1]),t[e]=function(){t.push([e].concat(Array.prototype.slice.call(arguments,0)));};}
(p=t.createElement("script")).type="text/javascript",p.crossOrigin="anonymous",p.async=!0,p.src=s.api_host.replace(".i.posthog.com","-assets.i.posthog.com")+"/static/array.js",(r=t.getElementsByTagName("script")[0]).parentNode.insertBefore(p,r);
var u=e;
void 0!==a?u=e[a]=[]:a="posthog";
u.people=u.people||[];
u.toString=function(t){var e="posthog";return"posthog"!==a&&(e+="."+a),t||(e+=" (stub)"),e;};
u.people.toString=function(){return u.toString(1)+".people (stub)";};
o="capture identify register alias people.set people.set_once people.unset people.increment people.append people.union people.track_charge people.clear_charges people.delete_user people.remove_group people.setPersonProperties reset";
for(n=0;n<o.split(" ").length;n++)g(u,o.split(" ")[n]);
e._i.push([i,s,a]);
},e.__SV=1);
}(document,window.posthog||[]);
window.posthog.init(${safeApiKey},{
api_host:${safeHost},
capture_pageview:true,
autocapture:true,
mask_all_text:true,
mask_all_element_attributes:true,
capture_pageleave:true,
persistence:"localStorage+cookie",
person_profiles:"identified_only"
});
if(${QA_BROWSER_CHECK}){window.posthog.register({traffic_type:"qa"});}
`;
}
