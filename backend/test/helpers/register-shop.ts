import { INestApplication } from '@nestjs/common';
import { AuthService } from '../../src/modules/auth/auth.service';
import { tenantContext } from '../../src/common/tenant-context';

/** ثبت‌نام عمومی حذف شده؛ فروشگاه آزمایشی را همان‌طور که پنل مدیریت می‌سازد (از سرویس) می‌سازیم. */
export const registerShop = (app: INestApplication, dto: Parameters<AuthService['register']>[0]) =>
    tenantContext.asSystem(() => app.get(AuthService).register(dto));
