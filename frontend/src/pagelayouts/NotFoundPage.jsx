import { Link } from 'react-router-dom';
import { Compass } from 'lucide-react';

export function NotFoundPage() {
  return (
    <div className="card">
      <div className="table-empty" style={{ padding: '64px 24px' }}>
        <Compass size={38} className="text-muted" aria-hidden="true" />
        <h1 style={{ fontSize: '1.3rem' }}>صفحه مورد نظر یافت نشد</h1>
        <p className="text-sm text-muted">آدرسی که وارد کرده‌اید در سامانه وجود ندارد.</p>
        <Link to="/" className="btn btn-primary btn-sm" style={{ marginTop: 8 }}>
          بازگشت به داشبورد
        </Link>
      </div>
    </div>
  );
}
