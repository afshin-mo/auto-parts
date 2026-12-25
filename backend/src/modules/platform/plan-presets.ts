import { PlanType } from '@prisma/client';
import { ALL_FEATURES, FeatureKey } from '../../common/features';

/**
 * قالب‌های آماده‌ی لایسنس؛ «اعمال پلن» در پنل، سقف‌ها و امکانات را با این مقادیر می‌نویسد (بازه‌ی زمانی و وضعیت دست‌نخورده می‌ماند).
 * مقادیر نقطه‌ی شروع‌اند؛ برای تغییر، همین فایل را ویرایش کنید. توجه: maxProducts = 0 یعنی «هیچ کالایی»، نه نامحدود.
 */
export interface PlanPreset { label: string; maxProducts: number; maxUsers: number; maxBranches: number; features: FeatureKey[] }

/** امکاناتی که در اشتراک تستر هرگز روشن نمی‌شوند (ورود گروهی کالا هم در ProductsController بسته است) */
const TESTER_BLOCKED: FeatureKey[] = ['data_import', 'moodian', 'sms'];
export const TESTER_DAYS = 30;

export const PLAN_PRESETS: Record<PlanType, PlanPreset> = {
    FREE: { label: 'رایگان', maxProducts: 100, maxUsers: 3, maxBranches: 1, features: [] },
    BASIC: { label: 'پایه', maxProducts: 2_000, maxUsers: 5, maxBranches: 1, features: ['proformas', 'checks', 'reports'] },
    PRO: { label: 'حرفه‌ای', maxProducts: 20_000, maxUsers: 15, maxBranches: 5, features: ['proformas', 'checks', 'reports', 'withdrawals', 'duplicates', 'data_import', 'moodian', 'sms'] },
    ENTERPRISE: { label: 'سازمانی', maxProducts: 1_000_000, maxUsers: 100, maxBranches: 50, features: [...ALL_FEATURES] },
    TESTER: { label: 'تستر (یک‌ماهه)', maxProducts: 100, maxUsers: 3, maxBranches: 1, features: ALL_FEATURES.filter((k) => !TESTER_BLOCKED.includes(k)) },
};

/**
 * محدودیت‌های تستر روی هر ذخیره‌ی لایسنس با پلن TESTER اعمال می‌شود (دکمه‌ی پلن، فرم ویرایش و ثبت فروشگاه).
 * ورود به تستر یا تاریخ خالی = ۳۰ روز از الان؛ وگرنه تاریخی که مدیر داده می‌ماند.
 */
export function testerLicense<T extends { planStatus?: string; trialEndDate?: string | null; maxProducts?: number; features?: string[] }>(
    dto: T, current: { planType: string; trialEndDate: Date | null }, now: Date = new Date(),
) {
    const preset = PLAN_PRESETS.TESTER;
    const entering = current.planType !== 'TESTER';
    const kept = entering ? null : dto.trialEndDate === undefined ? current.trialEndDate?.toISOString() : dto.trialEndDate;
    return {
        ...dto,
        planStatus: dto.planStatus && !['TRIAL', 'ACTIVE'].includes(dto.planStatus) ? dto.planStatus : 'TRIAL',
        trialEndDate: kept ?? new Date(now.getTime() + TESTER_DAYS * 86_400_000).toISOString(),
        subscriptionStart: null,
        subscriptionEnd: null,
        maxProducts: Math.min(dto.maxProducts ?? preset.maxProducts, preset.maxProducts),
        features: (dto.features ?? preset.features).filter((k) => (preset.features as string[]).includes(k)),
    };
}

/** ارتقا از تستر: محدودیت زمانی تستر برداشته و دسترسی باز می‌شود. فقط فیلدهای لایسنس؛ به داده‌ی فروشگاه دست نمی‌زند. */
export function upgradeFromTester<T extends { planStatus?: string; trialEndDate?: string | null }>(dto: T) {
    const blocked = dto.planStatus === 'SUSPENDED' || dto.planStatus === 'CANCELLED';
    return { ...dto, planStatus: blocked ? dto.planStatus : 'ACTIVE', trialEndDate: null };
}
