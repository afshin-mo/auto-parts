import { effectivePlanStatus } from './plan-status.util';

describe('effectivePlanStatus', () => {
    const now = new Date('2026-06-01T00:00:00Z');
    const past = new Date('2026-05-01T00:00:00Z');
    const future = new Date('2026-07-01T00:00:00Z');

    it('آزمایشی گذشته منقضی است، آینده نه', () => {
        expect(effectivePlanStatus({ planStatus: 'TRIAL', trialEndDate: past, subscriptionEnd: null }, now)).toBe('EXPIRED');
        expect(effectivePlanStatus({ planStatus: 'TRIAL', trialEndDate: future, subscriptionEnd: null }, now)).toBe('TRIAL');
    });
    it('فعالِ گذشته منقضی است؛ بدون تاریخ پایان نامحدود است', () => {
        expect(effectivePlanStatus({ planStatus: 'ACTIVE', trialEndDate: null, subscriptionEnd: past }, now)).toBe('EXPIRED');
        expect(effectivePlanStatus({ planStatus: 'ACTIVE', trialEndDate: null, subscriptionEnd: null }, now)).toBe('ACTIVE');
    });
    it('تعلیق‌شده دست نمی‌خورد و تاریخ آزمایشیِ فعال را منقضی نمی‌کند', () => {
        expect(effectivePlanStatus({ planStatus: 'SUSPENDED', trialEndDate: past, subscriptionEnd: past }, now)).toBe('SUSPENDED');
        expect(effectivePlanStatus({ planStatus: 'ACTIVE', trialEndDate: past, subscriptionEnd: null }, now)).toBe('ACTIVE');
    });
});
