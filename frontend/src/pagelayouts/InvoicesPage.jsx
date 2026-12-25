import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Eye, Plus } from 'lucide-react';
import { Alert } from '../components/Alert';
import { Badge, InvoiceKindBadge } from '../components/Badge';
import { DataTable } from '../components/DataTable';
import { DateRangeFilter } from '../components/DateRangeFilter';
import { Field } from '../components/Field';
import { Pagination } from '../components/Pagination';
import { useInvoicesList } from '../hooks/useInvoices';
import { useCustomerLookup } from '../hooks/useLookups';
import { formatJalaliDate, formatRial, localizeErrorMessage } from '../services/format';

const LIMIT = 20;

export function InvoicesPage() {
  const [customerId, setCustomerId] = useState('');
  const [kind, setKind] = useState('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [offset, setOffset] = useState(0);

  const { customers, getCustomerName } = useCustomerLookup(true);

  const query = useInvoicesList({
    customer_id: customerId,
    kind,
    from,
    to,
    limit: LIMIT,
    offset,
  });

  const columns = [
    {
      key: 'number',
      label: 'شماره فاکتور',
      render: (row) => (
        <Link to={`/invoices/${row.id}`} className="num fw-700">
          #{row.number}
        </Link>
      ),
    },
    {
      key: 'kind',
      label: 'نوع',
      render: (row) => <InvoiceKindBadge kind={row.kind} />,
    },
    {
      key: 'customer_id',
      label: 'طرف‌حساب',
      render: (row) => (
        <Link to={`/customers/${row.customer_id}`} className="fw-500">
          {getCustomerName(row.customer_id)}
        </Link>
      ),
    },
    {
      key: 'total',
      label: 'مبلغ کل',
      align: 'end',
      render: (row) => <span className="num fw-600">{formatRial(row.total)}</span>,
    },
    {
      key: 'status',
      label: 'وضعیت پرداخت',
      render: (row) => {
        const remaining = (row.total || 0) - (row.paid_amount || 0);
        if (remaining <= 0) return <Badge variant="success">تسویه شده</Badge>;
        if ((row.paid_amount || 0) > 0) {
          return (
            <Badge variant="warning">
              مانده: <span className="num">{formatRial(remaining, { showUnit: false })}</span>
            </Badge>
          );
        }
        return <Badge variant="danger">پرداخت نشده</Badge>;
      },
    },
    {
      key: 'created_at',
      label: 'تاریخ',
      render: (row) => <span className="num text-xs text-secondary">{formatJalaliDate(row.created_at)}</span>,
    },
    {
      key: 'actions',
      label: '',
      align: 'end',
      render: (row) => (
        <Link
          to={`/invoices/${row.id}`}
          className="btn btn-ghost btn-icon"
          title="مشاهده و چاپ فاکتور"
          aria-label={`مشاهده فاکتور ${row.number}`}
        >
          <Eye size={16} />
        </Link>
      ),
    },
  ];

  return (
    <>
      <div className="page-header">
        <div className="page-header-text">
          <h1>فاکتورها</h1>
          <p className="text-sm text-secondary">لیست فاکتورهای فروش، خرید و برگشت از فروش.</p>
        </div>
        <Link to="/invoices/new" className="btn btn-primary">
          <Plus size={17} />
          صدور فاکتور جدید
        </Link>
      </div>

      <div className="card">
        <div className="card-header">
          <div className="toolbar" style={{ width: '100%' }}>
            <Field label="طرف‌حساب" htmlFor="inv-filter-cust">
              <select
                id="inv-filter-cust"
                className="select"
                value={customerId}
                onChange={(e) => {
                  setCustomerId(e.target.value);
                  setOffset(0);
                }}
              >
                <option value="">همه</option>
                {customers.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="نوع فاکتور" htmlFor="inv-filter-kind">
              <select
                id="inv-filter-kind"
                className="select"
                value={kind}
                onChange={(e) => {
                  setKind(e.target.value);
                  setOffset(0);
                }}
              >
                <option value="">همه</option>
                <option value="sale">فروش</option>
                <option value="purchase">خرید</option>
                <option value="sale_return">برگشت از فروش</option>
              </select>
            </Field>
            <DateRangeFilter
              idPrefix="inv"
              from={from}
              to={to}
              onFromChange={(v) => {
                setFrom(v);
                setOffset(0);
              }}
              onToChange={(v) => {
                setTo(v);
                setOffset(0);
              }}
              onReset={() => {
                setFrom('');
                setTo('');
                setOffset(0);
              }}
            />
          </div>
        </div>

        {query.isError && (
          <div className="card-body">
            <Alert variant="danger">{localizeErrorMessage(query.error)}</Alert>
          </div>
        )}

        <DataTable
          columns={columns}
          rows={query.data?.data || []}
          isLoading={query.isLoading}
          emptyTitle="فاکتوری یافت نشد"
        />

        <Pagination
          total={query.data?.total || 0}
          limit={LIMIT}
          offset={offset}
          onChange={setOffset}
          disabled={query.isFetching}
        />
      </div>
    </>
  );
}
