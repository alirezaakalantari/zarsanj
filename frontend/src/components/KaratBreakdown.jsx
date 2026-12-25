import { COMMON_KARATS, karatPrice } from '../services/calc';
import { formatRial } from '../services/format';
import { SkeletonKaratStrip } from './Skeleton';

export function KaratBreakdown({ price18, karats = null, isLoading = false }) {
  if (isLoading) {
    return <SkeletonKaratStrip />;
  }

  return (
    <div className="karat-strip">
      {COMMON_KARATS.map((k) => {
        const value = karats?.[k] ?? karats?.[String(k)] ?? karatPrice(price18, k);
        return (
          <div key={k} className={`karat-cell${k === 18 ? ' featured' : ''}`}>
            <span className="karat-cell-label">
              <span className="num">{k}</span> عیار
            </span>
            <span className="karat-cell-price num">
              {value > 0 ? formatRial(value, { showUnit: false }) : '—'}
            </span>
            <span className="text-xs text-muted">ریال / گرم</span>
          </div>
        );
      })}
    </div>
  );
}
