import { PrismaService } from '../../database/prisma/prisma.service';

export type ReturnStatus = 'NONE' | 'PARTIAL' | 'FULL';

/** جمع برگشتی‌های فعال (نه لغوشده/پیش‌نویس) هر فاکتور فروش؛ با originalIds فقط همان فاکتورها */
export async function returnedTotals(prisma: Pick<PrismaService, 'invoice'>, tenantId: string, originalIds?: string[]) {
    const rows = await prisma.invoice.groupBy({
        by: ['originalInvoiceId'],
        where: {
            tenantId, invoiceType: 'SALE_RETURN', status: { notIn: ['CANCELLED', 'DRAFT'] }, deletedAt: null,
            originalInvoiceId: originalIds ? { in: originalIds } : { not: null },
        },
        _sum: { totalAmount: true },
        _count: { _all: true },
    });
    return new Map(rows.map((r) => [r.originalInvoiceId as string, { amount: Number(r._sum.totalAmount ?? 0), count: r._count._all }]));
}

/**
 * فاکتورهای فروشی که «همه‌ی ردیف‌هایش» کامل برگشت خورده‌اند.
 * ملاک تعداد هر ردیف است (نه مبلغ)؛ مبلغ با گرد کردن مالیات/تخفیف کل می‌تواند کمی متفاوت باشد.
 * مثل returns.service: ردیف برگشتی با originalItemId به ردیف فاکتور اصلی وصل می‌شود.
 */
export async function fullyReturnedInvoiceIds(prisma: Pick<PrismaService, 'invoice' | 'invoiceItem'>, tenantId: string, onlyIds?: string[]): Promise<Set<string>> {
    const back = await prisma.invoiceItem.groupBy({
        by: ['originalItemId'],
        where: {
            tenantId, originalItemId: { not: null },
            invoice: {
                invoiceType: 'SALE_RETURN', status: { notIn: ['CANCELLED', 'DRAFT'] }, deletedAt: null,
                ...(onlyIds ? { originalInvoiceId: { in: onlyIds } } : {}),
            },
        },
        _sum: { quantity: true },
    });
    if (!back.length) return new Set();
    const returned = new Map(back.map((b) => [b.originalItemId as string, Number(b._sum.quantity ?? 0)]));

    const touched = await prisma.invoiceItem.findMany({ where: { id: { in: [...returned.keys()] } }, select: { invoiceId: true } });
    const invoiceIds = [...new Set(touched.map((t) => t.invoiceId))];
    const items = await prisma.invoiceItem.findMany({ where: { invoiceId: { in: invoiceIds } }, select: { id: true, invoiceId: true, quantity: true } });

    const hasRemaining = new Map<string, boolean>();
    for (const it of items) {
        const remaining = Number(it.quantity) - (returned.get(it.id) ?? 0);
        if (remaining > 1e-9) hasRemaining.set(it.invoiceId, true);
        else if (!hasRemaining.has(it.invoiceId)) hasRemaining.set(it.invoiceId, false);
    }
    return new Set([...hasRemaining.entries()].filter(([, rem]) => !rem).map(([id]) => id));
}

/** وضعیت برگشت: کامل = همه‌ی ردیف‌ها برگشت خورده؛ جزئی = برگشتی ثبت شده ولی نه کامل */
export function returnStatusOf(isFull: boolean, returnedAmount: number): ReturnStatus {
    if (isFull) return 'FULL';
    return returnedAmount > 0 ? 'PARTIAL' : 'NONE';
}
