import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { UserPlus } from 'lucide-react';
import { Alert } from '../components/Alert';
import { RoleBadge } from '../components/Badge';
import { DataTable } from '../components/DataTable';
import { Field } from '../components/Field';
import { useToast } from '../hooks/useToast';
import { createUser, listUsers } from '../services/authService';
import { formatJalaliDateTime, localizeErrorMessage } from '../services/format';
import { queryKeys } from '../services/queryKeys';
import { validateUserForm } from '../services/validators';

const EMPTY_FORM = {
  name: '',
  username: '',
  password: '',
  role: 'cashier',
};

const COLUMNS = [
  { key: 'name', label: 'نام', render: (row) => <span className="fw-600">{row.name}</span> },
  { key: 'username', label: 'نام کاربری', render: (row) => <span className="ltr">{row.username}</span> },
  { key: 'role', label: 'نقش', render: (row) => <RoleBadge role={row.role} /> },
  {
    key: 'created_at',
    label: 'زمان ایجاد',
    render: (row) => <span className="num text-xs text-muted">{formatJalaliDateTime(row.created_at)}</span>,
  },
];

export function UsersPage() {
  const toast = useToast();
  const [form, setForm] = useState(EMPTY_FORM);
  const [errors, setErrors] = useState({});
  const [submitError, setSubmitError] = useState('');
  const [isPending, setIsPending] = useState(false);
  const qc = useQueryClient();
  const query = useQuery({ queryKey: queryKeys.users, queryFn: listUsers });

  const handleSubmit = async (e) => {
    e.preventDefault();
    const errs = validateUserForm(form);
    setErrors(errs);
    setSubmitError('');
    if (Object.keys(errs).length > 0) return;

    setIsPending(true);
    try {
      const created = await createUser({
        name: form.name.trim(),
        username: form.username.trim(),
        password: form.password,
        role: form.role,
      });
      qc.invalidateQueries({ queryKey: queryKeys.users });
      setForm(EMPTY_FORM);
      toast.success(`کاربر «${created.name}» با موفقیت ایجاد شد.`);
    } catch (err) {
      setSubmitError(localizeErrorMessage(err));
    } finally {
      setIsPending(false);
    }
  };

  return (
    <>
      <div className="page-header">
        <div className="page-header-text">
          <h1>کاربران</h1>
          <p className="text-sm text-secondary">حساب‌های مدیر و فروشنده فروشگاه و سطح دسترسی هر کدام.</p>
        </div>
      </div>

      <div className="card" style={{ maxWidth: 680 }}>
        <div className="card-header">
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <UserPlus size={18} className="text-gold" />
            <h2>مشخصات کاربر جدید</h2>
          </div>
        </div>
        <div className="card-body">
          <form className="form-stack" onSubmit={handleSubmit} noValidate>
            {submitError && <Alert variant="danger">{submitError}</Alert>}
            <div className="form-grid">
              <Field label="نام و نام خانوادگی" htmlFor="u-name" required error={errors.name}>
                <input
                  id="u-name"
                  type="text"
                  className={`input${errors.name ? ' has-error' : ''}`}
                  value={form.name}
                  onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
                  disabled={isPending}
                />
              </Field>
              <Field label="نقش" htmlFor="u-role" required error={errors.role}>
                <select
                  id="u-role"
                  className="select"
                  value={form.role}
                  onChange={(e) => setForm((f) => ({ ...f, role: e.target.value }))}
                  disabled={isPending}
                >
                  <option value="cashier">فروشنده / صندوقدار</option>
                  <option value="owner">مدیر</option>
                </select>
              </Field>
              <Field
                label="نام کاربری"
                htmlFor="u-username"
                required
                error={errors.username}
                hint="3 تا 50 کاراکتر"
              >
                <input
                  id="u-username"
                  type="text"
                  autoComplete="off"
                  className={`input ltr${errors.username ? ' has-error' : ''}`}
                  value={form.username}
                  onChange={(e) => setForm((f) => ({ ...f, username: e.target.value }))}
                  disabled={isPending}
                />
              </Field>
              <Field
                label="رمز عبور"
                htmlFor="u-password"
                required
                error={errors.password}
                hint="حداقل 8 و حداکثر 72 کاراکتر"
              >
                <input
                  id="u-password"
                  type="password"
                  autoComplete="new-password"
                  className={`input ltr${errors.password ? ' has-error' : ''}`}
                  value={form.password}
                  onChange={(e) => setForm((f) => ({ ...f, password: e.target.value }))}
                  disabled={isPending}
                />
              </Field>
            </div>
            <div className="form-actions">
              <button type="submit" className="btn btn-primary" disabled={isPending}>
                {isPending ? 'در حال ایجاد...' : 'ایجاد کاربر'}
              </button>
            </div>
          </form>
        </div>
      </div>

      {query.isError && <Alert variant="danger">{localizeErrorMessage(query.error)}</Alert>}
      <div className="card" style={{ maxWidth: 680 }}>
        <div className="card-header">
          <h2>کاربران فعلی</h2>
        </div>
        <DataTable columns={COLUMNS} rows={query.data?.data || []} isLoading={query.isLoading} />
      </div>
    </>
  );
}
