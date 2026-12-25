import { Inbox } from 'lucide-react';
import { SkeletonTableRows } from './Skeleton';

export function DataTable({
  columns,
  rows = [],
  rowKey = (row) => row.id,
  isLoading = false,
  skeletonRows = 5,
  emptyTitle = 'موردی ثبت نشده است',
  emptyDescription = '',
  emptyAction = null,
}) {
  return (
    <div className="table-scroll">
      <table className="data-table">
        <thead>
          <tr>
            {columns.map((col) => (
              <th
                key={col.key}
                className={col.align === 'end' ? 'align-end' : col.align === 'center' ? 'align-center' : ''}
                style={col.width ? { width: col.width } : undefined}
              >
                {col.label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {isLoading ? (
            <SkeletonTableRows rows={skeletonRows} cols={columns.length} />
          ) : rows.length === 0 ? (
            <tr>
              <td colSpan={columns.length} style={{ padding: 0 }}>
                <div className="table-empty">
                  <Inbox size={28} aria-hidden="true" />
                  <p className="table-empty-title">{emptyTitle}</p>
                  {emptyDescription && <p className="text-xs text-muted">{emptyDescription}</p>}
                  {emptyAction}
                </div>
              </td>
            </tr>
          ) : (
            rows.map((row, idx) => (
              <tr key={rowKey(row, idx)}>
                {columns.map((col) => (
                  <td
                    key={col.key}
                    className={col.align === 'end' ? 'align-end' : col.align === 'center' ? 'align-center' : ''}
                  >
                    {col.render ? col.render(row, idx) : row[col.key]}
                  </td>
                ))}
              </tr>
            ))
          )}
        </tbody>
      </table>
    </div>
  );
}
