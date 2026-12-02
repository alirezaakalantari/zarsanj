# زرسنج (Zarsanj) — راهنمای شروع پروژه برای Claude Code

سامانه‌ی حسابداری طلافروشی. بک‌اند با **Go**، فرانت جدا. مسئول بک‌اند: Alireza (alirezaakalantari).

این فایل همه‌چیز را برای شروع از صفر دارد. پوشه‌ی پروژه فعلاً خالی است و فقط همین فایل در آن هست.

## قواعد کار

- پروژه **تسک‌به‌تسک** جلو می‌رود. فقط همان تسکی را انجام بده که کاربر می‌گوید؛ سراغ تسک‌های بعدی نرو و کد اضافه ننویس.
- فقط روی `backend/` کار کن. پوشه‌ی `frontend/` را دست نزن (فعلاً فقط یک پوشه‌ی خالی است).
- بعد از هر تسک: `gofmt -l .`، `go vet ./...` و `go test ./...` را اجرا کن.
- `README.md` را فقط با چیزهایی که واقعاً در کد وجود دارند به‌روز کن، نه با کارهای آینده.
- هیچ secret ای (توکن، پسورد، `DB_URL` واقعی) داخل کد یا گیت نگذار. همه چیز از env خوانده شود. `.env` در `.gitignore` است.
- پول و وزن طلا را با `int64` نگه دار (ریال و مثلاً میلی‌گرم). **هرگز float برای پول یا وزن استفاده نکن.**
- بدون اجازه‌ی کاربر `git commit` و `git push` نزن.

## قدم صفر: ساخت اسکلت (همین الان انجام بده، بعد بایست)

همه‌ی این کارها را انجام بده و بعد از آن منتظر تسک بعدی کاربر بمان.

### ۱. ساخت پوشه‌ها و ماژول Go

```bash
mkdir -p backend/cmd/server frontend
touch frontend/.gitkeep
cd backend
go mod init github.com/alirezaakalantari/zarsanj/backend
cd ..
git init
```

Go باید نسخه‌ی ۱.۲۲ یا بالاتر باشد (برای الگوی `GET /health` در `http.ServeMux`). با `go version` چک کن.

### ۲. فایل `backend/cmd/server/main.go`

```go
package main

import (
	"encoding/json"
	"log"
	"net/http"
	"os"
)

func main() {
	port := os.Getenv("PORT")
	if port == "" {
		port = "8080"
	}

	mux := http.NewServeMux()
	mux.HandleFunc("GET /health", healthHandler)

	log.Printf("zarsanj backend listening on :%s", port)
	if err := http.ListenAndServe(":"+port, mux); err != nil {
		log.Fatal(err)
	}
}

func healthHandler(w http.ResponseWriter, _ *http.Request) {
	w.Header().Set("Content-Type", "application/json")
	_ = json.NewEncoder(w).Encode(map[string]string{"status": "ok", "service": "zarsanj"})
}
```

### ۳. فایل `.gitignore` (در ریشه‌ی پروژه)

```gitignore
# Go
*.exe
*.test
*.out
/backend/bin/

# Env / secrets
.env
*.env
config.local.*

# Editor / OS
.idea/
.vscode/
.DS_Store

# Frontend
node_modules/
dist/
```

### ۴. فایل `README.md` (در ریشه‌ی پروژه)

````markdown
# زرسنج (Zarsanj)

سامانه حسابداری طلافروشی.

## ساختار

```
zarsanj/
├── backend/    # Go
│   ├── go.mod
│   └── cmd/server/main.go
└── frontend/   # خالی؛ فعلاً کاری روی آن انجام نشده
```

## اجرای بک‌اند

```bash
cd backend
go run ./cmd/server
```

پورت پیش‌فرض `8080` است و با متغیر محیطی `PORT` عوض می‌شود.

فعلاً فقط یک endpoint وجود دارد:

```bash
curl localhost:8080/health
```
````

### ۵. بررسی

```bash
cd backend
gofmt -l .
go vet ./...
go run ./cmd/server &
curl localhost:8080/health   # باید {"service":"zarsanj","status":"ok"} بدهد
kill %1
```

ساختار نهایی باید این باشد:

```
zarsanj/
├── CLAUDE.md
├── .gitignore
├── README.md
├── backend/
│   ├── go.mod
│   └── cmd/server/main.go
└── frontend/
    └── .gitkeep
```

اگر همه چیز درست بود، به کاربر بگو اسکلت آماده است و منتظر تسک ۱ بمان.

## برد ترلو

برد «زرسنج - Backend»: https://trello.com/b/nFvMUo3E/%D8%B2%D8%B1%D8%B3%D9%86%D8%AC-backend
لیست‌ها: Backlog / In Progress / Done. اسکلت (قدم صفر بالا) در Done است و تسک‌های ۱ تا ۱۴ در Backlog.

## تسک‌های بک‌اند (به ترتیب؛ فقط وقتی کاربر گفت)

### 1. ساختار لایه‌ای پروژه + کانفیگ + لاگ
- [ ] پکیج‌ها: `internal/config`, `internal/handler`, `internal/service`, `internal/repository`, `internal/model`
- [ ] خواندن کانفیگ از env (`PORT`, `DB_URL`, `JWT_SECRET`)
- [ ] لاگ ساخت‌یافته با `log/slog`
- [ ] Graceful shutdown (SIGINT/SIGTERM)
- [ ] middleware های پایه: recover، request-id، لاگ درخواست
- [ ] فرمت یکسان پاسخ خطا (JSON)

