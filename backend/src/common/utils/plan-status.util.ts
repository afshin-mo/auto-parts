export type PlanStatusValue = 'TRIAL' | 'ACTIVE' | 'SUSPENDED' | 'EXPIRED' | 'CANCELLED';

/**
 * وضعیت مؤثر اشتراک: اگر تاریخ پایان گذشته باشد، وضعیت ثبت‌شده (TRIAL/ACTIVE) هنوز تغییری نکرده ولی دسترسی باید بسته شود.
 * `subscriptionEnd` یا `trialEndDate` خالی یعنی بدون محدودیت زمانی.
 */
export function effectivePlanStatus(
    t: { planStatus: PlanStatusValue; trialEndDate: Date | null; subscriptionEnd: Date | null },
    now: Date = new Date(),
): PlanStatusValue {
    if (t.planStatus === 'TRIAL' && t.trialEndDate && t.trialEndDate < now) return 'EXPIRED';
    if (t.planStatus === 'ACTIVE' && t.subscriptionEnd && t.subscriptionEnd < now) return 'EXPIRED';
    return t.planStatus;
}
