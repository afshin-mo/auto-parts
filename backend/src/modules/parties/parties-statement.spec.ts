import { BadRequestException } from '@nestjs/common';
import { PartiesService } from './parties.service';

// منطق دفتر حساب خالص است؛ enumهای Prisma فقط هنگام import (decoratorهای DTO) لازم‌اند
jest.mock('@prisma/client', () => ({ Prisma: {}, PrismaClient: class { }, PartyType: { CUSTOMER: 'CUSTOMER', SUPPLIER: 'SUPPLIER', BOTH: 'BOTH' } }));

const d = (s: string) => new Date(`${s}T12:00:00`);
const party = { id: 'p1', name: 'مشتری', code: 'C-1', partyType: 'CUSTOMER', openingBalance: 1000, currentBalance: 3000, createdAt: d('2026-01-01') };
const invoices = [
    { id: 'A', invoiceNumber: 'S-1', invoiceType: 'SALE', date: d('2026-02-10'), createdAt: new Date('2026-02-10T08:00:00Z'), totalAmount: 5000, items: [{ productName: 'فیلتر روغن', quantity: 2 }] },
    { id: 'B', invoiceNumber: 'S-2', invoiceType: 'SALE', date: d('2026-03-05'), createdAt: new Date('2026-03-05T08:00:00Z'), totalAmount: 3000, items: [{ productName: 'لنت', quantity: 1 }] },
];
const payments = [
    // هم‌تاریخِ فاکتور A ولی بعد از آن ثبت شده
    { id: 'P1', date: d('2026-02-10'), createdAt: new Date('2026-02-10T09:00:00Z'), amount: 2000, method: 'CASH', direction: 'RECEIVED', reference: null, notes: null },
    { id: 'P2', date: d('2026-03-20'), createdAt: new Date('2026-03-20T09:00:00Z'), amount: 4000, method: 'CASH', direction: 'RECEIVED', reference: null, notes: null },
];
const svc = () => new PartiesService({
    party: { findFirst: async () => party },
    // بدون اقلام اگر select آن را نخواسته باشد، مثل Prisma
    $transaction: async (fn: (tx: unknown) => unknown) => fn({
        invoice: { findMany: async ({ select }: { select: { items?: unknown } }) => invoices.map((i) => (select.items ? i : { ...i, items: undefined })) },
        payment: { findMany: async () => payments },
    }),
} as never);

describe('صورت‌حساب طرف‌حساب', () => {
    it('همه‌ی گردش با اقلام و مانده‌ی جاری؛ هم‌تاریخ‌ها به‌ترتیب ثبت', async () => {
        const st = await svc().getStatement('t', 'p1');
        expect(st.entries.map((e) => e.id)).toEqual(['opening', 'A', 'P1', 'B', 'P2']);
        expect(st.entries.map((e) => e.balance)).toEqual([1000, 6000, 4000, 7000, 3000]);
        expect(st.entries.find((e) => e.id === 'A')).toMatchObject({ items: [{ name: 'فیلتر روغن', quantity: 2 }] });
        expect(st.entries.find((e) => e.id === 'P1')).not.toHaveProperty('createdAt');
    });

    it('بازه‌ی زمانی: ردیف «مانده‌ی ابتدای دوره» از کل دفتر می‌آید و مانده‌ها ادامه می‌یابند', async () => {
        const st = await svc().getStatement('t', 'p1', '2026-03-01', '2026-03-10');
        expect(st.entries.map((e) => e.id)).toEqual(['range-opening', 'B']);
        expect(st.entries[0]).toMatchObject({ kind: 'OPENING', debit: 4000, credit: 0, balance: 4000 });
        expect(st.entries[1].balance).toBe(7000);
    });

    it('بازه‌ی بدون «از»: مانده‌ی ابتدا ندارد و فقط تا «تا» می‌برد', async () => {
        const st = await svc().getStatement('t', 'p1', undefined, '2026-02-28');
        expect(st.entries.map((e) => e.id)).toEqual(['opening', 'A', 'P1']);
    });

    it('تاریخ نامعتبر خطای ۴۰۰ می‌دهد', async () => {
        await expect(svc().getStatement('t', 'p1', 'امروز')).rejects.toBeInstanceOf(BadRequestException);
    });

    it('مانده‌ی قبل از فاکتور: اول دوره، پس از پرداخت قبلی، و فاکتور خارج از دفتر = مانده‌ی فعلی', async () => {
        expect((await svc().getBalanceBefore('t', 'p1', 'A')).previousBalance).toBe(1000);
        expect((await svc().getBalanceBefore('t', 'p1', 'B')).previousBalance).toBe(4000);
        expect(await svc().getBalanceBefore('t', 'p1', 'proforma-x')).toMatchObject({ inLedger: false, previousBalance: 3000, partyType: 'CUSTOMER' });
    });
});
