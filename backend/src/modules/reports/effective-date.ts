import { Prisma } from '@prisma/client';

/**
 * تاریخ «مؤثر» فاکتور در گزارش‌های فروش و سود و زیان:
 *  - فاکتور فروش: تاریخ خودش
 *  - فاکتور برگشتی: تاریخ «فاکتور فروش اصلی» (اگر به فاکتوری وصل باشد)؛ وگرنه تاریخ خودش
 * برای اینکه فروشِ ۱ام و برگشتِ ۴ام هر دو روی همان روزِ ۱ام حساب شوند و سود روز ۴ام منفی نشود.
 * کوئری باید از invoices با نام i و LEFT JOIN invoices o ON o.id = i.original_invoice_id استفاده کند.
 */
export const EFF_DATE = Prisma.sql`(CASE WHEN i.invoice_type = 'SALE_RETURN' THEN COALESCE(o.date, i.date) ELSE i.date END)`;
