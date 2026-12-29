# زرسنج (Zarsanj)

سامانه حسابداری طلافروشی. بک‌اند با Go، دیتابیس PostgreSQL.

**برای تیم فرانت:** قرارداد API در [`backend/api/openapi.yaml`](backend/api/openapi.yaml) است. بعد از اجرای سرور، مستندات تعاملی در `http://localhost:8080/docs` و خود فایل در `/openapi.yaml` در دسترس است.

## ساختار

```
zarsanj/
├── backend/                  # Go
│   ├── api/                  # openapi.yaml (قرارداد API)
│   ├── cmd/server/           # سرور HTTP
│   ├── cmd/migrate/          # migrate up|down|status
│   ├── cmd/seed-admin/       # ساخت فروشگاه و کاربر مدیر آن
│   ├── cmd/seed-demo/        # داده نمایشی (فقط روی دیتابیس خالی)
│   ├── Dockerfile
│   └── internal/
│       ├── config/           # خواندن کانفیگ از env
│       ├── handler/          # handler ها، middleware، احراز هویت، فرمت خطا
│       ├── service/          # منطق کسب‌وکار (اعتبارسنجی، فاکتور، پرداخت، گزارش)
│       ├── repository/       # دسترسی به داده (الگوی DBTX)
│       ├── demo/             # ساخت داده نمایشی
│       ├── model/            # مدل‌ها و محاسبات مالی
│       └── platform/postgres/  # pool و migration ها (goose)
├── docker-compose.yml        # PostgreSQL (و اختیاری خود بک‌اند)
├── .github/workflows/ci.yml  # بک‌اند، فرانت و تست سرتاسری
├── .env.example
└── frontend/                 # فرانت
```

## اجرا

```bash
cp .env.example .env          # مقدارها را عوض کن (به‌خصوص JWT_SECRET و رمزها)؛ .env در گیت نیست
docker compose up -d --wait postgres   # PostgreSQL محلی روی POSTGRES_PORT (پیش‌فرض 5433)
set -a; . ./.env; set +a      # بک‌اند خودش .env نمی‌خواند، متغیرها باید در محیط باشند
cd backend
go run ./cmd/migrate up
ADMIN_USERNAME=admin ADMIN_PASSWORD='یک-رمز-قوی' go run ./cmd/seed-admin   # فقط بار اول
go run ./cmd/server
```

یا همه‌چیز با Docker: `docker compose up -d --build --wait` (بک‌اند خودش migration ها را اجرا می‌کند؛ کاربر مدیر را با `seed-admin` بسازید).

متغیرهای محیطی: `DB_URL` و `JWT_SECRET` (حداقل ۱۶ کاراکتر) اجباری‌اند. `PORT` (پیش‌فرض `8080`)، `VAT_BPS` (نرخ مالیات به صدم درصد، پیش‌فرض `1000` یعنی ۱۰٪) `CORS_ORIGIN` (پیش‌فرض `*`) و `MARKET_PRICE_URL` (منبع قیمت بازار، پیش‌فرض tgju.org) اختیاری‌اند.

## تست

```bash
cd backend
gofmt -l . && go vet ./... && go test ./...
```

تست‌های integration با `TEST_DB_URL` (یک دیتابیس جدا، مثل `zarsanj_test`؛ جدول‌هایش هر بار خالی می‌شود) روی PostgreSQL واقعی اجرا می‌شوند. بدون آن این تست‌ها skip می‌شوند.

تست سرتاسری (فرانت + بک‌اند + PostgreSQL در مرورگر واقعی):

```bash
cd frontend
npm ci
npm run test:e2e   # تست خودکار
npm run local      # همان محیط برای بررسی دستی در http://localhost:5190 (Ctrl+C برای توقف)
npm run demo       # همان محیط با داده نمایشی ساختگی، برای ارائه
npm run app        # مثل demo، ولی اطلاعات بعد از توقف هم می‌ماند (پوشه .data)
```

سه دستور اول یک PostgreSQL موقت می‌سازند و در پایان پاک می‌کنند. `npm run app` اطلاعات را در پوشه `.data` نگه می‌دارد. برای همه Go، فایل‌های اجرایی PostgreSQL (مسیر دلخواه با `PG_BIN`) و مرورگر Edge (یا Chrome در لینوکس/مک) لازم است.

## قراردادها

