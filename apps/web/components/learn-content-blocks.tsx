import React from "react";
import type { LearnContentBlock } from "@/lib/learn-content";
import { isLinkableRemappedHref } from "@/lib/remapped/routes";
import styles from "./learning-pages.module.css";

export function LearnInline({ text }: { text: string }) {
  return text.split(/(\[[^\]]+\]\([^)]+\)|\*\*[^*]+\*\*)/g).filter(Boolean).map((part, index) => {
    if (part.startsWith("**") && part.endsWith("**")) {
      return <strong key={index}>{part.slice(2, -2)}</strong>;
    }
    const match = /^\[([^\]]+)\]\(([^)]+)\)$/.exec(part);
    if (!match) return <React.Fragment key={index}>{part}</React.Fragment>;
    const [, label, href] = match;
    if (!/^(https?:\/\/|\/(?!\/)|#)/i.test(href)) return <React.Fragment key={index}>{label}</React.Fragment>;
    if (!isLinkableRemappedHref(href)) return <React.Fragment key={index}>{label}</React.Fragment>;
    const external = /^https?:\/\//i.test(href);
    return <a key={index} href={href} target={external ? "_blank" : undefined} rel={external ? "noreferrer" : undefined}>{label}</a>;
  });
}

/** A guide section's structured body, on the rm system (styles: components/learning-pages.module.css). */
export function LearnContentBlocks({ blocks, label }: { blocks: LearnContentBlock[]; label: string }) {
  return <div className={styles.prose}>
    {blocks.map((block, index) => {
      if (block.type === "paragraph") return <p key={index}><LearnInline text={block.text} /></p>;
      if (block.type === "quote") return <blockquote key={index} className={styles.quote}><LearnInline text={block.text} /></blockquote>;
      if (block.type === "list") {
        const Tag = block.ordered ? "ol" : "ul";
        return <Tag key={index} className={styles.list}>{block.items.map((item, itemIndex) => <li key={itemIndex}><LearnInline text={item} /></li>)}</Tag>;
      }
      if (block.type === "table") return <div key={index} role="region" aria-label={`${label} table`} tabIndex={0} className={styles.tableWrap}>
        <table className={styles.table}>
          <caption className="rm-sr-only">{label}</caption>
          <thead><tr>{block.columns.map((column, columnIndex) => <th scope="col" key={columnIndex}>{column}</th>)}</tr></thead>
          <tbody>{block.rows.map((row, rowIndex) => <tr key={rowIndex}>{row.map((cell, cellIndex) => <td key={cellIndex}><LearnInline text={cell} /></td>)}</tr>)}</tbody>
        </table>
      </div>;
      return null;
    })}
  </div>;
}
