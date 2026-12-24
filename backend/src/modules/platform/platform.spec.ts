import { ALL_FEATURES } from '../../common/features';
import { extendSubscription, labelAction } from './license.util';
import { PLAN_PRESETS, testerLicense, upgradeFromTester } from './plan-presets';

describe('extendSubscription', () => {
    const now = new Date('2026-06-01T00:00:00Z');
    it('اشتراکِ جاری از پایانش تمدید می‌شود', () => {
        expect(extendSubscription(new Date('2026-06-10T00:00:00Z'), 30, now).toISOString()).toBe('2026-07-10T00:00:00.000Z');
    });
    it('اشتراکِ گذشته یا خالی از همین الان تمدید می‌شود', () => {
        expect(extendSubscription(new Date('2026-05-01T00:00:00Z'), 30, now).toISOString()).toBe('2026-07-01T00:00:00.000Z');
        expect(extendSubscription(null, 365, now).toISOString()).toBe('2027-06-01T00:00:00.000Z');
    });
    it('ورودی را تغییر نمی‌دهد', () => {
        const end = new Date('2026-06-10T00:00:00Z'); extendSubscription(end, 30, now);
        expect(end.toISOString()).toBe('2026-06-10T00:00:00.000Z');
    });
});

describe('labelAction', () => {
    it('عملیات پنل را برچسب می‌زند و ناشناخته را همان‌طور برمی‌گرداند', () => {
        expect(labelAction('PATCH /api/v1/platform/tenants/:id/license')).toBe('ویرایش لایسنس');
        expect(labelAction('POST /api/v1/platform/tenants/:id/apply-plan')).toBe('اعمال پلن');
        expect(labelAction('POST /api/v1/platform/tenants/:id/payments')).toBe('ثبت پرداخت اشتراک');
        expect(labelAction('PATCH /api/v1/platform/tenants/:id/users/:userId')).toBe('ویرایش کاربر');
        expect(labelAction('POST /x/other')).toBe('POST /x/other');
    });
});

describe('testerLicense', () => {
    const now = new Date('2026-06-01T00:00:00Z');
    it('ورود به تستر: ۳۰ روز، حداکثر ۱۰۰ کالا، بدون انتقال/مودیان/پیامک', () => {
        const r = testerLicense({ maxProducts: 5000, features: [...ALL_FEATURES], planStatus: 'ACTIVE' }, { planType: 'PRO', trialEndDate: null }, now);
        expect(r.trialEndDate).toBe('2026-07-01T00:00:00.000Z');
        expect(r).toMatchObject({ planStatus: 'TRIAL', maxProducts: 100, subscriptionEnd: null });
        for (const k of ['data_import', 'moodian', 'sms']) expect(r.features).not.toContain(k);
    });
    it('ذخیره‌ی دوباره تاریخ را تمدید نمی‌کند و تعلیق می‌ماند', () => {
        const end = new Date('2026-06-05T00:00:00Z');
        const r = testerLicense({ planStatus: 'SUSPENDED' }, { planType: 'TESTER', trialEndDate: end }, now);
        expect(r).toMatchObject({ planStatus: 'SUSPENDED', trialEndDate: end.toISOString() });
    });
});

describe('upgradeFromTester', () => {
    it('تستر منقضی باز و فعال می‌شود؛ تعلیق می‌ماند', () => {
        expect(upgradeFromTester({ planStatus: 'TRIAL', trialEndDate: '2026-01-01' })).toEqual({ planStatus: 'ACTIVE', trialEndDate: null });
        expect(upgradeFromTester({ planStatus: 'SUSPENDED' }).planStatus).toBe('SUSPENDED');
    });
});

describe('PLAN_PRESETS', () => {
    it('هر پلن کلیدهای معتبر و سقف‌های مثبت دارد (۰ کالا = هیچ کالایی)', () => {
        for (const p of Object.values(PLAN_PRESETS)) {
            expect(p.features.every((k) => ALL_FEATURES.includes(k))).toBe(true);
            expect(p.maxProducts).toBeGreaterThan(0); expect(p.maxUsers).toBeGreaterThan(0); expect(p.maxBranches).toBeGreaterThan(0);
        }
    });
    it('سازمانی همه‌ی امکانات را دارد و پلن‌ها به‌ترتیب بزرگ‌تر می‌شوند', () => {
        expect(PLAN_PRESETS.ENTERPRISE.features).toEqual(ALL_FEATURES);
        const order = ['FREE', 'BASIC', 'PRO', 'ENTERPRISE'] as const;
        for (let i = 1; i < order.length; i++) expect(PLAN_PRESETS[order[i]].maxProducts).toBeGreaterThan(PLAN_PRESETS[order[i - 1]].maxProducts);
    });
});
