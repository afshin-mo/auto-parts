import { BadRequestException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { randomBytes } from 'node:crypto';
import { PrismaService } from '../../database/prisma/prisma.service';
import { AuthService } from '../auth/auth.service';
import { UsersService } from '../users/users.service';
import { CreateUserDto, UpdateUserDto } from '../users/dto/user.dto';
import { authUserCache } from '../../common/auth-user-cache';
import { FEATURES, enabledFeatures, storeFeatures } from '../../common/features';
import { CreatePaymentDto, CreatePlatformTenantDto, UpdateLicenseDto } from './dto/platform.dto';
import { PLAN_PRESETS, testerLicense, upgradeFromTester } from './plan-presets';
import { extendSubscription, labelAction } from './license.util';
import { PlanType } from '@prisma/client';

const PAGE_SIZE = 25;
const date = (v: string | null | undefined) => (v === undefined ? undefined : v === null ? null : new Date(v));

/**
 * فقط از PlatformController صدا زده می‌شود، آن هم پس از تأیید نقش SUPER_ADMIN و داخل `tenantContext.asSystem`
 * (RLS برای مدیر سیستم فقط داده‌ی پایه را باز می‌کند، نه همه‌ی فروشگاه‌ها را).
 * سوابق تغییرات را AuditInterceptor خودکار در AuditLog می‌نویسد (entityType = platform، entityId = شناسه‌ی فروشگاه).
 */
@Injectable()
export class PlatformService {
    constructor(private prisma: PrismaService, private auth: AuthService, private users: UsersService) { }

    meta() { return { features: FEATURES, plans: PLAN_PRESETS }; }

    async stats() {
        const rows = await this.prisma.tenant.groupBy({ by: ['planStatus'], _count: { _all: true } });
        const byStatus = Object.fromEntries(rows.map((r) => [r.planStatus, r._count._all]));
        return { total: rows.reduce((s, r) => s + r._count._all, 0), byStatus };
    }

    async list(search: string | undefined, page: number) {
        const q = search?.trim();
        const where = q ? { OR: [{ name: { contains: q, mode: 'insensitive' as const } }, { slug: { contains: q, mode: 'insensitive' as const } }, { ownerPhone: { contains: q } }] } : {};
        const [data, total] = await this.prisma.$transaction(async (tx) => [
            await tx.tenant.findMany({
                where, orderBy: { createdAt: 'desc' }, skip: (page - 1) * PAGE_SIZE, take: PAGE_SIZE,
                select: { id: true, name: true, slug: true, ownerName: true, ownerPhone: true, planType: true, planStatus: true, trialEndDate: true, subscriptionEnd: true, lastLoginAt: true, createdAt: true, _count: { select: { users: true } } },
            }),
            await tx.tenant.count({ where }),
        ] as const);
        return { data, meta: { total, page, limit: PAGE_SIZE, totalPages: Math.max(1, Math.ceil(total / PAGE_SIZE)) } };
    }

    async get(id: string) {
        const [tenant, products, users, branches, admins] = await this.prisma.$transaction(async (tx) => [
            await tx.tenant.findUnique({ where: { id } }),
            await tx.product.count({ where: { tenantId: id, deletedAt: null } }),
            await tx.user.count({ where: { tenantId: id } }),
            await tx.branch.count({ where: { tenantId: id } }),
            await tx.user.findMany({ where: { tenantId: id, role: 'TENANT_ADMIN' }, select: { id: true, name: true, phone: true, isActive: true, lastLoginAt: true } }),
        ] as const);
        if (!tenant) throw new NotFoundException('فروشگاه پیدا نشد');
        return { ...tenant, enabledFeatures: enabledFeatures(tenant.features), usage: { products, users, branches }, admins };
    }

    /** ثبت فروشگاه + شعبه و انبار پیش‌فرض + مدیر، با همان منطق ثبت‌نام؛ سپس لایسنس اختیاری */
    async create({ license, ...reg }: CreatePlatformTenantDto) {
        const { user } = await this.auth.register(reg); // توکن‌های برگشتی دور ریخته می‌شود
        if (license) await this.updateLicense(user.tenantId, license);
        return this.get(user.tenantId);
    }

    async updateLicense(id: string, dto: UpdateLicenseDto) {
        await this.assertNotSystemTenant(id);
        if (dto.planType) {
            const current = await this.prisma.tenant.findUniqueOrThrow({ where: { id }, select: { planType: true, trialEndDate: true } });
            if (dto.planType === 'TESTER') dto = testerLicense(dto, current) as UpdateLicenseDto;
            else if (current.planType === 'TESTER') dto = upgradeFromTester(dto) as UpdateLicenseDto;
        }
        const { trialEndDate, subscriptionStart, subscriptionEnd, features, ...rest } = dto;
        await this.prisma.tenant.update({
            where: { id },
            data: {
                ...rest, ...(features ? { features: storeFeatures(features) } : {}),
                trialEndDate: date(trialEndDate), subscriptionStart: date(subscriptionStart), subscriptionEnd: date(subscriptionEnd),
            },
        });
        authUserCache.clear(); // shortcut: فقط همین پروسه؛ در instance دیگر تا ۳۰ ثانیه دیر اعمال می‌شود
        return this.get(id);
    }

    /** سقف‌ها و امکانات را با قالب پلن می‌نویسد؛ بازه‌ی زمانی و وضعیت دست‌نخورده می‌ماند */
    applyPlan(id: string, planType: PlanType) {
        const { label: _label, ...preset } = PLAN_PRESETS[planType];
        return this.updateLicense(id, { planType, ...preset });
    }

    // ---------- کاربران فروشگاه ----------
    async listUsers(tenantId: string) { await this.assertTenant(tenantId); return this.users.findAll(tenantId); }

    async createUser(tenantId: string, dto: CreateUserDto) {
        await this.assertNotSystemTenant(tenantId);
        return this.users.create(tenantId, dto); // سقف کاربرِ لایسنس را هم رعایت می‌کند
    }

    async updateUser(tenantId: string, actorId: string, userId: string, dto: UpdateUserDto) {
        await this.assertNotSystemTenant(tenantId);
        return this.users.update(tenantId, actorId, userId, dto); // «حداقل یک مدیر فعال» را هم نگه می‌دارد
    }

    async resetAdminPassword(tenantId: string, userId: string, password: string) {
        await this.assertNotSystemTenant(tenantId);
        return this.users.resetPassword(tenantId, userId, password, 'SUPER_ADMIN');
    }

    // ---------- تاریخچه و پرداخت ----------
    async history(tenantId: string) {
        await this.assertTenant(tenantId);
        const [logs, payments] = await this.prisma.$transaction(async (tx) => [
            await tx.auditLog.findMany({ where: { entityType: 'platform', entityId: tenantId }, orderBy: { createdAt: 'desc' }, take: 100 }),
            await tx.subscriptionInvoice.findMany({ where: { tenantId }, orderBy: { createdAt: 'desc' }, take: 100 }),
        ] as const);
        const names = new Map((await this.prisma.user.findMany({ where: { id: { in: [...new Set(logs.map((l) => l.userId).filter((x): x is string => !!x))] } }, select: { id: true, name: true } })).map((u) => [u.id, u.name]));
        return {
            events: logs.map((l) => ({ id: l.id, at: l.createdAt, by: (l.userId && names.get(l.userId)) || '—', label: labelAction(l.action), details: l.newValues })),
            payments: payments.map((p) => ({ id: p.id, at: p.createdAt, invoiceNumber: p.invoiceNumber, amount: Number(p.amount), period: p.period, status: p.status, method: p.paymentGateway, reference: p.paymentRef })),
        };
    }

    async addPayment(tenantId: string, dto: CreatePaymentDto) {
        await this.assertNotSystemTenant(tenantId);
        const days = dto.extendDays ?? 0;
        if (days > 0 && (await this.prisma.tenant.findUnique({ where: { id: tenantId }, select: { planType: true } }))?.planType === 'TESTER') {
            throw new BadRequestException('این فروشگاه تستر است؛ اول پلن پولی را اعمال کنید، بعد پرداخت را ثبت کنید');
        }
        await this.prisma.$transaction(async (tx) => {
            await tx.subscriptionInvoice.create({
                data: {
                    tenantId, amount: dto.amount, status: 'paid', paymentGateway: dto.method || 'manual', paymentRef: dto.reference,
                    period: days > 0 ? `${days} روز` : 'بدون تمدید',
                    invoiceNumber: `SUB-${Date.now().toString(36).toUpperCase()}-${randomBytes(2).toString('hex').toUpperCase()}`,
                },
            });
            if (days > 0) {
                const t = await tx.tenant.findUniqueOrThrow({ where: { id: tenantId }, select: { subscriptionStart: true, subscriptionEnd: true } });
                await tx.tenant.update({ where: { id: tenantId }, data: { planStatus: 'ACTIVE', subscriptionStart: t.subscriptionStart ?? new Date(), subscriptionEnd: extendSubscription(t.subscriptionEnd, days) } });
            }
        });
        if (days > 0) authUserCache.clear();
        return this.history(tenantId);
    }

    private async assertTenant(id: string) {
        if (!(await this.prisma.tenant.findUnique({ where: { id }, select: { id: true } }))) throw new NotFoundException('فروشگاه پیدا نشد');
    }

    /** فروشگاهِ خودِ مدیر سیستم نباید تغییر کند (تعلیق، منقضی‌شدن یا افزودن کاربر)، وگرنه خودش بیرون می‌ماند */
    private async assertNotSystemTenant(id: string) {
        const [tenant, supers] = await this.prisma.$transaction(async (tx) => [
            await tx.tenant.findUnique({ where: { id }, select: { id: true } }),
            await tx.user.count({ where: { tenantId: id, role: 'SUPER_ADMIN' } }),
        ] as const);
        if (!tenant) throw new NotFoundException('فروشگاه پیدا نشد');
        if (supers > 0) throw new ForbiddenException('فروشگاه سیستمی قابل تغییر نیست');
    }
}
