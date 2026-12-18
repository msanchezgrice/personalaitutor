import {notFound} from "next/navigation"
import {tools} from "@/lib/application-workbench"
import {Shell,Schema,metadataFor} from "../../application-examples/common"
import {DEFAULT_CANONICAL_URL,BRAND_NAME} from "@/lib/site"
import s from "../../application-examples/style.module.css"
import {Workbench} from "./workbench"

export const dynamicParams=false
export function generateStaticParams(){return tools.map(t=>({tool:t.slug}))}
type Props={params:Promise<{tool:string}>}
function lookup(slug:string){return tools.find(t=>t.slug===slug)??notFound()}
export async function generateMetadata({params}:Props){
 const t=lookup((await params).tool)
 return metadataFor("/tools/"+t.slug,"Free "+t.title+" | "+BRAND_NAME,t.summary+" No account needed.")
}
export default async function Page({params}:Props){
 const t=lookup((await params).tool)
 const url=DEFAULT_CANONICAL_URL+"/tools/"+t.slug
 return <Shell>
  <Schema data={{"@type":"WebApplication",name:t.title,description:t.summary,url,applicationCategory:"BusinessApplication",operatingSystem:"Any",offers:{"@type":"Offer",price:"0",priceCurrency:"USD"}}}/>
  <Schema data={{"@type":"BreadcrumbList",itemListElement:["Home","Free tools",t.title].map((name,i)=>({"@type":"ListItem",position:i+1,name,item:[DEFAULT_CANONICAL_URL,DEFAULT_CANONICAL_URL+"/tools",url][i]}))}}/>
  <div className={s.kicker}>Free tool · No sign-up</div>
  <h1>{t.title}</h1>
  <p className={s.lede}>{t.summary}</p>
  <Workbench tool={t}/>
  <h2>{t.id==="bullet"?"What makes a résumé bullet specific?":t.id==="skills"?"What counts as a transferable skill?":"When should you follow up?"}</h2>
  <p className={s.lede}>{t.tip}</p>
  <h2>Working on another application?</h2>
  <p>Bring the posting and a work example. Get an editable AI cover letter and résumé bullets for one job free.</p>
  <a className={s.action} href="/apply?utm_content=paste_job">Draft my application →</a>
  <div className={s.grid}>{tools.filter(u=>u.id!==t.id).map(u=><a key={u.slug} href={"/tools/"+u.slug}><b>{u.title} →</b><p>{u.summary}</p></a>)}</div>
  <p><a href="/application-examples">Browse examples by job →</a></p>
 </Shell>
}
