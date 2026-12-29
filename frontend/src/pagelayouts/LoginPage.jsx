import { useState } from 'react';
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { Alert } from '../components/Alert';
import { BrandLogo } from '../components/BrandLogo';
import { Field } from '../components/Field';
import { useAuth } from '../hooks/useAuth';
import { useHealth } from '../hooks/useReports';
import { localizeErrorMessage } from '../services/format';
import { validateLogin } from '../services/validators';

export function LoginPage() {
  const { isAuthenticated, isInitializing, login } = useAuth();
  const healthQuery = useHealth();
  const navigate = useNavigate();
  const location = useLocation();

  const [form, setForm] = useState({ username: '', password: '' });
  const [errors, setErrors] = useState({});
  const [submitError, setSubmitError] = useState('');
  const [isPending, setIsPending] = useState(false);

  const redirectTo = location.state?.from?.pathname || '/';

  if (!isInitializing && isAuthenticated) {
    return <Navigate to={redirectTo} replace />;
  }

  const handleSubmit = async (e) => {
    e.preventDefault();
    const validationErrors = validateLogin(form);
    setErrors(validationErrors);
    setSubmitError('');
    if (Object.keys(validationErrors).length > 0) return;

    setIsPending(true);
    try {
      await login({
        username: form.username.trim(),
        password: form.password,
      });
      navigate(redirectTo, { replace: true });
    } catch (err) {
      setSubmitError(localizeErrorMessage(err));
    } finally {
      setIsPending(false);
    }
  };

  const healthOk = healthQuery.data?.status === 'ok' && healthQuery.data?.database === 'ok';
  const healthDown = healthQuery.isError || healthQuery.data?.database === 'down';

  return (
    <div className="login-screen">
      <div className="login-card">
        <div className="login-header">
          <BrandLogo size={46} />
          <h1>ورود به زرسنج</h1>
          <p className="text-sm text-secondary">سامانه حسابداری و مدیریت طلافروشی</p>
        </div>

        {submitError && <Alert variant="danger">{submitError}</Alert>}

        <form className="form-stack" onSubmit={handleSubmit} noValidate>
          <Field label="نام کاربری" htmlFor="login-username" required error={errors.username}>
            <input
              id="login-username"
              type="text"
              className={`input ltr${errors.username ? ' has-error' : ''}`}
              autoComplete="username"
              placeholder="admin"
              value={form.username}
              onChange={(e) => setForm((f) => ({ ...f, username: e.target.value }))}
              disabled={isPending}
            />
          </Field>

          <Field label="رمز عبور" htmlFor="login-password" required error={errors.password}>
            <input
              id="login-password"
              type="password"
              className={`input ltr${errors.password ? ' has-error' : ''}`}
              autoComplete="current-password"
              value={form.password}
              onChange={(e) => setForm((f) => ({ ...f, password: e.target.value }))}
              disabled={isPending}
            />
          </Field>

          <button type="submit" className="btn btn-primary btn-full" disabled={isPending}>
            {isPending ? 'در حال ورود...' : 'ورود به سامانه'}
          </button>
        </form>

        <p className="text-sm" style={{ textAlign: 'center' }}>
          فروشگاه جدید دارید؟ <Link to="/signup">ثبت‌نام کنید</Link>
        </p>

        <div className="login-footer">
          <span className="health-dot-wrap" style={{ border: 'none', background: 'transparent' }}>
            <span className={`health-dot${healthOk ? ' ok' : healthDown ? ' down' : ''}`} />
            <span>
              {healthQuery.isLoading
                ? 'در حال بررسی وضعیت سرور...'
                : healthOk
                  ? 'سرور و دیتابیس آماده است'
                  : 'سرور در دسترس نیست'}
            </span>
          </span>
        </div>
      </div>
    </div>
  );
}
