import type { Portfolio } from "@/lib/workspace";
export function PortfolioView({ data }: { data: Portfolio }) {
  return (
    <article
      className={"folio stack wide " + (data.theme === "night" ? "dark" : data.theme === "blue" ? "cool" : "")}
    >
      <span className="label">Selected work</span>
      <h1>{data.name || "Your name"}</h1>
      <p className="big pre">{data.intro}</p>
      {data.items.map((it, i) => (
        <div className="stack" key={i}>
          <div className="rule" />
          <h2>{it.title}</h2>
          <p className="pre">{it.body}</p>
        </div>
      ))}
      {!data.items.length && <p>Select a project with a draft to see it here.</p>}
    </article>
  );
}
