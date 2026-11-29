/**
 * ساخت (یا به‌روزرسانی رمزِ) مدیر پلتفرم برای پنل مدیریت. با کاربر مالک دیتابیس اجرا شود، نه auto_parts_app:
 *   DATABASE_URL="<owner-url>" SUPER_ADMIN_PHONE=09120000000 SUPER_ADMIN_PASSWORD='<رمز-قوی>' npm run create-super-admin
 * مدیر پلتفرم به یک فروشگاه سیستمی (slug = platform) وصل است که تعلیق یا منقضی نمی‌شود.
 */
import { PrismaClient } from '@prisma/client';
import * as bcrypt from 'bcrypt';
import { IR_MOBILE_REGEX, normalizePhone } from '../src/common/utils/phone.util';

async function main() {
    const phone = normalizePhone(process.env.SUPER_ADMIN_PHONE ?? '') as string;
    const password = process.env.SUPER_ADMIN_PASSWORD ?? '';
    const name = process.env.SUPER_ADMIN_NAME || 'مدیر پلتفرم';
    if (!IR_MOBILE_REGEX.test(phone)) throw new Error('SUPER_ADMIN_PHONE باید شماره موبایل معتبر باشد');
    if (password.length < 10) throw new Error('SUPER_ADMIN_PASSWORD دست‌کم ۱۰ کاراکتر باشد');

    const prisma = new PrismaClient();
    try {
        const passwordHash = await bcrypt.hash(password, 12);
        const existing = await prisma.user.findUnique({ where: { phone } });
        if (existing && existing.role !== 'SUPER_ADMIN') throw new Error('این شماره قبلاً برای کاربر یک فروشگاه ثبت شده است؛ شماره‌ی دیگری بدهید');
        if (existing) {
            await prisma.user.update({ where: { id: existing.id }, data: { passwordHash, isActive: true } });
            return console.log('✔ رمز مدیر پلتفرم به‌روز شد');
        }
        const tenant = await prisma.tenant.upsert({
            where: { slug: 'platform' },
            update: {},
            create: { name: 'پلتفرم', slug: 'platform', ownerName: name, ownerPhone: phone, planType: 'ENTERPRISE', planStatus: 'ACTIVE', maxProducts: 0, maxUsers: 10, maxBranches: 1 },
        });
        await prisma.user.create({ data: { tenantId: tenant.id, name, phone, passwordHash, role: 'SUPER_ADMIN' } });
        console.log('✔ مدیر پلتفرم ساخته شد');
    } finally {
        await prisma.$disconnect();
    }
}
main().catch((e) => { console.error(e.message ?? e); process.exit(1); });
