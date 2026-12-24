import { SignupOtpService } from './signup-otp.service';

describe('SignupOtpService', () => {
    const make = (count: number, row: unknown = null) => new SignupOtpService({
        signupOtp: { updateMany: async () => ({ count }), findUnique: async () => row },
        platformSetting: { findUnique: async () => null },
    } as never);

    it('بدون تنظیم پروایدر، کدی ارسال نمی‌شود', async () => {
        await expect(make(0).sendCode('09120000000')).rejects.toThrow('فعال نیست');
    });
    it('کد غلط یا تلاش بیش از حد رد می‌شود', async () => {
        await expect(make(1, { codeHash: 'x' }).verify('09120000000', '111111')).rejects.toThrow('کد تأیید');
        await expect(make(0).verify('09120000000', '111111')).rejects.toThrow('کد تأیید');
    });
});
