import { BadRequestException, ConflictException, Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { createHmac, randomInt } from 'node:crypto';
import { PrismaService } from '../../database/prisma/prisma.service';
import { openSecret, sealSecret } from '../../common/utils/secret-box.util';
import { sendKavenegarOtp, sendSmsIrOtp, SmsResult } from '../sms/sms.providers';
import { OtpSettingsDto } from './dto/otp.dto';

const KEY = 'otp_sms';
export const OTP_TTL_MS = 5 * 60_000;
const COOLDOWN_MS = 60_000;
const DAY_MS = 86_400_000;
const MAX_SENDS_PER_DAY = 5;
export const MAX_ATTEMPTS = 5;

interface Cfg { provider: 'kavenegar' | 'smsir'; apiKeyEnc?: string; template?: string; enabled?: boolean }

/** کد تأیید ثبت‌نام. همیشه داخل `tenantContext.asSystem` صدا زده می‌شود. */
@Injectable()
export class SignupOtpService {
    fetchImpl: typeof fetch = (input, init) => fetch(input, init);
    constructor(private prisma: PrismaService) { }

    private async cfg(): Promise<Cfg> {
        const row = await this.prisma.platformSetting.findUnique({ where: { key: KEY } });
        return { provider: 'kavenegar', ...(row?.value as object | undefined) };
    }

    private hash(phone: string, code: string) {
        return createHmac('sha256', process.env.ENCRYPTION_KEY ?? '').update(`${phone}:${code}`).digest('hex');
    }

    async getSettings() {
        const c = await this.cfg();
        return { provider: c.provider, template: c.template ?? '', enabled: !!c.enabled, hasApiKey: !!c.apiKeyEnc };
    }

    async updateSettings(dto: OtpSettingsDto) {
        const c = await this.cfg();
        if (dto.provider) c.provider = dto.provider;
        if (dto.template !== undefined) c.template = dto.template.trim();
        if (dto.apiKey?.trim()) { try { c.apiKeyEnc = sealSecret(dto.apiKey.trim()); } catch (e) { throw new BadRequestException((e as Error).message); } }
        if (dto.enabled !== undefined) c.enabled = dto.enabled;
        if (c.enabled && (!c.apiKeyEnc || !c.template)) throw new BadRequestException('برای فعال‌سازی، کلید API و الگوی پیامک لازم است');
        if (c.provider === 'smsir' && c.template && !/^\d+$/.test(c.template)) throw new BadRequestException('در SMS.ir شناسه‌ی قالب باید عدد باشد');
        const value = c as unknown as Prisma.InputJsonValue;
        await this.prisma.platformSetting.upsert({ where: { key: KEY }, update: { value }, create: { key: KEY, value } });
        return this.getSettings();
    }

    private async deliver(c: Cfg, phone: string, code: string): Promise<SmsResult> {
        try {
            const send = c.provider === 'kavenegar' ? sendKavenegarOtp : sendSmsIrOtp;
            return await send(this.fetchImpl, openSecret(c.apiKeyEnc!), c.template!, phone, code);
        } catch (e) { return { ok: false, error: (e as Error).message }; }
    }

    /** آزمایش تنظیمات از پنل مدیریت؛ خطای سرویس‌دهنده را عیناً برمی‌گرداند */
    async test(phone: string) {
        const c = await this.cfg();
        if (!c.apiKeyEnc || !c.template) throw new BadRequestException('اول کلید API و الگو را ذخیره کنید');
        const r = await this.deliver(c, phone, '123456');
        if (!r.ok) throw new BadRequestException(r.error ?? 'ارسال ناموفق بود');
        return { sent: true };
    }

    async sendCode(phone: string, now = new Date()) {
        const c = await this.cfg();
        if (!c.enabled) throw new BadRequestException('ثبت‌نام آنلاین فعلاً فعال نیست؛ با فروش تماس بگیرید');
        if (await this.prisma.user.findUnique({ where: { phone }, select: { id: true } })) {
            throw new ConflictException('این شماره موبایل قبلاً ثبت‌نام کرده است');
        }
        const code = String(randomInt(100_000, 1_000_000));
        const data = { codeHash: this.hash(phone, code), expiresAt: new Date(now.getTime() + OTP_TTL_MS), attempts: 0, sentAt: now };
        const wait = new BadRequestException('کمی صبر کنید و دوباره درخواست کد بدهید');
        const old = await this.prisma.signupOtp.findUnique({ where: { phone } });
        if (!old) {
            // درخواست هم‌زمان دوم به کلید یکتا می‌خورد
            await this.prisma.signupOtp.create({ data: { phone, ...data, windowStart: now } }).catch(() => { throw wait; });
        } else {
            const fresh = now.getTime() - old.windowStart.getTime() > DAY_MS;
            if (!fresh && old.sends >= MAX_SENDS_PER_DAY) throw new BadRequestException('تعداد درخواست کد امروز برای این شماره تمام شده است');
            // شرط sentAt: از دو درخواست هم‌زمان فقط یکی پیامک می‌فرستد
            const { count } = await this.prisma.signupOtp.updateMany({
                where: { phone, sentAt: { equals: old.sentAt, lte: new Date(now.getTime() - COOLDOWN_MS) } },
                data: { ...data, sends: fresh ? 1 : old.sends + 1, windowStart: fresh ? now : old.windowStart },
            });
            if (!count) throw wait;
        }
        const r = await this.deliver(c, phone, code);
        if (!r.ok) throw new BadRequestException('ارسال پیامک ناموفق بود؛ بعداً دوباره تلاش کنید');
        return { sent: true };
    }

    /** هر تلاش اول شمرده می‌شود (اتمیک)، پس حدس هم‌زمان هم از سقف رد نمی‌شود */
    async verify(phone: string, code: string, now = new Date()) {
        const { count } = await this.prisma.signupOtp.updateMany({
            where: { phone, attempts: { lt: MAX_ATTEMPTS }, expiresAt: { gt: now } },
            data: { attempts: { increment: 1 } },
        });
        const row = count ? await this.prisma.signupOtp.findUnique({ where: { phone } }) : null;
        if (!row || row.codeHash !== this.hash(phone, code)) throw new BadRequestException('کد تأیید اشتباه یا منقضی شده است');
    }
}
