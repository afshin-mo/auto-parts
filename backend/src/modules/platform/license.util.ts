/** تمدید از «پایان فعلی» اگر هنوز نگذشته، وگرنه از همین الان */
export function extendSubscription(currentEnd: Date | null, days: number, now: Date = new Date()): Date {
    const base = currentEnd && currentEnd > now ? new Date(currentEnd) : new Date(now);
    base.setUTCDate(base.getUTCDate() + days);
    return base;
}

/** برچسب خوانا برای عملیات ثبت‌شده در AuditLog (action مثل `PATCH /api/v1/platform/tenants/:id/license`) */
const LABELS: [RegExp, string][] = [
    [/\/license$/, 'ویرایش لایسنس'],
    [/\/apply-plan$/, 'اعمال پلن'],
    [/\/payments$/, 'ثبت پرداخت اشتراک'],
    [/\/reset-password$/, 'تغییر رمز مدیر'],
    [/\/users$/, 'ساخت کاربر'],
    [/\/users\/:userId$/, 'ویرایش کاربر'],
];
export const labelAction = (action: string) => LABELS.find(([re]) => re.test(action))?.[1] ?? action;
