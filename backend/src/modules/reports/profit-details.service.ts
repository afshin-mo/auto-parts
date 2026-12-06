import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../database/prisma/prisma.service';
import { BranchContext, branchFilter, branchSql } from '../../common/branch.context';
import { FROM_INV, IS_PREV_RETURN, ReturnsMode, effDate } from './effective-date';

const VALID = { status: { notIn: ['CANCELLED', 'DRAFT'] as ('CANCELLED' | 'DRAFT')[] }, deletedAt: null };

/**
 * جزئیات سود و زیان برای مغایرت‌گیری: هر فاکتور فروش/برگشتی یک ردیف با درآمد، بهای تمام‌شده و سود.
 * منطق محاسبه همان ReportsService.profit است (برگشتی با علامت منفی؛ فاکتور لغوشده حذف)، تا جمع ردیف‌ها
 * با «صورت سود و زیان» برابر باشد. نحوه‌ی حساب برگشتی با mode مشخص می‌شود (نگاه کنید به effective-date.ts).
 */
@Injectable()
export class ProfitDetailsService {
    constructor(private prisma: PrismaService) { }

    private range(from?: string, to?: string) {
        const end = to ? new Date(to) : new Date();
        end.setHours(23, 59, 59, 999);
        const start = from ? new Date(from) : new Date(end.getTime() - 29 * 86400000);
        start.setHours(0, 0, 0, 0);
        return { start, end };
    }

    async details(tenantId: string, ctx: BranchContext, from?: string, to?: string, mode: ReturnsMode = 'ACTUAL') {
        const { start, end } = this.range(from, to);
        const bf = branchFilter(ctx);
        const EFF = effDate(mode);

        const [idRows, cogsRows, expenses] = await Promise.all([
            this.prisma.$transaction((tx) => tx.$queryRaw<{ id: string; eff: Date; prev: boolean; orig_date: Date | null }[]>(Prisma.sql`
                SELECT i.id, ${EFF} AS eff, ${IS_PREV_RETURN} AS prev, o.date AS orig_date
                  ${FROM_INV}
                 WHERE i.tenant_id = ${tenantId} AND i.invoice_type IN ('SALE', 'SALE_RETURN')
                   AND i.status NOT IN ('CANCELLED', 'DRAFT') AND i.deleted_at IS NULL
                   AND ${branchSql(ctx, 'i.branch_id')} AND ${EFF} >= ${start} AND ${EFF} <= ${end}
                 ORDER BY eff ASC, i.invoice_number ASC
                 LIMIT 20000`)),
            this.prisma.$transaction((tx) => tx.$queryRaw<{ id: string; cogs: number }[]>(Prisma.sql`
                SELECT t.reference_id AS id, COALESCE(SUM(t.total_cost), 0)::float8 AS cogs
                  FROM inventory_transactions t
                  JOIN invoices i ON i.id = t.reference_id
                  LEFT JOIN invoices o ON o.id = i.original_invoice_id
                 WHERE t.tenant_id = ${tenantId} AND i.tenant_id = ${tenantId} AND t.reference_type = 'invoice'
                   AND ((i.invoice_type = 'SALE' AND t.transaction_type = 'SALE') OR (i.invoice_type = 'SALE_RETURN' AND t.transaction_type = 'SALE_RETURN'))
                   AND i.status NOT IN ('CANCELLED', 'DRAFT') AND i.deleted_at IS NULL
                   AND ${branchSql(ctx, 'i.branch_id')} AND ${EFF} >= ${start} AND ${EFF} <= ${end}
                 GROUP BY t.reference_id`)),
            this.prisma.expense.findMany({ where: { tenantId, AND: [bf], date: { gte: start, lte: end } }, orderBy: { date: 'asc' }, take: 5000 }),
        ]);

        const meta = new Map(idRows.map((r) => [r.id, r]));
        const invoices = idRows.length
            ? await this.prisma.invoice.findMany({
                where: { tenantId, id: { in: idRows.map((r) => r.id) }, ...VALID },
                select: {
                    id: true, invoiceNumber: true, date: true, invoiceType: true, partyName: true, originalInvoiceId: true,
                    subtotal: true, discountAmount: true, party: { select: { name: true } },
                },
            })
            : [];

        const cogsOf = new Map(cogsRows.map((r) => [r.id, Number(r.cogs)]));
        const origIds = [...new Set(invoices.map((i) => i.originalInvoiceId).filter((x): x is string => !!x))];
        const origs = origIds.length ? await this.prisma.invoice.findMany({ where: { tenantId, id: { in: origIds } }, select: { id: true, invoiceNumber: true } }) : [];
        const origNo = new Map(origs.map((o) => [o.id, o.invoiceNumber]));

        const rows = invoices.map((i) => {
            const m = meta.get(i.id);
            const isReturn = i.invoiceType === 'SALE_RETURN';
            const sign = isReturn ? -1 : 1;
            const revenue = sign * (Number(i.subtotal) - Number(i.discountAmount));
            const cogs = sign * (cogsOf.get(i.id) ?? 0);
            const prevDay = !!m?.prev;
            return {
                id: i.id, invoiceNumber: i.invoiceNumber, date: m?.eff ?? i.date, actualDate: i.date, originalDate: m?.orig_date ?? null,
                type: i.invoiceType as 'SALE' | 'SALE_RETURN',
                party: i.party?.name ?? i.partyName ?? 'مشتری متفرقه',
                originalNumber: i.originalInvoiceId ? origNo.get(i.originalInvoiceId) ?? null : null,
                prevDay,                                              // برگشتی از فاکتور فروش روزهای قبل
                excluded: mode === 'EXCLUDE_PREV' && prevDay,         // در جمع نمی‌آید
                revenue, cogs, profit: revenue - cogs,
            };
        }).sort((a, b) => a.date.getTime() - b.date.getTime() || a.invoiceNumber.localeCompare(b.invoiceNumber));

        const exp = expenses.map((e) => {
            const x = e as unknown as { id: string; date: Date; amount: Prisma.Decimal | number; description?: string | null; title?: string | null; category?: string | null };
            return { id: x.id, date: x.date, label: x.description ?? x.title ?? x.category ?? 'هزینه', amount: Number(x.amount) };
        });

        const counted = rows.filter((r) => !r.excluded);
        const revenue = counted.reduce((s, r) => s + r.revenue, 0);
        const cogs = counted.reduce((s, r) => s + r.cogs, 0);
        const expTotal = exp.reduce((s, e) => s + e.amount, 0);
        const prevRows = rows.filter((r) => r.prevDay);
        return {
            from: start, to: end, mode, rows, expenses: exp,
            prevReturns: { count: prevRows.length, revenue: -prevRows.reduce((s, r) => s + r.revenue, 0), profit: -prevRows.reduce((s, r) => s + r.profit, 0) },
            totals: { revenue, cogs, grossProfit: revenue - cogs, expenses: expTotal, netProfit: revenue - cogs - expTotal },
        };
    }
}
