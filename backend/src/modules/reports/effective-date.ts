import { Prisma } from '@prisma/client';

/**
 * نحوه‌ی حساب فاکتور برگشتی در گزارش‌های فروش و سود و زیان:
 *  - ACTUAL       (پیش‌فرض): برگشتی در تاریخ ثبت خودش حساب می‌شود (مانند بازپرداخت واقعی پول)؛ برگشتیِ فروش روزهای قبل جدا نشان داده می‌شود
 *  - EXCLUDE_PREV : برگشتی‌هایِ فاکتورهای فروش «روزهای قبل» در جمع نیایند (سود بدون این برگشتی‌ها)
 *  - ORIGINAL     : برگشتی در تاریخ «فاکتور فروش اصلی» حساب می‌شود
 * کوئری‌ها باید از FROM_INV (جدول invoices با نام i و فاکتور اصلی با نام o) استفاده کنند.
 */
export type ReturnsMode = 'ACTUAL' | 'EXCLUDE_PREV' | 'ORIGINAL';
export const RETURN_MODES: ReturnsMode[] = ['ACTUAL', 'EXCLUDE_PREV', 'ORIGINAL'];
export const parseReturnsMode = (v?: string): ReturnsMode => ((RETURN_MODES as string[]).includes(v ?? '') ? (v as ReturnsMode) : 'ACTUAL');

export const FROM_INV = Prisma.sql`FROM invoices i LEFT JOIN invoices o ON o.id = i.original_invoice_id`;

const EFF_ORIGINAL = Prisma.sql`(CASE WHEN i.invoice_type = 'SALE_RETURN' THEN COALESCE(o.date, i.date) ELSE i.date END)`;
/** تاریخی که فاکتور بر اساس آن در بازه حساب می‌شود */
export const effDate = (mode: ReturnsMode) => (mode === 'ORIGINAL' ? EFF_ORIGINAL : Prisma.sql`i.date`);

/** برگشتی از فاکتور فروشِ «روزهای قبل» (روز فاکتور اصلی قبل از روز ثبت برگشتی) */
export const IS_PREV_RETURN = Prisma.sql`(i.invoice_type = 'SALE_RETURN' AND o.date IS NOT NULL AND o.date::date < i.date::date)`;
