import { ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../database/prisma/prisma.service';
import { AuthService } from '../auth/auth.service';
import { UsersService } from '../users/users.service';
import { authUserCache } from '../../common/auth-user-cache';
import { CreatePlatformTenantDto, UpdateLicenseDto } from './dto/platform.dto';

const PAGE_SIZE = 25;
const date = (v: string | null | undefined) => (v === undefined ? undefined : v === null ? null : new Date(v));

/**
 * فقط از PlatformController صدا زده می‌شود، آن هم پس از تأیید نقش SUPER_ADMIN و داخل `tenantContext.asSystem`
 * (RLS برای مدیر سیستم فقط داده‌ی پایه را باز می‌کند، نه همه‌ی فروشگاه‌ها را).
 */
@Injectable()
export class PlatformService {
    constructor(private prisma: PrismaService, private auth: AuthService, private users: UsersService) { }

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
        return { ...tenant, usage: { products, users, branches }, admins };
    }

    /** ثبت فروشگاه + شعبه و انبار پیش‌فرض + مدیر، با همان منطق ثبت‌نامِ عمومی؛ سپس لایسنس اختیاری */
    async create({ license, ...reg }: CreatePlatformTenantDto) {
        const { user } = await this.auth.register(reg); // توکن‌های برگشتی دور ریخته می‌شود
        if (license) await this.updateLicense(user.tenantId, license);
        return this.get(user.tenantId);
    }

    async updateLicense(id: string, dto: UpdateLicenseDto) {
        await this.assertNotSystemTenant(id);
        const { trialEndDate, subscriptionStart, subscriptionEnd, ...rest } = dto;
        await this.prisma.tenant.update({
            where: { id },
            data: { ...rest, trialEndDate: date(trialEndDate), subscriptionStart: date(subscriptionStart), subscriptionEnd: date(subscriptionEnd) },
        });
        authUserCache.clear(); // shortcut: فقط همین پروسه؛ در instance دیگر تا ۳۰ ثانیه دیر اعمال می‌شود
        return this.get(id);
    }

    async resetAdminPassword(tenantId: string, userId: string, password: string) {
        await this.assertNotSystemTenant(tenantId);
        return this.users.resetPassword(tenantId, userId, password, 'SUPER_ADMIN');
    }

    /** فروشگاهِ خودِ مدیر سیستم نباید تعلیق یا منقضی شود، وگرنه خودش بیرون می‌ماند */
    private async assertNotSystemTenant(id: string) {
        const [tenant, supers] = await this.prisma.$transaction(async (tx) => [
            await tx.tenant.findUnique({ where: { id }, select: { id: true } }),
            await tx.user.count({ where: { tenantId: id, role: 'SUPER_ADMIN' } }),
        ] as const);
        if (!tenant) throw new NotFoundException('فروشگاه پیدا نشد');
        if (supers > 0) throw new ForbiddenException('فروشگاه سیستمی قابل تغییر نیست');
    }
}
