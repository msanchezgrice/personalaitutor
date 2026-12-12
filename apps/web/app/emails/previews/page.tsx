import Link from "next/link";
import { studioMailPreviews } from "../samples";
import styles from "./mail.module.css";

export default async function EmailPreviews({searchParams}: {
  searchParams: Promise<{template?:string; size?:string}>;
}) {
  const {template, size} = await searchParams;
  const messages = studioMailPreviews();
  const selected = messages.find(m=>m.slug===template) ?? messages[0];
  const view = size==="phone" || size==="text" ? size : "inbox";
  return <main className={styles.page}>
    <aside className={styles.aside}>
      <Link href="/dashboard" className={styles.back}>← Dashboard</Link>
      <h1>Email previews</h1>
      <p>Sample data only. Links are disabled.</p>
      <nav aria-label="Email templates">
        {messages.map(message =>
          <Link key={message.slug} aria-current={message.slug===selected.slug?"page":undefined}
            href={{pathname:"/emails/previews",query:{template:message.slug,size:view}}}>{message.name}</Link>)}
      </nav>
    </aside>
    <section className={styles.preview} aria-label="Sample email">
      <div className={styles.bar}>
        <h2>{selected.subject}</h2>
        <nav aria-label="Message format">
          {(["inbox","phone","text"] as const).map(mode=>
            <Link key={mode} aria-current={mode===view?"page":undefined}
              href={{pathname:"/emails/previews",query:{template:selected.slug,size:mode}}}>
              {mode==="inbox"?"Desktop":mode==="phone"?"Mobile":"Plain text"}
            </Link>)}
        </nav>
      </div>
      {view==="text" ? <pre>{selected.text}</pre> :
        <iframe sandbox="" key={selected.slug} title={selected.name} srcDoc={selected.html}
          style={{maxWidth:view==="phone"?"375px":"100%"}} />}
    </section>
  </main>;
}
