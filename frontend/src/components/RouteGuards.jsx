import { Link, Navigate, useLocation } from 'react-router-dom';
import { ShieldAlert } from 'lucide-react';
import { useAuth } from '../hooks/useAuth';
import { AppShellSkeleton } from './Skeleton';

export function ProtectedRoute({ children }) {
  const { isAuthenticated, isInitializing } = useAuth();
  const location = useLocation();

  if (isInitializing) {
    return <AppShellSkeleton />;
  }

  if (!isAuthenticated) {
    return <Navigate to="/login" replace state={{ from: location }} />;
  }

  return children;
}

export function RoleRoute({ role = 'owner', children }) {
  const { user } = useAuth();

  if (user?.role !== role) {
    return (
      <div className="card">
        <div className="table-empty" style={{ padding: '56px 24px' }}>
          <ShieldAlert size={36} className="text-warning" />
          <p className="table-empty-title">دسترسی محدود شده است</p>
          <p className="text-sm text-muted">
            این بخش فقط برای کاربر با نقش مدیر در دسترس است.
          </p>
          <Link to="/" className="btn btn-secondary btn-sm" style={{ marginTop: 8 }}>
            بازگشت به داشبورد
          </Link>
        </div>
      </div>
    );
  }

  return children;
}
