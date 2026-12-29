import { useState } from 'react';
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom';
import {
  BarChart3,
  Coins,
  CreditCard,
  FileText,
  Gem,
  LayoutDashboard,
  LogOut,
  Menu,
  Receipt,
  Scale,
  UserPlus,
  Users,
  Warehouse,
  X,
} from 'lucide-react';
import { BrandLogo } from '../components/BrandLogo';
import { MarketPriceButton } from '../components/MarketPriceButton';
import { SkeletonLine } from '../components/Skeleton';
import { useAuth } from '../hooks/useAuth';
import { useLatestPrice } from '../hooks/usePrices';
import { useHealth } from '../hooks/useReports';
import { formatJalaliDate, formatRial, ROLE_LABELS } from '../services/format';
import { todayTehranISO } from '../services/jalali';

const PAGE_TITLES = [
  { match: (p) => p === '/', title: 'داشبورد' },
  { match: (p) => p.startsWith('/customers/'), title: 'پرونده و گردش حساب طرف‌حساب' },
  { match: (p) => p === '/customers', title: 'مشتریان و تأمین‌کنندگان' },
  { match: (p) => p === '/items', title: 'کالاها' },
  { match: (p) => p === '/prices', title: 'قیمت روز طلا' },
  { match: (p) => p === '/inventory', title: 'موجودی انبار' },
  { match: (p) => p === '/invoices/new', title: 'ثبت فاکتور جدید' },
  { match: (p) => p.startsWith('/invoices/'), title: 'جزئیات فاکتور' },
  { match: (p) => p === '/invoices', title: 'فاکتورها' },
  { match: (p) => p === '/payments', title: 'دریافت و پرداخت' },
  { match: (p) => p === '/balances', title: 'بدهکاران و بستانکاران' },
  { match: (p) => p === '/reports', title: 'گزارش‌ها' },
  { match: (p) => p === '/expenses', title: 'هزینه‌های مغازه' },
  { match: (p) => p === '/users', title: 'کاربران' },
];

