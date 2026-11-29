-- ترمیم اختیاری: فروش/برگشت از فروش‌هایی که بهای ذخیره‌شده‌شان صفر است ولی کالا قیمت خرید دارد.
-- گزارش سود «total_cost» ذخیره‌شده را جمع می‌زند؛ اصلاح کد فقط روی فروش‌های بعدی اثر دارد.
-- هشدار: بهای جایگزین، «قیمت خرید فعلی کالا» است (تقریب)، نه قیمتِ دقیقِ روزِ فروش. اگر رکورد قدیمی‌تان درست بوده، دست نزنید.
-- اجرا با کاربر مالک (نه auto_parts_app):  psql "$OWNER_DATABASE_URL" -f prisma/sql/006_repair_zero_cost_sales.sql
-- پیش‌فرض فقط «پیش‌نمایش» را نشان می‌دهد و در پایان ROLLBACK می‌کند؛ برای اعمال، آخر فایل ROLLBACK را به COMMIT تغییر دهید.

BEGIN;

-- ۱) پیش‌نمایش: چند رکورد و چه مبلغی اصلاح می‌شود (به تفکیک فروشگاه)
SELECT t.tenant_id, t.transaction_type, count(*) AS rows, sum(round(p.purchase_price * abs(t.quantity))) AS cost_to_add
  FROM inventory_transactions t JOIN products p ON p.id = t.product_id
 WHERE t.transaction_type IN ('SALE', 'SALE_RETURN') AND t.unit_cost <= 0 AND p.purchase_price > 0
 GROUP BY 1, 2 ORDER BY 1, 2;

-- ۲) اصلاح
UPDATE inventory_transactions t
   SET unit_cost = p.purchase_price,
       total_cost = round(p.purchase_price * abs(t.quantity))
  FROM products p
 WHERE p.id = t.product_id AND t.transaction_type IN ('SALE', 'SALE_RETURN')
   AND t.unit_cost <= 0 AND p.purchase_price > 0;

-- ۳) بررسی: باید صفر باشد
SELECT count(*) AS still_zero FROM inventory_transactions t JOIN products p ON p.id = t.product_id
 WHERE t.transaction_type IN ('SALE', 'SALE_RETURN') AND t.unit_cost <= 0 AND p.purchase_price > 0;

ROLLBACK;  -- ← برای اعمال واقعی به COMMIT تغییر دهید
