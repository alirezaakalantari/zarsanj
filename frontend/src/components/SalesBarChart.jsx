import { formatJalaliDate, formatRial } from '../services/format';

/**
 * Lightweight inline SVG bar chart for net sales per period. Zero external dependencies.
 */
export function SalesBarChart({ rows = [] }) {
  if (!rows.length) {
    return (
      <div className="table-empty" style={{ padding: '32px 16px' }}>
        <p className="text-sm text-muted">داده‌ای برای نمایش نمودار در این بازه وجود ندارد.</p>
      </div>
    );
  }

  const width = Math.max(520, rows.length * 56);
  const height = 220;
  const padTop = 20;
  const padBottom = 42;
  const padX = 24;
  const innerH = height - padTop - padBottom;
  const innerW = width - padX * 2;
  const step = innerW / rows.length;
  const barW = Math.min(34, Math.max(12, step * 0.58));

  const maxAbs = Math.max(...rows.map((r) => Math.abs(Number(r.net_total) || 0)), 1);

  return (
    <div className="svg-chart-wrap" dir="ltr">
      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="svg-chart"
        role="img"
        aria-label="نمودار فروش خالص به تفکیک دوره"
      >
        <line
          x1={padX}
          y1={padTop + innerH}
          x2={width - padX}
          y2={padTop + innerH}
          stroke="#d5cfc4"
          strokeWidth="1"
        />
        <line
          x1={padX}
          y1={padTop + innerH / 2}
          x2={width - padX}
          y2={padTop + innerH / 2}
          stroke="#ede9e1"
          strokeWidth="1"
          strokeDasharray="4 4"
        />
        <line
          x1={padX}
          y1={padTop}
          x2={width - padX}
          y2={padTop}
          stroke="#ede9e1"
          strokeWidth="1"
          strokeDasharray="4 4"
        />

        {rows.map((row, idx) => {
          const val = Number(row.net_total) || 0;
          const barH = Math.max(val === 0 ? 2 : 6, (Math.abs(val) / maxAbs) * innerH);
          const x = padX + idx * step + (step - barW) / 2;
          const y = padTop + innerH - barH;
          const fill = val < 0 ? '#b53d3d' : '#9a6f1b';
          const label = formatJalaliDate(row.period).slice(5); // MM/DD
          return (
            <g key={row.period || idx}>
              <rect x={x} y={y} width={barW} height={barH} rx="4" fill={fill} opacity="0.9">
                <title>{`${formatJalaliDate(row.period)}: ${formatRial(val)}`}</title>
              </rect>
              <text
                x={x + barW / 2}
                y={height - 18}
                textAnchor="middle"
                fontSize="11"
                fill="#58616a"
              >
                {label}
              </text>
            </g>
          );
        })}
      </svg>
    </div>
  );
}
