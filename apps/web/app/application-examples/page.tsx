import {guides} from "./guides"
import {List,Shell,Schema,metadataFor} from "./common"
import {DEFAULT_CANONICAL_URL} from "@/lib/site"
import s from "./style.module.css"
export const metadata=metadataFor("/application-examples","Résumé and cover letter examples by job | My AI Skill Tutor","Find sample résumé bullets, cover letters and a free downloadable worksheet for jobs in offices, health care, banking, customer service and warehouses.")
export default function Page(){
 return <Shell>
 <Schema data={{"@type":"ItemList",name:"Application examples by job",itemListElement:guides.map((g,i)=>({"@type":"ListItem",position:i+1,name:g.title,url:DEFAULT_CANONICAL_URL+"/application-examples/"+g.slug}))}}/>
 <div className={s.kicker}>Free application guides</div>
 <h1>Résumé and cover letter examples <em>by job</em></h1>
 <p className={s.lede}>Choose the job you want. See how an everyday task becomes a résumé bullet, read a sample letter and download a worksheet for your own story.</p>
 <List/>
 <p><a href="/tools/resume-bullet-point-generator">Write a résumé bullet</a> · <a href="/tools/transferable-skills">Find transferable skills</a> · <a href="/tools/job-application-follow-up-email">Draft a follow-up email</a></p>
 <h2>Already have a posting?</h2>
 <p>Paste the job and one example from your work. Get an editable AI cover letter and résumé bullets for one job free.</p>
 <a className={s.action} href="/apply?utm_content=paste_job">Start my free draft →</a>
 </Shell>
}
