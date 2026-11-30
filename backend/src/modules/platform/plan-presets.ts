import { PlanType } from '@prisma/client';
import { ALL_FEATURES, FeatureKey } from '../../common/features';

/**
 * قالب‌های آماده‌ی لایسنس؛ «اعمال پلن» در پنل، سقف‌ها و امکانات را با این مقادیر می‌نویسد (بازه‌ی زمانی و وضعیت دست‌نخورده می‌ماند).
 * مقادیر نقطه‌ی شروع‌اند؛ برای تغییر، همین فایل را ویرایش کنید. توجه: maxProducts = 0 یعنی «هیچ کالایی»، نه نامحدود.
 */
export interface PlanPreset { label: string; maxProducts: number; maxUsers: number; maxBranches: number; features: FeatureKey[] }

export const PLAN_PRESETS: Record<PlanType, PlanPreset> = {
    FREE: { label: 'رایگان', maxProducts: 100, maxUsers: 3, maxBranches: 1, features: [] },
    BASIC: { label: 'پایه', maxProducts: 2_000, maxUsers: 5, maxBranches: 1, features: ['proformas', 'checks', 'reports'] },
    PRO: { label: 'حرفه‌ای', maxProducts: 20_000, maxUsers: 15, maxBranches: 5, features: ['proformas', 'checks', 'reports', 'withdrawals', 'duplicates', 'data_import', 'moodian', 'sms'] },
    ENTERPRISE: { label: 'سازمانی', maxProducts: 1_000_000, maxUsers: 100, maxBranches: 50, features: [...ALL_FEATURES] },
};
