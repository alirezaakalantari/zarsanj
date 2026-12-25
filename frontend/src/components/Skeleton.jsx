export function SkeletonLine({ width = '100%', height = 14, className = '', style = {} }) {
  return (
    <span
      className={`skeleton skeleton-line ${className}`}
      style={{ width, height, ...style }}
      aria-hidden="true"
    />
  );
}

export function SkeletonStatGrid({ count = 4, columnsClass = '' }) {
  return (
    <div className={`kpi-grid ${columnsClass}`} aria-busy="true" aria-label="در حال بارگذاری">
      {Array.from({ length: count }).map((_, idx) => (
        <div key={idx} className="stat-card">
          <SkeletonLine width="52%" height={12} />
          <SkeletonLine width="78%" height={24} />
          <SkeletonLine width="42%" height={10} />
        </div>
      ))}
    </div>
  );
}

export function SkeletonTableRows({ rows = 5, cols = 5 }) {
  return (
    <>
      {Array.from({ length: rows }).map((_, rIdx) => (
        <tr key={rIdx} aria-hidden="true">
          {Array.from({ length: cols }).map((__, cIdx) => (
            <td key={cIdx}>
              <SkeletonLine
                width={cIdx === 0 ? '70%' : cIdx === cols - 1 ? '50%' : '82%'}
                height={14}
              />
            </td>
          ))}
        </tr>
      ))}
    </>
  );
}

export function SkeletonKaratStrip() {
  return (
    <div className="karat-strip" aria-busy="true" aria-label="در حال بارگذاری قیمت‌ها">
      {Array.from({ length: 6 }).map((_, idx) => (
        <div key={idx} className="karat-cell">
          <SkeletonLine width="60%" height={12} style={{ margin: '0 auto' }} />
          <SkeletonLine width="85%" height={16} style={{ margin: '4px auto 0' }} />
        </div>
      ))}
    </div>
  );
}

export function SkeletonChart() {
  const heights = [45, 72, 58, 90, 64, 80, 52, 76, 68, 86];
  return (
    <div className="skeleton-chart" aria-busy="true" aria-label="در حال بارگذاری نمودار">
      {heights.map((h, i) => (
        <span
          key={i}
          className="skeleton skeleton-chart-bar"
          style={{ height: `${h}%` }}
          aria-hidden="true"
        />
      ))}
    </div>
  );
}

export function SkeletonDetailCard() {
  return (
    <div className="card" aria-busy="true" aria-label="در حال بارگذاری جزئیات">
      <div className="card-header">
        <SkeletonLine width="32%" height={20} />
        <SkeletonLine width="110px" height={32} />
      </div>
      <div className="card-body">
        <div className="detail-meta-grid">
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="detail-meta-item">
              <SkeletonLine width="45%" height={11} />
              <SkeletonLine width="75%" height={16} style={{ marginTop: 4 }} />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

export function AppShellSkeleton() {
  return (
    <div className="app-shell" aria-busy="true" aria-label="در حال بارگذاری سامانه">
      <aside className="sidebar" style={{ padding: 16, gap: 14 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, paddingBottom: 14, borderBottom: '1px solid var(--border)' }}>
          <span className="skeleton" style={{ width: 34, height: 34, borderRadius: 10, flexShrink: 0 }} />
          <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 6 }}>
            <SkeletonLine width="65%" height={14} />
            <SkeletonLine width="45%" height={10} />
          </div>
        </div>
        {Array.from({ length: 8 }).map((_, i) => (
          <SkeletonLine key={i} width={i % 2 === 0 ? '88%' : '72%'} height={34} />
        ))}
      </aside>
      <div className="main-area">
        <div className="topbar">
          <SkeletonLine width="160px" height={20} />
          <div style={{ display: 'flex', gap: 10 }}>
            <SkeletonLine width="140px" height={30} style={{ borderRadius: 999 }} />
            <SkeletonLine width="70px" height={30} style={{ borderRadius: 999 }} />
          </div>
        </div>
        <main className="page-content">
          <SkeletonStatGrid count={4} />
          <div className="card">
            <div className="card-header">
              <SkeletonLine width="180px" height={18} />
            </div>
            <div className="table-scroll">
              <table className="data-table">
                <tbody>
                  <SkeletonTableRows rows={5} cols={5} />
                </tbody>
              </table>
            </div>
          </div>
        </main>
      </div>
    </div>
  );
}
