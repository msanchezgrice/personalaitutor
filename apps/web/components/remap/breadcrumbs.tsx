import React from "react";

export type BreadcrumbItem = { href?: string; label: string };

/**
 * The one breadcrumb trail for public pages. Items without an href are the
 * current page. Every item, link or not, sits in a 44px row so the slash, the
 * links and the current page share one baseline. Styles: .rm-crumbs in app/remap.css.
 */
export function Breadcrumbs({ items }: { items: readonly BreadcrumbItem[] }) {
  return (
    <nav aria-label="Breadcrumb">
      <ol className="rm-crumbs">
        {items.map((item, index) => (
          <li key={`${index}-${item.label}`} aria-current={item.href ? undefined : "page"}>
            {item.href ? <a href={item.href}>{item.label}</a> : <span>{item.label}</span>}
          </li>
        ))}
      </ol>
    </nav>
  );
}