خروجی: سرور بالا بیاید و `/health` همچنان کار کند.

### 2. اتصال به PostgreSQL + migration
- [ ] درایور `pgx` و connection pool
- [ ] ابزار migration (golang-migrate یا goose)
- [ ] docker-compose برای Postgres محلی
- [ ] `/health` وضعیت دیتابیس را هم چک کند (ping)
- [ ] الگوی repository برای دسترسی به داده

### 3. احراز هویت و نقش‌ها (JWT)
- [ ] جدول `users` (نام، نام کاربری، هش پسورد با bcrypt/argon2، نقش)
- [ ] `POST /auth/login` → access token (JWT)
- [ ] middleware احراز هویت
- [ ] نقش‌ها: مدیر (owner) و فروشنده/صندوقدار
- [ ] ساخت اولین کاربر مدیر (seed یا دستور CLI)

خروجی: endpoint های بعدی فقط با توکن معتبر در دسترس باشند.

### 4. مدیریت مشتریان / طرف‌حساب‌ها
- [ ] جدول `customers` (نام، موبایل، کد ملی اختیاری، آدرس، توضیحات)
- [ ] CRUD: `POST/GET/PUT/DELETE /customers`
- [ ] جستجو (نام/موبایل) و صفحه‌بندی
- [ ] نوع طرف‌حساب: مشتری، تأمین‌کننده (طلاساز/عمده‌فروش)
- [ ] اعتبارسنجی ورودی

### 5. تعریف کالاها (انواع طلا)
- [ ] جدول `items`: نام، دسته (زیورآلات، سکه، شمش، آبشده، دست‌دوم)، عیار، وزن
- [ ] CRUD: `/items`
- [ ] فیلد اجرت (درصدی یا مبلغ ثابت به ازای گرم)
- [ ] کد/بارکد یکتا برای هر قطعه (اختیاری)
- [ ] فیلتر بر اساس دسته و عیار

### 6. قیمت روز طلا
- [ ] جدول `gold_prices` (تاریخ/زمان، قیمت هر گرم ۱۸ عیار، منبع)
- [ ] `POST /prices` (ثبت دستی توسط مدیر) و `GET /prices/latest`
- [ ] محاسبه‌ی قیمت سایر عیارها از روی قیمت پایه
- [ ] تاریخچه‌ی قیمت
- [ ] (بعداً، تسک جدا) دریافت خودکار از منبع خارجی + قیمت آبشده

### 7. موجودی انبار
- [ ] جدول `inventory_movements` (ورود/خروج، کالا، وزن، تعداد، مرجع سند)
- [ ] موجودی هر کالا = جمع حرکت‌ها
- [ ] `GET /inventory` (موجودی فعلی به تفکیک کالا/عیار)
- [ ] جلوگیری از موجودی منفی
- [ ] ثبت دستی موجودی اول دوره

### 8. فاکتور خرید و فروش
- [ ] جداول `invoices` و `invoice_lines`
- [ ] انواع: فروش، خرید، برگشت از فروش
- [ ] محاسبه‌ی ردیف: وزن × قیمت روز + اجرت + سود فروشنده
- [ ] مالیات بر ارزش افزوده (روی اجرت و سود؛ نرخ قابل تنظیم)
- [ ] ثبت فاکتور در یک تراکنش دیتابیس (موجودی و حساب مشتری هم‌زمان آپدیت شوند)
- [ ] شماره‌گذاری خودکار فاکتور
- [ ] `POST/GET /invoices`

### 9. دریافت و پرداخت
- [ ] جدول `payments` (مشتری، مبلغ، روش: نقد/کارت/چک/طلا، تاریخ)
- [ ] دریافت/پرداخت به صورت طلا (وزن و عیار) علاوه بر ریال
- [ ] اتصال پرداخت به فاکتور (کامل یا بخشی)
- [ ] `POST/GET /payments`

### 10. حساب مشتری (بدهکار/بستانکار)
- [ ] تراز هر مشتری به ریال و به گرم طلا
- [ ] `GET /customers/{id}/ledger` (گردش حساب با تاریخ)
- [ ] مانده‌ی بدهکار/بستانکار
- [ ] جمع کل بدهی‌ها و طلب‌ها

### 11. گزارش‌ها
- [ ] گزارش فروش روزانه/ماهانه
- [ ] گزارش سود و زیان
- [ ] گزارش موجودی (گرم به تفکیک عیار)
- [ ] گزارش بدهکاران/بستانکاران
- [ ] بازه‌ی زمانی با query param (`from`/`to`)
- [ ] (اختیاری) خروجی CSV

### 12. تست‌ها
- [ ] unit test برای محاسبات فاکتور، اجرت و مالیات
- [ ] integration test برای repository ها (Postgres واقعی با testcontainers یا compose)
- [ ] تست handler ها با `httptest`
- [ ] بخش محاسبات مالی پوشش تست بالا داشته باشد

### 13. مستندات API (OpenAPI)
- [ ] فایل `openapi.yaml` برای همه‌ی endpoint ها
- [ ] نمایش با Swagger UI یا Scalar
- [ ] این سند قرارداد بین بک و فرانت است

### 14. Docker و CI
- [ ] Dockerfile چندمرحله‌ای برای بک‌اند
- [ ] docker-compose: backend + postgres
- [ ] GitHub Actions: `gofmt`, `go vet`, `go test`, build
- [ ] `.env.example` (بدون مقدار واقعی)
