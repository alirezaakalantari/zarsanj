import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Download } from 'lucide-react';
import { Alert } from '../components/Alert';
import { DataTable } from '../components/DataTable';
import { SkeletonStatGrid } from '../components/Skeleton';
import { useLedgerTotals } from '../hooks/useCustomers';
import { useToast } from '../hooks/useToast';
import { formatRial, localizeErrorMessage } from '../services/format';
import { downloadBalancesCsv } from '../services/reportService';

export function BalancesPage() {
  const toast = useToast();
  const [downloading, setDownloading] = useState(false);
  const query = useLedgerTotals(true);

  const data = query.data;
  const netPosition = (data?.total_debt || 0) - (data?.total_credit || 0);

  const handleExportCsv = async () => {
    setDownloading(true);
    try {
      await downloadBalancesCsv();
      toast.success('فایل CSV بدهکاران و بستانکاران دانلود شد.');
    } catch (err) {
      toast.error(localizeErrorMessage(err));
    } finally {
      setDownloading(false);
    }
  };

  const makeColumns = (isDebt) => [
    {
      key: 'name',
      label: 'نام طرف‌حساب',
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
        <span className={`num fw-700 ${isDebt ? 'text-danger' : 'text-success'}`}>
          {formatRial(Math.abs(row.balance_rial))}
        </span>
      ),
    },
  ];

  return (
    <>
      <div className="page-header">
        <div className="page-header-text">
          <h1>بدهکاران و بستانکاران</h1>
          <p className="text-sm text-secondary">جمع کل مطالبات و بدهی‌های فروشگاه به تفکیک طرف‌حساب.</p>
        </div>
        <button
          type="button"
          className="btn btn-secondary"
          disabled={downloading}
          onClick={handleExportCsv}
        >
          <Download size={16} />
          {downloading ? 'در حال دریافت...' : 'خروجی CSV'}
        </button>
      </div>

      {query.isError && <Alert variant="danger">{localizeErrorMessage(query.error)}</Alert>}

      {query.isLoading ? (
        <SkeletonStatGrid count={3} columnsClass="cols-3" />
      ) : (
        <div className="kpi-grid cols-3">
          <div className="stat-card">
            <span className="stat-label">جمع کل طلب از مشتریان (بدهکاران)</span>
            <span className="stat-value num text-danger">{formatRial(data?.total_debt || 0)}</span>
            <span className="stat-meta">
              <span className="num">{data?.debtors?.length || 0}</span> طرف‌حساب بدهکار
            </span>
          </div>
          <div className="stat-card">
            <span className="stat-label">جمع کل بدهی فروشگاه (بستانکاران)</span>
            <span className="stat-value num text-success">{formatRial(data?.total_credit || 0)}</span>
            <span className="stat-meta">
              <span className="num">{data?.creditors?.length || 0}</span> طرف‌حساب بستانکار
            </span>
          </div>
          <div className="stat-card">
            <span className="stat-label">تراز خالص حساب‌ها</span>
            <span className={`stat-value num ${netPosition >= 0 ? 'text-gold' : 'text-danger'}`}>
              {formatRial(netPosition, { signed: true })}
            </span>
            <span className="stat-meta">
              {netPosition >= 0 ? 'فروشگاه در مجموع طلبکار است' : 'فروشگاه در مجموع بدهکار است'}
            </span>
          </div>
        </div>
      )}

      <div className="split-grid">
        <div className="card">
          <div className="card-header">
            <h2 className="text-danger">بدهکاران</h2>
          </div>
          <DataTable
            columns={makeColumns(true)}
            rows={data?.debtors || []}
            rowKey={(row) => row.customer_id}
            isLoading={query.isLoading}
            emptyTitle="مشتری بدهکاری وجود ندارد"
          />
        </div>

        <div className="card">
          <div className="card-header">
            <h2 className="text-success">بستانکاران</h2>
          </div>
          <DataTable
            columns={makeColumns(false)}
            rows={data?.creditors || []}
            rowKey={(row) => row.customer_id}
            isLoading={query.isLoading}
            emptyTitle="مشتری بستانکاری وجود ندارد"
          />
        </div>
      </div>
    </>
  );
}
