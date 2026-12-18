import s from "./style.module.css"
import {guides} from "./guides"
import {DEFAULT_CANONICAL_URL,DEFAULT_OG_IMAGE_PATH,BRAND_NAME} from "@/lib/site"
export function metadataFor(path:string,title:string,description:string){
 const url=DEFAULT_CANONICAL_URL+path
 const images=[DEFAULT_CANONICAL_URL+DEFAULT_OG_IMAGE_PATH]
 return {title,description,alternates:{canonical:url},openGraph:{type:"website" as const,url,title,description,siteName:BRAND_NAME,images},twitter:{card:"summary_large_image" as const,title,description,images}}
}
export function Shell({children}:{children:React.ReactNode}){
 return <div className={s.app}>
 <header><a href="/" className={s.brand}><img src="/assets/branding/logo-mark.svg" alt="" width="32" height="32"/>My AI Skill Tutor</a><a href="/tools">Free tools</a></header>
 <main id="main">{children}</main>
 <footer><a href="/map">Career map</a><a href="/apply">Job search</a><a href="/privacy">Privacy</a><a href="/terms">Terms</a></footer></div>
}
export function List({except=""}){
 return <div className={s.grid}>{guides.filter(g=>g.slug!==except).map(g=><a key={g.slug} href={"/application-examples/"+g.slug}><b>{g.title} <span>→</span></b><p>{g.focus}</p></a>)}</div>
}
export function Schema({data}:{data:object}){
 return <script type="application/ld+json" dangerouslySetInnerHTML={{__html:JSON.stringify({"@context":"https://schema.org",...data}).replace(/</g,"\\u003c")}}/>
}
