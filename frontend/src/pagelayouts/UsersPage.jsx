import { useState } from 'react';
import { UserPlus } from 'lucide-react';
import { Alert } from '../components/Alert';
import { RoleBadge } from '../components/Badge';
import { Field } from '../components/Field';
import { useToast } from '../hooks/useToast';
import { createUser } from '../services/authService';
import { formatJalaliDateTime, localizeErrorMessage } from '../services/format';
import { validateUserForm } from '../services/validators';

const EMPTY_FORM = {
  name: '',
  username: '',
  password: '',
  role: 'cashier',
};

export function UsersPage() {
  const toast = useToast();
  const [form, setForm] = useState(EMPTY_FORM);
  const [errors, setErrors] = useState({});
  const [submitError, setSubmitError] = useState('');
  const [createdUsers, setCreatedUsers] = useState([]);
  const [isPending, setIsPending] = useState(false);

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
      setCreatedUsers((prev) => [created, ...prev]);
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
          <h1>افزودن کاربر</h1>
          <p className="text-sm text-secondary">ایجاد حساب کاربری جدید برای مدیر یا صندوقدار فروشگاه.</p>
        </div>
      </div>

      <Alert variant="info">
        سرور در حال حاضر فقط قابلیت <strong>ایجاد کاربر جدید</strong> (<code>POST /users</code>) را ارائه می‌دهد و
        فهرست‌گیری یا ویرایش/غیرفعال‌سازی کاربران در API موجود نیست.
      </Alert>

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

      {createdUsers.length > 0 && (
        <div className="card" style={{ maxWidth: 680 }}>
          <div className="card-header">
            <h2>کاربران ایجادشده در این نشست</h2>
          </div>
          <div className="table-scroll">
            <table className="data-table">
              <thead>
                <tr>
                  <th>نام</th>
                  <th>نام کاربری</th>
                  <th>نقش</th>
                  <th>زمان ایجاد</th>
                </tr>
              </thead>
              <tbody>
                {createdUsers.map((u) => (
                  <tr key={u.id}>
                    <td className="fw-600">{u.name}</td>
                    <td className="ltr">{u.username}</td>
                    <td>
                      <RoleBadge role={u.role} />
                    </td>
                    <td className="num text-xs text-muted">{formatJalaliDateTime(u.created_at)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </>
  );
}