export function AppLayout() {
  const [drawerOpen, setDrawerOpen] = useState(false);
  const { user, isOwner, expiringSoon, logout } = useAuth();
  const location = useLocation();
  const priceQuery = useLatestPrice(true);
  const healthQuery = useHealth();

  const currentTitle =
    PAGE_TITLES.find((entry) => entry.match(location.pathname))?.title || 'زرسنج';

  const noPriceRecorded = priceQuery.isError && priceQuery.error?.status === 404;
  const oldPrice = priceQuery.data && todayTehranISO(new Date(priceQuery.data.created_at)) < todayTehranISO();
  const healthOk = healthQuery.data?.status === 'ok' && healthQuery.data?.database === 'ok';
  const healthDown = healthQuery.isError || healthQuery.data?.database === 'down';

  const navItems = [
    { to: '/', label: 'داشبورد', icon: LayoutDashboard, end: true },
    { to: '/invoices', label: 'فاکتورها', icon: FileText },
    { to: '/payments', label: 'دریافت و پرداخت', icon: CreditCard },
    { to: '/customers', label: 'مشتریان', icon: Users },
    { to: '/items', label: 'کالاها', icon: Gem },
    { to: '/prices', label: 'قیمت روز طلا', icon: Coins },
    { to: '/inventory', label: 'موجودی انبار', icon: Warehouse },
  ];

  const ownerItems = [
    { to: '/balances', label: 'بدهکاران و بستانکاران', icon: Scale },
    { to: '/reports', label: 'گزارش‌ها', icon: BarChart3 },
    { to: '/expenses', label: 'هزینه‌های مغازه', icon: Receipt },
    { to: '/users', label: 'کاربران', icon: UserPlus },
  ];

  const closeDrawer = () => setDrawerOpen(false);
  const initials = (user?.name || user?.username || 'ز').trim().charAt(0);

  return (
    <div className="app-shell">
      {drawerOpen && <div className="sidebar-backdrop" onClick={closeDrawer} aria-hidden="true" />}

      <aside className={`sidebar${drawerOpen ? ' open' : ''}`} aria-label="منوی اصلی">
        <div className="sidebar-brand">
          <Link to="/" className="brand-link" onClick={closeDrawer}>
            <BrandLogo size={34} />
            <div className="brand-title">
              <span className="brand-name">زرسنج</span>
              <span className="brand-subtitle">{user?.shop_name || 'حسابداری طلافروشی'}</span>
            </div>
          </Link>
          <button
            type="button"
            className="btn btn-ghost btn-icon sidebar-close-btn"
            onClick={closeDrawer}
            aria-label="بستن منو"
          >
            <X size={18} />
          </button>
        </div>

        <nav className="sidebar-nav">
          <span className="nav-section-label">عملیات روزانه</span>
          {navItems.map(({ to, label, icon: Icon, end }) => (
            <NavLink
              key={to}
              to={to}
              end={end}
              onClick={closeDrawer}
              className={({ isActive }) => `nav-link${isActive ? ' active' : ''}`}
            >
              <Icon size={18} aria-hidden="true" />
              <span>{label}</span>
            </NavLink>
          ))}

          {isOwner && (
            <>
              <span className="nav-section-label">مدیریت و گزارش</span>
              {ownerItems.map(({ to, label, icon: Icon }) => (
                <NavLink
                  key={to}
                  to={to}
                  onClick={closeDrawer}
                  className={({ isActive }) => `nav-link${isActive ? ' active' : ''}`}
                >
                  <Icon size={18} aria-hidden="true" />
                  <span>{label}</span>
                </NavLink>
              ))}
            </>
          )}
        </nav>

        <div className="sidebar-footer">
          <div className="user-chip">
            <div className="user-avatar" aria-hidden="true">
              {initials}
            </div>
            <div className="user-meta">
              <span className="user-name">{user?.name || user?.username}</span>
              <span className="user-role">{ROLE_LABELS[user?.role] || user?.role}</span>
            </div>
          </div>
          <button
            type="button"
            className="btn btn-ghost btn-icon"
            onClick={logout}
            title="خروج از حساب"
            aria-label="خروج از حساب"
          >
            <LogOut size={18} />
          </button>
        </div>
      </aside>

      <div className="main-area">
        <header className="topbar">
          <div className="topbar-start">
            <button
              type="button"
              className="btn btn-ghost btn-icon mobile-menu-btn"
              onClick={() => setDrawerOpen(true)}
              aria-label="باز کردن منو"
            >
              <Menu size={20} />
            </button>
            <h1 className="topbar-title">{currentTitle}</h1>
          </div>

          <div className="topbar-end">
            <Link to="/prices" className="price-pill" title="مشاهده و به‌روزرسانی قیمت روز طلا">
              <Coins size={15} aria-hidden="true" />
              <span className="price-pill-label">18 عیار:</span>
              {priceQuery.isLoading ? (
                <SkeletonLine width={74} height={14} />
              ) : priceQuery.data ? (
                <span className="num">
                  {formatRial(priceQuery.data.price18_per_gram, { showUnit: false })}
                </span>
              ) : (
                <span>ثبت نشده</span>
              )}
            </Link>

            <div
              className="health-dot-wrap"
              title={
                healthQuery.isLoading
                  ? 'در حال بررسی ارتباط با سرور'
                  : healthOk
                    ? 'سرور و دیتابیس متصل هستند'
                    : 'ارتباط با سرور یا دیتابیس برقرار نیست'
              }
            >
              <span className={`health-dot${healthOk ? ' ok' : healthDown ? ' down' : ''}`} />
              <span className="health-text">
                {healthQuery.isLoading ? '...' : healthOk ? 'متصل' : 'قطع'}
              </span>
            </div>
          </div>
        </header>

        {(noPriceRecorded || oldPrice) && (
          <div className="banner-strip no-print" role="status">
            <span>
              {oldPrice
                ? `قیمت طلا مربوط به ${formatJalaliDate(priceQuery.data.created_at)} است؛ پیش از صدور فاکتور آن را به‌روز کنید.`
                : 'هنوز قیمت روز طلای 18 عیار ثبت نشده است؛ برای صدور فاکتور و پرداخت طلایی ابتدا قیمت را ثبت کنید.'}
            </span>
            {isOwner ? (
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                <MarketPriceButton className="btn btn-primary btn-sm" />
                <Link to="/prices" className="btn btn-secondary btn-sm">
                  ثبت دستی
                </Link>
              </div>
            ) : (
              <span className="text-xs fw-600">لطفاً از مدیر فروشگاه بخواهید قیمت را ثبت کند.</span>
            )}
          </div>
        )}

        {expiringSoon && (
          <div className="banner-strip no-print" role="alert">
            <span>نشست کاربری شما تا دقایقی دیگر منقضی می‌شود. لطفاً تغییرات در حال ثبت را ذخیره کنید.</span>
            <button type="button" className="btn btn-secondary btn-sm" onClick={logout}>
              ورود مجدد
            </button>
          </div>
        )}

        <main className="page-content">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
