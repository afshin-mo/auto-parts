/**
 * امکانات اختیاریِ قابل‌خاموش‌شدن برای هر فروشگاه (پنل مدیریت). فقط ماژول‌هایی که هم در بکند بسته می‌شوند و هم در منو مخفی.
 * بقیه‌ی برنامه (فروش، خرید، کالا، انبار، طرف‌حساب، دریافت/پرداخت، هزینه، برگشتی، تنظیمات) هسته است و همیشه روشن.
 */
export const FEATURES = [
    { key: 'proformas', label: 'پیش‌فاکتور' },
    { key: 'checks', label: 'چک‌ها' },
    { key: 'reports', label: 'گزارش‌ها' },
    { key: 'withdrawals', label: 'برداشت از حساب' },
    { key: 'duplicates', label: 'کالاهای تکراری' },
    { key: 'data_import', label: 'انتقال از نرم‌افزار قبلی' },
    { key: 'moodian', label: 'سامانه‌ی مودیان' },
    { key: 'sms', label: 'پیامک' },
] as const;

export type FeatureKey = (typeof FEATURES)[number]['key'];
export const ALL_FEATURES: FeatureKey[] = FEATURES.map((f) => f.key);

/** نشانه‌ی «محدودشده»؛ لیستِ ذخیره‌شده با این نشانه یعنی فقط امکانات نام‌برده روشن‌اند (حتی اگر هیچ‌کدام نباشد) */
export const RESTRICTED_MARK = 'core';

/**
 * لیستِ خالی (فروشگاه‌های قدیمی و ثبت‌شده بدون لایسنس) = بدون محدودیت و همه روشن، تا داده‌ی قبلی هیچ‌چیز را نبندد.
 * در غیر این صورت فقط کلیدهای معتبرِ داخل لیست روشن‌اند.
 */
export function enabledFeatures(stored: string[] | null | undefined): FeatureKey[] {
    if (!stored || stored.length === 0) return [...ALL_FEATURES];
    return ALL_FEATURES.filter((k) => stored.includes(k));
}

export const hasFeature = (stored: string[] | null | undefined, key: FeatureKey) => enabledFeatures(stored).includes(key);

/** آنچه پنل مدیریت در ستون ذخیره می‌کند: نشانه‌ی محدودشده + امکانات روشن */
export const storeFeatures = (enabled: readonly string[]): string[] => [RESTRICTED_MARK, ...ALL_FEATURES.filter((k) => enabled.includes(k))];
