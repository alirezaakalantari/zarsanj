import { useState } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import { Alert } from '../components/Alert';
import { BrandLogo } from '../components/BrandLogo';
import { Field } from '../components/Field';
import { useAuth } from '../hooks/useAuth';
import { localizeErrorMessage } from '../services/format';
import { validateSignup } from '../services/validators';

const FIELDS = [
  { key: 'shop_name', label: 'نام فروشگاه', autoComplete: 'organization' },
  { key: 'name', label: 'نام و نام خانوادگی', autoComplete: 'name' },
  { key: 'username', label: 'نام کاربری', autoComplete: 'username', ltr: true, hint: '3 تا 50 کاراکتر' },
  { key: 'password', label: 'رمز عبور', autoComplete: 'new-password', ltr: true, type: 'password', hint: 'حداقل 8 کاراکتر' },
  { key: 'password2', label: 'تکرار رمز عبور', autoComplete: 'new-password', ltr: true, type: 'password' },
];

export function SignupPage() {
  const { isAuthenticated, isInitializing, signup } = useAuth();
  const navigate = useNavigate();
  const [form, setForm] = useState({ shop_name: '', name: '', username: '', password: '', password2: '' });
  const [errors, setErrors] = useState({});
  const [submitError, setSubmitError] = useState('');
  const [isPending, setIsPending] = useState(false);

  if (!isInitializing && isAuthenticated) {
    return <Navigate to="/" replace />;
  }

  const handleSubmit = async (e) => {
    e.preventDefault();
    const validationErrors = validateSignup(form);
    setErrors(validationErrors);
    setSubmitError('');
    if (Object.keys(validationErrors).length > 0) return;

    setIsPending(true);
    try {
      await signup({
        shop_name: form.shop_name.trim(),
        name: form.name.trim(),
        username: form.username.trim(),
        password: form.password,
      });
      navigate('/', { replace: true });
    } catch (err) {
      setSubmitError(localizeErrorMessage(err));
    } finally {
      setIsPending(false);
    }
  };

  return (
    <div className="login-screen">
      <div className="login-card">
        <div className="login-header">
          <BrandLogo size={46} />
          <h1>ساخت حساب فروشگاه</h1>
          <p className="text-sm text-secondary">فروشگاه شما خالی شروع می‌شود و اطلاعاتش جدا از بقیه ذخیره می‌ماند.</p>
        </div>

        {submitError && <Alert variant="danger">{submitError}</Alert>}

        <form className="form-stack" onSubmit={handleSubmit} noValidate>
          {FIELDS.map(({ key, label, hint, ltr, type = 'text', autoComplete }) => (
            <Field key={key} label={label} htmlFor={`signup-${key}`} required error={errors[key]} hint={hint}>
              <input
                id={`signup-${key}`}
                type={type}
                className={`input${ltr ? ' ltr' : ''}${errors[key] ? ' has-error' : ''}`}
                autoComplete={autoComplete}
                value={form[key]}
                onChange={(e) => setForm((f) => ({ ...f, [key]: e.target.value }))}
                disabled={isPending}
              />
            </Field>
          ))}

          <button type="submit" className="btn btn-primary btn-full" disabled={isPending}>
            {isPending ? 'در حال ساخت حساب...' : 'ساخت حساب و ورود'}
          </button>
        </form>

        <p className="login-footer text-sm">
          حساب دارید؟&nbsp;<Link to="/login">وارد شوید</Link>
        </p>
      </div>
    </div>
  );
}
