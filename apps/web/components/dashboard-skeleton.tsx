// Light skeleton of the dashboard shell, shown while a dashboard page loads.
// It uses its own CSS (app/globals.css, .dash-skel) rather than Tailwind
// utilities so the light-theme overrides in public/styles.css can't wash it out.

function Bar({ w, h = 10 }: { w: string; h?: number }) {
  return <span className="dash-skel__bar" style={{ width: w, height: h }} />;
}

export function DashboardSkeleton() {
  return (
    <div className="dash-skel" role="status" aria-label="Loading your dashboard">
      <aside className="dash-skel__side">
        <div className="dash-skel__brand">
          <span className="dash-skel__block" style={{ width: 32, height: 32, borderRadius: 10 }} />
          <Bar w="120px" h={12} />
        </div>
        <div className="dash-skel__nav">
          {Array.from({ length: 7 }).map((_, i) => (
            <div key={i} className="dash-skel__navrow">
              <span className="dash-skel__block" style={{ width: 18, height: 18, borderRadius: 6 }} />
              <Bar w={`${60 + ((i * 17) % 40)}px`} />
            </div>
          ))}
        </div>
      </aside>
      <main className="dash-skel__main">
        <div className="dash-skel__header">
          <Bar w="200px" h={16} />
          <Bar w="320px" />
        </div>
        <div className="dash-skel__body">
          <section className="dash-skel__card dash-skel__card--hero">
            <Bar w="40%" h={14} />
            <Bar w="85%" />
            <Bar w="70%" />
          </section>
          <div className="dash-skel__grid">
            {Array.from({ length: 3 }).map((_, i) => (
              <section key={i} className="dash-skel__card">
                <Bar w="50%" h={12} />
                <Bar w="90%" />
                <Bar w="75%" />
              </section>
            ))}
          </div>
          <section className="dash-skel__card">
            <Bar w="30%" h={12} />
            <Bar w="95%" />
            <Bar w="88%" />
            <Bar w="60%" />
          </section>
        </div>
      </main>
      <span className="dash-skel__sr">Loading…</span>
    </div>
  );
}
