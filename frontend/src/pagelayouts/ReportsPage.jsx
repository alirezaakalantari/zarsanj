import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Download } from 'lucide-react';
import { Alert } from '../components/Alert';
import { DataTable } from '../components/DataTable';
import { DateRangeFilter } from '../components/DateRangeFilter';
import { Field } from '../components/Field';
import { SalesBarChart } from '../components/SalesBarChart';
import { SkeletonChart, SkeletonStatGrid } from '../components/Skeleton';
import {
  useBalancesReport,
  useInventoryReport,
  useProfitLossReport,
  useSalesReport,
} from '../hooks/useReports';
import { useToast } from '../hooks/useToast';
import {
  formatJalaliDate,
  formatRial,
  formatWeight,
  localizeErrorMessage,
} from '../services/format';
import { currentTehranMonthRange } from '../services/jalali';
import { downloadBalancesCsv, downloadSalesCsv } from '../services/reportService';

export function ReportsPage() {
  const toast = useToast();
  const defaultRange = currentTehranMonthRange();

  const [tab, setTab] = useState('sales');
  const [from, setFrom] = useState(defaultRange.from);
  const [to, setTo] = useState(defaultRange.to);
  const [group, setGroup] = useState('day');
  const [downloading, setDownloading] = useState(false);

  const rangeParams = { from, to };
  const salesQuery = useSalesReport({ ...rangeParams, group }, tab === 'sales');
  const plQuery = useProfitLossReport(rangeParams, tab === 'profit-loss');
  const invQuery = useInventoryReport(tab === 'inventory');
  const balQuery = useBalancesReport(tab === 'balances');

  const handleDownloadSales = async () => {
    setDownloading(true);
    try {
      await downloadSalesCsv({ from, to, group });
      toast.success('گزارش فروش (CSV) دانلود شد.');
    } catch (err) {
      toast.error(localizeErrorMessage(err));
    } finally {
      setDownloading(false);
    }
  };

  const handleDownloadBalances = async () => {
    setDownloading(true);
    try {
      await downloadBalancesCsv();
      toast.success('گزارش بدهکاران/بستانکاران (CSV) دانلود شد.');
    } catch (err) {
      toast.error(localizeErrorMessage(err));
    } finally {
      setDownloading(false);
    }
  };

  const salesColumns = [
    {
      key: 'period',
      label: 'دوره',
      render: (row) => <span className="num fw-600">{formatJalaliDate(row.period)}</span>,
    },
    {
      key: 'invoice_count',
      label: 'تعداد فاکتور',
      render: (row) => <span className="num">{row.invoice_count}</span>,
    },
    {
      key: 'sales_total',
      label: 'فروش ناخالص',
      align: 'end',
      render: (row) => <span className="num">{formatRial(row.sales_total)}</span>,
    },
    {
      key: 'returns_total',
      label: 'برگشت از فروش',
      align: 'end',
      render: (row) => <span className="num text-danger">{formatRial(row.returns_total)}</span>,
    },
    {
      key: 'net_total',
      label: 'فروش خالص',
      align: 'end',
      render: (row) => <span className="num fw-700 text-success">{formatRial(row.net_total)}</span>,
    },
  ];

  const invTotalWeight = invQuery.data?.total_weight_mg || 0;
  const karatColumns = [
    {
      key: 'karat',
      label: 'عیار',
      render: (row) => <span className="num fw-700">{row.karat} عیار</span>,
    },
    {
      key: 'quantity',
      label: 'تعداد کل',
      render: (row) => <span className="num">{row.quantity}</span>,
    },
    {
      key: 'weight_mg',
      label: 'وزن کل',
      render: (row) => <span className="num fw-600">{formatWeight(row.weight_mg)}</span>,
    },
    {
      key: 'share',
      label: 'سهم از موجودی',
      render: (row) => {
        const pct = invTotalWeight > 0 ? Math.round((row.weight_mg / invTotalWeight) * 100) : 0;
        return (
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 140 }}>
            <div className="progress-track" style={{ flex: 1 }}>
              <div className="progress-fill gold" style={{ width: `${pct}%` }} />
            </div>
            <span className="num text-xs text-secondary">{pct}%</span>
          </div>
        );
      },
    },
  ];

  const balanceColumns = [
    {
      key: 'name',
      label: 'طرف‌حساب',
      render: (row) => (
        <Link to={`/customers/${row.customer_id}`} className="fw-600">
          {row.name}
        </Link>
      ),
    },
    {
      key: 'mobile',
      label: 'موبایل',
      render: (row) => <span className="num text-secondary">{row.mobile || '—'}</span>,
    },
    {
      key: 'balance_rial',
      label: 'مانده (ریال)',
      align: 'end',
      render: (row) => (
        <span className={`num fw-700 ${row.balance_rial > 0 ? 'text-danger' : 'text-success'}`}>
          {formatRial(row.balance_rial, { signed: true })}
        </span>
      ),
    },
  ];

  return (
    <>
      <div className="page-header">
        <div className="page-header-text">
          <h1>گزارش‌ها</h1>
          <p className="text-sm text-secondary">گزارش فروش، سود و زیان، موجودی به تفکیک عیار و مانده طرف‌حساب‌ها.</p>
        </div>
      </div>

      <div className="tabs" role="tablist">
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'sales'}
          className={`tab-btn${tab === 'sales' ? ' active' : ''}`}
          onClick={() => setTab('sales')}
        >
          فروش دوره‌ای
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'profit-loss'}
          className={`tab-btn${tab === 'profit-loss' ? ' active' : ''}`}
          onClick={() => setTab('profit-loss')}
        >
          سود و زیان
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'inventory'}
          className={`tab-btn${tab === 'inventory' ? ' active' : ''}`}
          onClick={() => setTab('inventory')}
        >
          موجودی به تفکیک عیار
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'balances'}
          className={`tab-btn${tab === 'balances' ? ' active' : ''}`}
          onClick={() => setTab('balances')}
        >
          بدهکاران و بستانکاران
        </button>
      </div>

      {(tab === 'sales' || tab === 'profit-loss') && (
        <div className="card">
          <div className="card-body compact">
            <div className="toolbar" style={{ justifyContent: 'space-between' }}>
              <div className="toolbar">
                <DateRangeFilter
                  idPrefix="rep"
                  from={from}
                  to={to}
                  onFromChange={setFrom}
                  onToChange={setTo}
                  onReset={() => {
                    const r = currentTehranMonthRange();
                    setFrom(r.from);
                    setTo(r.to);
                  }}
                />
                {tab === 'sales' && (
                  <Field label="گروه‌بندی" htmlFor="rep-group">
                    <select
                      id="rep-group"
                      className="select"
                      value={group}
                      onChange={(e) => setGroup(e.target.value)}
                    >
                      <option value="day">روزانه</option>
                      <option value="month">ماهانه</option>
                    </select>
                  </Field>
                )}
              </div>
              {tab === 'sales' && (
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  disabled={downloading}
                  onClick={handleDownloadSales}
                >
                  <Download size={15} />
                  {downloading ? 'در حال دریافت...' : 'خروجی CSV'}
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {tab === 'sales' && (
        <>
          {salesQuery.isError && <Alert variant="danger">{localizeErrorMessage(salesQuery.error)}</Alert>}
          <div className="card">
            <div className="card-header">
              <h2>نمودار فروش خالص</h2>
            </div>
            <div className="card-body">
              {salesQuery.isLoading ? (
                <SkeletonChart />
              ) : (
                <SalesBarChart rows={salesQuery.data?.data || []} />
              )}
            </div>
          </div>
          <div className="card">
            <div className="card-header">
              <h2>جدول فروش</h2>
            </div>
            <DataTable
              columns={salesColumns}
              rows={salesQuery.data?.data || []}
              rowKey={(row, idx) => row.period || idx}
              isLoading={salesQuery.isLoading}
              emptyTitle="در این بازه فروشی ثبت نشده است"
            />
          </div>
        </>
      )}

      {tab === 'profit-loss' && (
        <>
          {plQuery.isError && <Alert variant="danger">{localizeErrorMessage(plQuery.error)}</Alert>}
          {plQuery.isLoading ? (
            <SkeletonStatGrid count={4} />
          ) : plQuery.data ? (
            <>
              <div className="kpi-grid">
                <div className="stat-card">
                  <span className="stat-label">سود خالص (پس از هزینه‌ها)</span>
                  <span
                    className={`stat-value num ${plQuery.data.net_profit < 0 ? 'text-danger' : 'text-success'}`}
                  >
                    {formatRial(plQuery.data.net_profit)}
                  </span>
                </div>
                <div className="stat-card">
                  <span className="stat-label">سود ناخالص (اجرت + سود)</span>
                  <span className="stat-value num">{formatRial(plQuery.data.net_margin)}</span>
                </div>
                <div className="stat-card">
                  <span className="stat-label">هزینه‌های مغازه</span>
                  <span className="stat-value num text-danger">{formatRial(plQuery.data.expenses_total)}</span>
                </div>
                <div className="stat-card">
                  <span className="stat-label">مالیات بر ارزش افزوده</span>
                  <span className="stat-value num">{formatRial(plQuery.data.vat_collected)}</span>
                </div>
              </div>
              <div className="card">
                <div className="card-header">
                  <h2>جزئیات گردش مالی دوره</h2>
                </div>
                <div className="card-body">
                  <div className="invoice-summary-box" style={{ maxWidth: 520, margin: 0 }}>
                    <div className="summary-row">
                      <span>ارزش طلای فروش‌رفته</span>
                      <span className="num fw-600">{formatRial(plQuery.data.sales_gold)}</span>
                    </div>
                    <div className="summary-row">
                      <span>ارزش طلای برگشت از فروش</span>
                      <span className="num text-danger">{formatRial(plQuery.data.returns_gold)}</span>
                    </div>
                    <div className="summary-row">
                      <span>جمع خریدها</span>
                      <span className="num">{formatRial(plQuery.data.purchases_total)}</span>
                    </div>
                    <div className="summary-row">
                      <span>درآمد اجرت</span>
                      <span className="num">{formatRial(plQuery.data.wage_income)}</span>
                    </div>
                    <div className="summary-row">
                      <span>سود فروشنده</span>
                      <span className="num">{formatRial(plQuery.data.profit_income)}</span>
                    </div>
                    <div className="summary-row">
                      <span>مالیات جمع‌آوری‌شده</span>
                      <span className="num">{formatRial(plQuery.data.vat_collected)}</span>
                    </div>
                    <div className="summary-row">
                      <span>هزینه‌های مغازه</span>
                      <span className="num text-danger">{formatRial(-plQuery.data.expenses_total)}</span>
                    </div>
                    <div className="summary-row total">
                      <span>سود خالص (اجرت + سود − هزینه‌ها)</span>
                      <span className="num text-gold">{formatRial(plQuery.data.net_profit)}</span>
                    </div>
                  </div>
                </div>
              </div>
            </>
          ) : null}
        </>
      )}

      {tab === 'inventory' && (
        <>
          {invQuery.isError && <Alert variant="danger">{localizeErrorMessage(invQuery.error)}</Alert>}
          <div className="card">
            <div className="card-header">
              <h2>وزن کل موجودی انبار به تفکیک عیار</h2>
              <span className="num fw-700 text-gold">
                {invQuery.isLoading ? '...' : formatWeight(invTotalWeight)}
              </span>
            </div>
            <DataTable
              columns={karatColumns}
              rows={invQuery.data?.karats || []}
              rowKey={(row) => row.karat}
              isLoading={invQuery.isLoading}
              emptyTitle="موجودی‌ای در انبار ثبت نشده است"
            />
          </div>
        </>
      )}

      {tab === 'balances' && (
        <>
          {balQuery.isError && <Alert variant="danger">{localizeErrorMessage(balQuery.error)}</Alert>}
          <div className="card">
            <div className="card-header">
              <h2>گزارش بدهکاران و بستانکاران</h2>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                disabled={downloading}
                onClick={handleDownloadBalances}
              >
                <Download size={15} />
                {downloading ? 'در حال دریافت...' : 'خروجی CSV'}
              </button>
            </div>
            <div className="card-body">
              {balQuery.isLoading ? (
                <SkeletonStatGrid count={2} columnsClass="cols-2" />
              ) : (
                <div className="kpi-grid cols-2">
                  <div className="stat-card">
                    <span className="stat-label">جمع بدهکاران</span>
                    <span className="stat-value num text-danger">
                      {formatRial(balQuery.data?.total_debt || 0)}
                    </span>
                  </div>
                  <div className="stat-card">
                    <span className="stat-label">جمع بستانکاران</span>
                    <span className="stat-value num text-success">
                      {formatRial(balQuery.data?.total_credit || 0)}
                    </span>
                  </div>
                </div>
              )}
            </div>
            <DataTable
              columns={balanceColumns}
              rows={[...(balQuery.data?.debtors || []), ...(balQuery.data?.creditors || [])]}
              rowKey={(row) => row.customer_id}
              isLoading={balQuery.isLoading}
              emptyTitle="هیچ مانده باز وجود ندارد"
            />
          </div>
        </>
      )}
    </>
  );
}
