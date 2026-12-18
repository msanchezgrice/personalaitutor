import {notFound} from "next/navigation"
import {guides} from "../guides"
import {List,Shell,Schema,metadataFor} from "../common"
import {Worksheet} from "../editor"
import {DEFAULT_CANONICAL_URL,BRAND_NAME} from "@/lib/site"
import s from "../style.module.css"
export function generateStaticParams(){return guides.map(g=>({role:g.slug}))}
type Props={params:Promise<{role:string}>}
function lookup(slug:string){return guides.find(g=>g.slug===slug)??notFound()}
export async function generateMetadata({params}:Props){
 const g=lookup((await params).role)
 return metadataFor("/application-examples/"+g.slug,g.title+" résumé and cover letter examples | "+BRAND_NAME,
 g.title+" application guide with three sample résumé bullets, a complete cover letter and a free worksheet. Focus on "+g.focus.toLowerCase()+".")
}
export default async function Example({params}:Props){
 const g=lookup((await params).role)
 const path=DEFAULT_CANONICAL_URL+"/application-examples",url=path+"/"+g.slug
 return <Shell>
 <Schema data={{"@type":"Article",headline:g.title+" résumé and cover letter examples",description:g.answer,mainEntityOfPage:url,author:{"@type":"Organization",name:BRAND_NAME,url:DEFAULT_CANONICAL_URL},datePublished:"2026-12-18"}}/>
 <Schema data={{"@type":"BreadcrumbList",itemListElement:["Home","Application examples",g.title].map((name,i)=>({"@type":"ListItem",position:i+1,name,item:[DEFAULT_CANONICAL_URL,path,url][i]}))}}/>
 <nav><a href="/application-examples">All examples</a> / {g.title}</nav>
 <div className={s.kicker}>{g.focus}</div>
 <h1>{g.title} <em>résumé and cover letter examples</em></h1>
 <p className={s.lede}>{g.answer}</p>
 <div className={s.links}><a href="/apply?utm_content=paste_job">Start my free draft →</a><a href="#letter">Read the letter ↓</a><a href="#worksheet">Get the free worksheet ↓</a></div>
 <div className={s.body}><article>
 <h2>Three résumé bullets</h2>
 <p>Start with a task like “{g.before}” Add the details that make it yours. Use these fictional examples only as a guide.</p>
 <ul>{g.bullets.map(b=><li key={b}>{b}</li>)}</ul>
 <h2>{g.question}</h2><p>{g.tip}</p>
 <h2 id="letter">Sample cover letter</h2>{g.slug==="warehouse-worker"&&<p>Moving from warehouse work to inventory clerk</p>}
 <div className={s.letter}><p>Dear Hiring Manager,</p><p>{g.opening}</p><p>{g.story}</p>
 <p>Thank you for considering my application. I would welcome the opportunity to discuss the position with you.</p>
 <p>Sincerely,<br/>Alex Carter</p></div>
 <h2>Make it specific to the opening</h2>
 <p>Pick a duty from the posting and an example from your notes. Add one reason you want to work for this employer. Your first AI draft is free, including the cover letter and résumé bullets.</p>
 <a className={s.action} href="/apply?utm_content=paste_job">Start my free draft →</a>
 </article><Worksheet guide={g}/></div>
 <h2>Explore other jobs</h2><List except={g.slug}/>
 </Shell>
}
