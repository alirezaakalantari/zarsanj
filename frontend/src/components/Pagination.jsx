import { useEffect } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { formatNumber } from '../services/format';

export function Pagination({ total = 0, limit = 20, offset = 0, onChange, disabled = false }) {
  // Deleting the last row of a page leaves offset past the end; step back to the last page.
  useEffect(() => {
    if (total > 0 && offset >= total) onChange(Math.floor((total - 1) / limit) * limit);
  }, [total, limit, offset, onChange]);

  if (total <= 0) return null;

  const start = offset + 1;
  const end = Math.min(offset + limit, total);
  const canPrev = offset > 0;
  const canNext = offset + limit < total;

  return (
    <div className="pagination">
      <span>
        نمایش <span className="num fw-600">{formatNumber(start)}</span> تا{' '}
        <span className="num fw-600">{formatNumber(end)}</span> از{' '}
        <span className="num fw-600">{formatNumber(total)}</span> مورد
      </span>
      <div className="pagination-controls">
        <button
          type="button"
          className="btn btn-secondary btn-sm"
          disabled={disabled || !canPrev}
          onClick={() => onChange(Math.max(0, offset - limit))}
        >
          <ChevronRight size={15} />
          قبلی
        </button>
        <button
          type="button"
          className="btn btn-secondary btn-sm"
          disabled={disabled || !canNext}
          onClick={() => onChange(offset + limit)}
        >
          بعدی
          <ChevronLeft size={15} />
        </button>
      </div>
    </div>
  );
}
