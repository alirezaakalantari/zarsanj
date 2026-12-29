import { Link } from 'react-router-dom';
import {
  ArrowLeft,
  Coins,
  CreditCard,
  FilePlus2,
  Scale,
  TrendingUp,
  UserPlus,
  Warehouse,
} from 'lucide-react';
import { InvoiceKindBadge, PaymentDirectionBadge, PaymentMethodBadge } from '../components/Badge';
import { DataTable } from '../components/DataTable';
import { KaratBreakdown } from '../components/KaratBreakdown';
import { SkeletonStatGrid } from '../components/Skeleton';
import { useAuth } from '../hooks/useAuth';
import { useLedgerTotals } from '../hooks/useCustomers';
import { useStockList } from '../hooks/useInventory';
import { useInvoicesList } from '../hooks/useInvoices';
import { useCustomerLookup } from '../hooks/useLookups';
import { usePaymentsList } from '../hooks/usePayments';
import { useLatestPrice } from '../hooks/usePrices';
import { useProfitLossReport } from '../hooks/useReports';
import { formatJalaliDate, formatRial, formatWeight, isoToJalaliDisplay } from '../services/format';
import { addDaysISO, currentTehranMonthRange, todayTehranISO } from '../services/jalali';

export function DashboardPage() {
  const { user, isOwner } = useAuth();
  const monthRange = currentTehranMonthRange();

  const priceQuery = useLatestPrice(true);
  const totalsQuery = useLedgerTotals(isOwner);
  const plQuery = useProfitLossReport(monthRange, isOwner);
  const stockQuery = useStockList({});
  const invoicesQuery = useInvoicesList({ limit: 5, offset: 0 });
  const paymentsQuery = usePaymentsList({ limit: 5, offset: 0 });
  const today = todayTehranISO();
  // Overdue cheques stay in this list until someone settles them.
  const chequesQuery = usePaymentsList({ cheque_status: 'pending', cheque_due_to: addDaysISO(today, 7), limit: 5, offset: 0 });
  const chequeTotal = chequesQuery.data?.total || 0;
  const { getCustomerName } = useCustomerLookup(true);

  const stockRows = stockQuery.data?.data || [];
  const totalStockWeightMg = stockRows.reduce((sum, s) => sum + (Number(s.weight_mg) || 0), 0);
  const totalStockQty = stockRows.reduce((sum, s) => sum + (Number(s.quantity) || 0), 0);

  const kpiLoading =
    priceQuery.isLoading ||
    stockQuery.isLoading ||
    (isOwner && (totalsQuery.isLoading || plQuery.isLoading));

  const invoiceColumns = [
    {
      key: 'number',
      label: 'شماره',
      render: (row) => (
        <Link to={`/invoices/${row.id}`} className="num fw-600">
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
      render: (row) => getCustomerName(row.customer_id),
    },
    {
      key: 'total',
      label: 'مبلغ کل',
      align: 'end',
      render: (row) => <span className="num fw-600">{formatRial(row.total)}</span>,
    },
    {
      key: 'created_at',
      label: 'تاریخ',
      render: (row) => <span className="num text-xs text-muted">{formatJalaliDate(row.created_at)}</span>,
    },
  ];

  const paymentColumns = [
    {
      key: 'direction',
      label: 'جهت',
      render: (row) => <PaymentDirectionBadge direction={row.direction} />,
    },
    {
      key: 'method',
      label: 'روش',
      render: (row) => <PaymentMethodBadge method={row.method} />,
    },
    {
      key: 'customer_id',
      label: 'طرف‌حساب',
      render: (row) => getCustomerName(row.customer_id),
    },
    {
      key: 'amount',
      label: 'مبلغ',
      align: 'end',
      render: (row) => <span className="num fw-600">{formatRial(row.amount)}</span>,
    },
    {
      key: 'paid_at',
      label: 'تاریخ',
      render: (row) => <span className="num text-xs text-muted">{formatJalaliDate(row.paid_at)}</span>,
    },
  ];

  const chequeColumns = [
    {
      key: 'cheque_due_date',
      label: 'سررسید',
      render: (row) => (
        <span className={row.cheque_due_date < today ? 'text-danger fw-600' : ''}>
          <span className="num">{isoToJalaliDisplay(row.cheque_due_date)}</span>
          {row.cheque_due_date < today && ' (گذشته)'}
        </span>
      ),
    },
    {
      key: 'direction',
      label: 'جهت',
      render: (row) => <PaymentDirectionBadge direction={row.direction} />,
    },
    {
      key: 'customer_id',
      label: 'طرف‌حساب',
      render: (row) => getCustomerName(row.customer_id),
    },
    {
      key: 'cheque_number',
      label: 'چک',
      render: (row) => (
        <>
          {row.cheque_bank} <span className="num">{row.cheque_number}</span>
        </>
      ),
    },
    {
      key: 'amount',
      label: 'مبلغ',
      align: 'end',
      render: (row) => <span className="num fw-600">{formatRial(row.amount)}</span>,
    },
  ];

  return (
    <>
      <div className="page-header">
        <div className="page-header-text">
          <h1>سلام، {user?.name || user?.username}</h1>
          <p className="text-sm text-secondary">
            {isOwner
              ? 'خلاصه وضعیت مالی، قیمت روز طلا و آخرین تراکنش‌های فروشگاه.'
              : 'دسترسی سریع به صدور فاکتور، ثبت دریافت/پرداخت و مشاهده قیمت روز طلا.'}
          </p>
        </div>

        <div className="quick-actions">
          <Link to="/invoices/new" className="btn btn-primary">
            <FilePlus2 size={17} />
            فاکتور جدید
          </Link>
          <Link to="/payments" className="btn btn-secondary">
            <CreditCard size={17} />
            ثبت پرداخت
          </Link>
          <Link to="/customers" className="btn btn-secondary">
            <UserPlus size={17} />
            مشتری جدید
          </Link>
          {isOwner && (
            <Link to="/prices" className="btn btn-secondary">
              <Coins size={17} />
              ثبت قیمت روز
            </Link>
          )}
        </div>
      </div>

      {kpiLoading ? (
        <SkeletonStatGrid count={isOwner ? 4 : 2} columnsClass={isOwner ? '' : 'cols-2'} />
      ) : isOwner ? (
        <div className="kpi-grid">
          <div className="stat-card">
            <span className="stat-label">
              <span>قیمت 18 عیار (گرم)</span>
              <Coins size={15} className="text-gold" />
            </span>
            <span className="stat-value num">
              {priceQuery.data ? formatRial(priceQuery.data.price18_per_gram) : 'ثبت نشده'}
            </span>
            <span className="stat-meta">
              {priceQuery.data ? `آخرین ثبت: ${formatJalaliDate(priceQuery.data.created_at)}` : 'برای شروع قیمت را ثبت کنید'}
            </span>
          </div>

          <div className="stat-card">
            <span className="stat-label">
              <span>مطالبات از مشتریان (بدهکاران)</span>
              <Scale size={15} className="text-danger" />
            </span>
            <span className="stat-value num text-danger">
              {formatRial(totalsQuery.data?.total_debt || 0)}
            </span>
            <span className="stat-meta">
              بستانکاران: <span className="num">{formatRial(totalsQuery.data?.total_credit || 0)}</span>
            </span>
          </div>

          <div className="stat-card">
            <span className="stat-label">
              <span>سود خالص این ماه</span>
              <TrendingUp size={15} className="text-success" />
            </span>
            <span className={`stat-value num ${plQuery.data?.net_profit < 0 ? 'text-danger' : 'text-success'}`}>
              {formatRial(plQuery.data?.net_profit || 0)}
            </span>
            <span className="stat-meta">
              هزینه‌های ماه: <span className="num">{formatRial(plQuery.data?.expenses_total || 0)}</span>
            </span>
          </div>

          <div className="stat-card">
            <span className="stat-label">
              <span>موجودی کل انبار</span>
              <Warehouse size={15} className="text-gold" />
            </span>
            <span className="stat-value num">{formatWeight(totalStockWeightMg)}</span>
            <span className="stat-meta">
              <span className="num">{totalStockQty}</span> قطعه در{' '}
              <span className="num">{stockRows.length}</span> ردیف کالا
            </span>
          </div>
        </div>
      ) : (
        <div className="kpi-grid cols-2">
          <div className="stat-card">
            <span className="stat-label">
              <span>قیمت 18 عیار (هر گرم)</span>
              <Coins size={15} className="text-gold" />
            </span>
            <span className="stat-value num">
              {priceQuery.data ? formatRial(priceQuery.data.price18_per_gram) : 'ثبت نشده'}
            </span>
            <span className="stat-meta">
              {priceQuery.data
                ? `آخرین به‌روزرسانی: ${formatJalaliDate(priceQuery.data.created_at)}`
                : 'منتظر ثبت قیمت توسط مدیر'}
            </span>
          </div>

          <div className="stat-card">
            <span className="stat-label">
              <span>موجودی فعلی انبار</span>
              <Warehouse size={15} className="text-gold" />
            </span>
            <span className="stat-value num">{formatWeight(totalStockWeightMg)}</span>
            <span className="stat-meta">
              <span className="num">{totalStockQty}</span> قطعه قابل فروش
            </span>
          </div>
        </div>
      )}

      {chequeTotal > 0 && (
        <div className="card" id="due-cheques">
          <div className="card-header">
            <h2>
              چک‌های سررسید تا ۷ روز آینده (<span className="num">{chequeTotal}</span>)
            </h2>
            <Link to="/payments?cheque_status=pending" className="btn btn-ghost btn-sm">
              همه چک‌های در انتظار
              <ArrowLeft size={14} />
            </Link>
          </div>
          <DataTable columns={chequeColumns} rows={chequesQuery.data?.data || []} />
        </div>
      )}

      <div className="card">
        <div className="card-header">
          <h2>نرخ محاسبه‌شده عیارهای رایج</h2>
          <Link to="/prices" className="btn btn-ghost btn-sm">
            تاریخچه قیمت
            <ArrowLeft size={14} />
          </Link>
        </div>
        <div className="card-body">
          <KaratBreakdown
            price18={priceQuery.data?.price18_per_gram || 0}
            karats={priceQuery.data?.karats}
            isLoading={priceQuery.isLoading}
          />
        </div>
      </div>

      <div className="split-grid">
        <div className="card">
          <div className="card-header">
            <h2>آخرین فاکتورها</h2>
            <Link to="/invoices" className="btn btn-ghost btn-sm">
              مشاهده همه
              <ArrowLeft size={14} />
            </Link>
          </div>
          <DataTable
            columns={invoiceColumns}
            rows={invoicesQuery.data?.data || []}
            isLoading={invoicesQuery.isLoading}
            skeletonRows={5}
            emptyTitle="هنوز فاکتوری ثبت نشده است"
            emptyAction={
              <Link to="/invoices/new" className="btn btn-primary btn-sm">
                ثبت اولین فاکتور
              </Link>
            }
          />
        </div>

        <div className="card">
          <div className="card-header">
            <h2>آخرین دریافت‌ها و پرداخت‌ها</h2>
            <Link to="/payments" className="btn btn-ghost btn-sm">
              مشاهده همه
              <ArrowLeft size={14} />
            </Link>
          </div>
          <DataTable
            columns={paymentColumns}
            rows={paymentsQuery.data?.data || []}
            isLoading={paymentsQuery.isLoading}
            skeletonRows={5}
            emptyTitle="هنوز پرداختی ثبت نشده است"
            emptyAction={
              <Link to="/payments" className="btn btn-secondary btn-sm">
                ثبت پرداخت
              </Link>
            }
          />
        </div>
      </div>
    </>
  );
}