- پول به **ریال** و وزن به **میلی‌گرم**، هر دو `int64`. هیچ‌جا float نیست.
- هر ثبت‌نام (`POST /auth/signup`) یک فروشگاه جدا و خالی می‌سازد. هر کاربر فقط داده فروشگاه خودش را می‌بیند؛ نام کاربری در کل سامانه یکتاست و شماره فاکتور هر فروشگاه از ۱ شروع می‌شود.
- سرور هر ۱۰ دقیقه (`MARKET_PRICE_MINUTES`، صفر یعنی خاموش) قیمت بازار را از tgju.org می‌خواند و اگر عوض شده باشد برای فروشگاه‌هایی که روی حالت خودکارند ثبت می‌کند. با ثبت قیمت دستی، فروشگاه به حالت دستی می‌رود و تا مدیر حالت خودکار را روشن نکند (`PUT /prices/auto`) قیمتش عوض نمی‌شود. `POST /prices/market` همان لحظه قیمت بازار را ثبت می‌کند.
- قیمت طلا: ریال به ازای هر گرم **۱۸ عیار**؛ عیارهای دیگر `قیمت × عیار ÷ ۱۸`.
- اجرت درصدی و سود فروشنده به صدم درصد (`700` = ۷٪) روی مبلغ طلا. مالیات روی (اجرت + سود) فروش و برگشت از فروش.
- چک با وضعیت `pending` ثبت می‌شود و تا وقتی برگشت نخورده پرداخت حساب می‌شود. مدیر آن را یک‌بار `cleared` یا `bounced` می‌کند؛ با برگشت، بدهی مشتری و مانده فاکتور برمی‌گردد.
- مانده اول دوره مشتری (`opening_balance`) علامت دفتر را دارد: مثبت یعنی مشتری بدهکار است. سقف اعتبار (`credit_limit`) فقط هشدار می‌دهد و جلوی فروش را نمی‌گیرد؛ صفر یعنی بدون سقف. هر دو را فقط مدیر تغییر می‌دهد.
- سود خالص (`net_profit`) = اجرت + سود فروشنده − هزینه‌های مغازه.
- احراز هویت: `POST /auth/login` توکن JWT می‌دهد؛ به‌صورت `Authorization: Bearer <token>` بفرستید. نقش‌ها: `owner` و `cashier`.
- خطاها همیشه `{"error":{"code":"...","message":"..."}}`. لیست‌ها `{"data":[...],"total":N,"limit":L,"offset":O}`.
- تاریخ‌ها میلادی و ISO؛ تبدیل به شمسی با فرانت است. پارامتر `from`/`to` به‌صورت `YYYY-MM-DD` (به وقت تهران، شامل خود روز).
- لاگ‌ها JSON هستند (`log/slog`). با SIGINT/SIGTERM سرور به‌آرامی خاموش می‌شود.

## endpoint ها

همه به‌جز `/health` و `/auth/login` توکن می‌خواهند. جزئیات کامل در OpenAPI.

| مسیر | توضیح |
|---|---|
| `GET /health` | وضعیت سرور و دیتابیس |
| `POST /auth/signup` | فروشگاه جدید با کاربر مدیر |
| `POST /auth/login`, `GET /auth/me`, `GET /users`, `POST /users` (مدیر) | ورود و کاربران |
| `/customers` (+ `/{id}`, `/{id}/ledger`) | مشتری و تأمین‌کننده: CRUD، جستجو، صفحه‌بندی، حساب |
| `/items` (+ `/{id}`) | کالا: CRUD و فیلتر دسته/عیار (نوشتن فقط مدیر) |
| `GET /prices/auto`, `PUT /prices/auto` (مدیر) | حالت قیمت: خودکار یا دستی |
| `POST /prices/market` (مدیر) | خواندن و ثبت قیمت روز بازار |
| `POST /prices` (مدیر), `GET /prices`, `GET /prices/latest` | قیمت روز و تاریخچه |
| `GET /inventory`, `GET /inventory/movements`, `POST /inventory/opening` (مدیر) | موجودی انبار |
| `POST /invoices`, `GET /invoices`, `GET /invoices/{id}` | فاکتور فروش، خرید، برگشت از فروش |
| `POST /payments`, `GET /payments`, `GET /payments/{id}` | دریافت و پرداخت (نقد، کارت، چک، طلا)؛ فیلتر چک با `cheque_status` و `cheque_due_to` |
| `POST /payments/{id}/cheque` (مدیر) | ثبت وصول یا برگشت چک |
| `GET /expenses`, `POST /expenses`, `DELETE /expenses/{id}` (مدیر) | هزینه‌های مغازه |
| `GET /ledger/totals` (مدیر) | جمع بدهی‌ها و طلب‌ها |
| `GET /reports/sales`, `/profit-loss`, `/inventory`, `/balances` (مدیر) | گزارش‌ها؛ فروش و بدهکاران با `?format=csv` خروجی CSV هم دارند |

```bash
curl localhost:8080/health
# {"database":"ok","service":"zarsanj","status":"ok"}   (اگر دیتابیس در دسترس نباشد: 503 و "database":"down")
```
