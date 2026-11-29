import { InventoryService, MovementInput } from './inventory.service';

/** tx ساختگی: فقط همان چیزهایی که applyMovement برای «خروج» لازم دارد */
function fakeTx(lots: { id: string; unitCost: number; quantity: number }[]) {
    const created: { unitCost: number; quantity: number; totalCost: number }[] = [];
    const tx = {
        inventory: { updateMany: async () => ({ count: 1 }) },
        inventoryLot: {
            findMany: async () => lots.map((l) => ({ ...l, createdAt: new Date() })),
            findFirst: async ({ where }: { where: { id?: string } }) => lots.find((l) => l.id === where.id) ?? null,
            updateMany: async () => ({ count: 1 }),
        },
        inventoryTransaction: { create: async ({ data }: { data: (typeof created)[number] }) => { created.push(data); return data; } },
    };
    return { tx: tx as never, created };
}
const out = (over: Partial<MovementInput>): MovementInput => ({
    tenantId: 't', userId: 'u', productId: 'p', warehouseId: 'w', type: 'SALE', direction: 'OUT', quantity: 1, unitId: 'unit',
    unitCost: 80, // قیمت خرید فعلی کالا
    ...over,
});
const total = (rows: { totalCost: number }[]) => rows.reduce((s, r) => s + r.totalCost, 0);

describe('بهای تمام‌شده‌ی خروج از انبار', () => {
    const svc = new InventoryService({} as never);

    it('ردیفِ قیمتِ صفر با قیمت خرید کالا حساب می‌شود، نه صفر', async () => {
        const { tx, created } = fakeTx([{ id: 'a', unitCost: 0, quantity: 5 }, { id: 'b', unitCost: 100, quantity: 5 }]);
        await svc.applyMovement(tx, out({ quantity: 7 })); // FIFO: ۵ تا از ردیف صفر + ۲ تا از ردیف ۱۰۰
        expect(total(created)).toBe(5 * 80 + 2 * 100);
    });

    it('ردیفِ صریحاً انتخاب‌شده با قیمت صفر هم صفر نمی‌شود', async () => {
        const { tx, created } = fakeTx([{ id: 'a', unitCost: 0, quantity: 5 }]);
        await svc.applyMovement(tx, out({ quantity: 2, lotId: 'a' }));
        expect(total(created)).toBe(2 * 80);
    });

    it('قیمتِ مثبتِ ردیف دست نمی‌خورد (قیمت کالا جایگزینش نمی‌شود)', async () => {
        const { tx, created } = fakeTx([{ id: 'a', unitCost: 100, quantity: 5 }]);
        await svc.applyMovement(tx, out({ quantity: 2 }));
        expect(total(created)).toBe(2 * 100);
    });

    it('میانگین موزون هم ردیفِ صفر را با قیمت کالا می‌سنجد', async () => {
        const { tx, created } = fakeTx([{ id: 'a', unitCost: 0, quantity: 5 }, { id: 'b', unitCost: 100, quantity: 5 }]);
        await svc.applyMovement(tx, out({ quantity: 2, costMethod: 'AVERAGE' }));
        expect(total(created)).toBe(2 * 90); // میانگین (۸۰ و ۱۰۰)
    });
});
