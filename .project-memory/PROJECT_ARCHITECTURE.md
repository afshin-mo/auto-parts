# PROJECT_ARCHITECTURE

## Backend (`backend/`) — package `auto-parts-api`
- NestJS 11، TypeScript 5.7، Prisma 5.22 + PostgreSQL، Passport-JWT، bcrypt، helmet، compression، @nestjs/throttler، @nestjs/swagger، class-validator، joi، jalaali-js
- تست: Jest 29 (`*.spec.ts` در `src`)، e2e با `test/jest-e2e.json`؛ Lint: ESLint 9 + Prettier
- اسکریپت‌ها: `build`, `start:dev`, `start:prod`, `lint`, `test`, `test:e2e`, `prisma:generate|migrate|deploy|seed`, `create-super-admin`, `backfill:v2`
- `src/`: `app.module.ts`, `main.ts`, `common/`, `database/`, `health/`, `modules/`
- ماژول‌ها (`src/modules/`): audit, auth, branches, brands, categories, checks, data-import, duplicates, expenses, inventory, moodian, online-payments, parties, payments, platform, products, proformas, purchases, reports, returns, roles, sales, sms, tenants, units, users, vehicles, warehouses, withdrawals
- دسترسی: `@Perm('کلید')` با کاتالوگ `src/common/permissions.ts` (۵۶ مجوز)؛ BranchGuard سراسری (هدر `x-branch-id`)
- چندمستاجری: همه‌ی جدول‌ها `tenant_id` دارند؛ RLS با `prisma/sql/002_rls.sql` و `common/tenant-context.ts`، `database/prisma/tenant-prisma.ts` (طبق مستندات؛ کد RLS در این مرحله خوانده نشد)
- docker-compose: `backend/docker-compose.yml`

## دیتابیس (`backend/prisma/`)
- `schema.prisma` (~38KB)، مایگریشن‌ها: `20261025161721_init`, `20261111160445_test`, `20261118155217_inventory`, `20261123145803_withdraw`
- SQL دستی: پوشه‌ی `prisma/sql/` (جستجو/trgm، RLS، نرمال‌سازی حروف)
- مدل‌های اصلی: Tenant, User, Branch, UserBranch, Role, Brand, Vehicle, Category, Unit, Warehouse, Product, ProductCode, ProductVehicleCompatibility, ProductSubstitute, Inventory, InventoryLot, InventoryTransaction, Party, Invoice, InvoiceItem, Check, Payment, Expense, Withdrawal, SmsLog, OnlinePayment, Integration, AuditLog, DataImport, SubscriptionInvoice
- یادداشت: `Withdrawal`, `SubscriptionInvoice` رابطه‌ی FK به Tenant ندارند (فقط ستون tenantId)
- enumها: UserRole(SUPER_ADMIN, TENANT_ADMIN, MANAGER, SALESMAN, ACCOUNTANT, WAREHOUSE)، PlanType، InvoiceType، InvoiceStatus، CheckStatus، PaymentMethod، ProductCodeType …

## Frontend (`frontend/`) — package `auto-parts-web`
- React 19، react-router-dom 7، @tanstack/react-query 5، Vite 8، TypeScript 7، jalaali-js (تقویم شمسی)، jsbarcode، read-excel-file / write-excel-file، فونت‌های fontsource فارسی/عربی
- RTL فارسی؛ حالت mock: `npm run dev:mock` (`.env.mock`، پوشه‌ی `src/mock`)
- `src/`: `App.tsx`, `main.tsx`, `components/`, `lib/`, `mock/`, `pages/`, `styles/`؛ `sw/` (service worker فروش آفلاین)، `public/`
- صفحات: Catalog, Checks, Dashboard, Debts, Duplicates, Expenses, ImportWizard, Inventory, InvoiceForm, InvoiceView, Labels, Login, Lookup, Parties, PartyStatement, PayPage, Payments, Products, Proformas, QuickSale, Reports, Returns, Sales, Settings, StatementReport, Withdrawals
- Build: `tsc -b && vite build`

## استقرار
- در مخزن هیچ `vercel.json` (ریشه/backend/frontend) در لیست فایل‌ها دیده نشد.
- دو پروژه‌ی Vercel به مخزن وصل‌اند (`auto-parts-api`, `auto-parts-web`)؛ نحوه‌ی اجرای NestJS روی Vercel هنوز بررسی نشده.
- پوشه‌ی `admin/` و `scripts/` و `backend/test/` عمیق بررسی نشدند.
