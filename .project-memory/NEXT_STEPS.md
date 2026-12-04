# NEXT_STEPS

## اولویت ۰ — فوری (اقدام مالک، خارج از کد)
1. تغییر رمز دیتابیس Neon و رمز سوپرادمین (اعتبارنامه‌ها در مخزن عمومی commit شده‌اند؛ جزئیات در DEBUG_MEMORY).

## اولویت ۱ — مراحل پیشنهادی بعدی (هر کدام چرخه‌ی کامل Branch→Preview→تأیید)
1. `chore/remove-committed-env-files`: حذف `backend/.env1`، `backend/.env2`، `.vs/`، `backend/.vs/` از Git + تقویت `.gitignore` (با تأیید کاربر؛ پاک‌سازی تاریخچه تصمیم جدا).
2. بررسی سلامت Build: اجرای `npm ci && npm run build` برای backend و frontend، `lint` و `test`؛ ثبت نتیجه (مستندات V2 می‌گوید تست نشده).
3. بررسی ناهماهنگی schema.prisma با پوشه‌ی migrations (مایگریشن V2).
4. بررسی تنظیمات Vercel هر دو پروژه (Root Directory، Build، Env) و نحوه‌ی اجرای NestJS روی Vercel.
5. بررسی پوشه‌ی `admin/` و `backend/test/`، `backend/scripts/`.

## اولویت ۲ — از چک‌لیست مقیاس‌پذیری (`docs/ARCHITECTURE-SCALABILITY.md`)
- صف پس‌زمینه/محدودیت نرخ روی Redis در حالت چند instance
- پشتیبان‌گیری و تست بازیابی، پلن اشتراک واقعی، تأیید موبایل برای ثبت‌نام
- گزارش گردش کالا برای فروشگاه‌های بزرگ

## وضعیت مرحله‌ی جاری
- `chore/project-memory-setup`: Push شده؛ PR و Preview در گزارش؛ منتظر تأیید صریح کاربر. Merge انجام نشده.
