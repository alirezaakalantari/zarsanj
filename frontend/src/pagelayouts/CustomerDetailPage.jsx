import { Link, useParams } from 'react-router-dom';
import { ArrowRight, CreditCard, FilePlus2 } from 'lucide-react';
import { Alert } from '../components/Alert';
import { Badge, CustomerKindBadge, LedgerTypeBadge } from '../components/Badge';
import { DataTable } from '../components/DataTable';
import { SkeletonDetailCard, SkeletonStatGrid } from '../components/Skeleton';
import { useCustomer, useCustomerLedger } from '../hooks/useCustomers';
import {
  formatJalaliDateTime,
  formatRial,
  formatWeight,
  localizeErrorMessage,
  PAYMENT_METHOD_LABELS,
} from '../services/format';

export function CustomerDetailPage() {
  const { id } = useParams();
  const customerQuery = useCustomer(id);
  const ledgerQuery = useCustomerLedger(id);

  const customer = customerQuery.data;
  const ledger = ledgerQuery.data;

  const balanceRial = ledger?.balance_rial ?? 0;
  const balanceGoldMg = ledger?.balance_gold_mg;

  const balanceStatus =
    balanceRial > 0
      ? { label: 'بدهکار (بدهی به فروشگاه)', variant: 'danger', cls: 'text-danger' }
      : balanceRial < 0
        ? { label: 'بستانکار (طلب از فروشگاه)', variant: 'success', cls: 'text-success' }
        : { label: 'تسویه کامل', variant: 'neutral', cls: '' };

  const columns = [
    {
      key: 'date',
      label: 'تاریخ',
      render: (row) => <span className="num text-xs text-secondary">{formatJalaliDateTime(row.date)}</span>,
    },
    {
      key: 'type',
      label: 'نوع سند',
      render: (row) => <LedgerTypeBadge type={row.type} />,
    },
    {
      key: 'ref',
      label: 'مرجع',
      render: (row) => {
        if (row.type === 'sale' || row.type === 'purchase' || row.type === 'sale_return') {
          return (
            <Link to={`/invoices/${row.ref_id}`} className="num fw-600">
              فاکتور #{row.ref_id}
            </Link>
          );
        }
        if (row.type === 'opening') return '—';
        return <span className="num text-secondary">پرداخت #{row.ref_id}</span>;
      },
    },
    {
      key: 'description',
      label: 'شرح',
      // The API sends "invoice <number>" for invoices and the method code for payments.
      render: (row) =>
        PAYMENT_METHOD_LABELS[row.description] ||
        row.description.replace(/^invoice /, 'فاکتور شماره ') ||
        '—',
    },
    {
      key: 'amount',
      label: 'گردش (ریال)',
      align: 'end',
      render: (row) => (
        <span className={`num fw-600 ${row.amount > 0 ? 'text-danger' : 'text-success'}`}>
          {formatRial(row.amount, { signed: true })}
        </span>
      ),
    },
    {
      key: 'balance',
      label: 'مانده (ریال)',
      align: 'end',
      render: (row) => <span className="num fw-700">{formatRial(row.balance, { signed: true })}</span>,
    },
  ];

  return (
    <>
      <div className="page-header">
        <div className="page-header-text">
          <Link to="/customers" className="text-xs text-muted" style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
            <ArrowRight size={14} />
            بازگشت به لیست مشتریان
          </Link>
          <h1>{customer?.name || 'پرونده طرف‌حساب'}</h1>
        </div>

        <div className="page-header-actions">
          <Link to={`/invoices/new?customer_id=${id}`} className="btn btn-primary btn-sm">
            <FilePlus2 size={15} />
            فاکتور جدید
          </Link>
          <Link to={`/payments?customer_id=${id}`} className="btn btn-secondary btn-sm">
            <CreditCard size={15} />
            ثبت پرداخت
          </Link>
        </div>
      </div>

      {customerQuery.isError && <Alert variant="danger">{localizeErrorMessage(customerQuery.error)}</Alert>}

      {customerQuery.isLoading ? (
        <SkeletonDetailCard />
      ) : customer ? (
        <div className="card">
          <div className="card-header">
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <h2>اطلاعات پایه</h2>
              <CustomerKindBadge kind={customer.kind} />
            </div>
            <Badge variant={balanceStatus.variant}>{balanceStatus.label}</Badge>
          </div>
          <div className="card-body">
            <div className="detail-meta-grid">
              <div className="detail-meta-item">
                <span className="detail-meta-label">موبایل</span>
                <span className="detail-meta-value num">{customer.mobile || '—'}</span>
              </div>
              <div className="detail-meta-item">
                <span className="detail-meta-label">کد ملی</span>
                <span className="detail-meta-value num">{customer.national_id || '—'}</span>
              </div>
              <div className="detail-meta-item">
                <span className="detail-meta-label">سقف اعتبار</span>
                <span className="detail-meta-value num">
                  {customer.credit_limit > 0 ? formatRial(customer.credit_limit) : 'بدون سقف'}
                </span>
                {customer.credit_limit > 0 && balanceRial > customer.credit_limit && (
                  <Badge variant="danger">بدهی از سقف گذشته است</Badge>
                )}
              </div>
              <div className="detail-meta-item">
                <span className="detail-meta-label">آدرس</span>
                <span className="detail-meta-value">{customer.address || '—'}</span>
              </div>
              <div className="detail-meta-item">
                <span className="detail-meta-label">توضیحات</span>
                <span className="detail-meta-value">{customer.notes || '—'}</span>
              </div>
            </div>
          </div>
        </div>
      ) : null}

      {ledgerQuery.isError && <Alert variant="danger">{localizeErrorMessage(ledgerQuery.error)}</Alert>}

      {ledgerQuery.isLoading ? (
        <SkeletonStatGrid count={2} columnsClass="cols-2" />
      ) : (
        <div className="kpi-grid cols-2">
          <div className="stat-card">
            <span className="stat-label">مانده حساب به ریال</span>
            <span className={`stat-value num ${balanceStatus.cls}`}>
              {formatRial(balanceRial, { signed: true })}
            </span>
            <span className="stat-meta">{balanceStatus.label}</span>
          </div>

          <div className="stat-card">
            <span className="stat-label">معادل طلای 18 عیار (به نرخ روز)</span>
            <span className={`stat-value num ${balanceStatus.cls}`}>
              {balanceGoldMg === null || balanceGoldMg === undefined
                ? '—'
                : formatWeight(balanceGoldMg)}
            </span>
            <span className="stat-meta">
              {balanceGoldMg === null || balanceGoldMg === undefined
                ? 'برای محاسبه معادل طلایی، ابتدا قیمت روز را ثبت کنید.'
                : 'مبنای تبدیل: قیمت روز هر گرم 18 عیار'}
            </span>
          </div>
        </div>
      )}

      <div className="card">
        <div className="card-header">
          <h2>گردش حساب (دفتر معین)</h2>
          <span className="text-xs text-muted">
            مبلغ مثبت بدهی مشتری را افزایش و مبلغ منفی کاهش می‌دهد.
          </span>
        </div>
        <DataTable
          columns={columns}
          rows={ledger?.entries || []}
          rowKey={(row, idx) => `${row.type}-${row.ref_id}-${idx}`}
          isLoading={ledgerQuery.isLoading}
          emptyTitle="هنوز گردشی برای این طرف‌حساب ثبت نشده است"
        />
      </div>
    </>
  );
}
