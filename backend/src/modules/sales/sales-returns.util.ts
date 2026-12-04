import { PrismaService } from '../../database/prisma/prisma.service';

/** تراز مجاز (ریال) برای قرار نگرفتن گردکردن مالیات/تخفیف در برگشتی کامل */
export const RETURN_TOLERANCE = 10;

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

export function returnStatusOf(total: number, returned: number): ReturnStatus {
    if (!(returned > 0)) return 'NONE';
    return returned >= total - RETURN_TOLERANCE ? 'FULL' : 'PARTIAL';
}
