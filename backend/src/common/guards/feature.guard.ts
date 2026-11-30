import { CanActivate, ExecutionContext, ForbiddenException, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { FEATURE_KEY } from '../decorators/feature.decorator';
import { FeatureKey, hasFeature } from '../features';

/** پس از احراز هویت اجرا می‌شود. مسیرهای عمومی (بدون کاربر) و مسیرهای بدون @Feature دست‌نخورده می‌مانند. */
@Injectable()
export class FeatureGuard implements CanActivate {
    constructor(private reflector: Reflector) { }

    canActivate(ctx: ExecutionContext): boolean {
        const key = this.reflector.getAllAndOverride<FeatureKey | undefined>(FEATURE_KEY, [ctx.getHandler(), ctx.getClass()]);
        if (!key) return true;
        const user = ctx.switchToHttp().getRequest().user as { features?: string[] } | undefined;
        if (!user) return true;
        if (!hasFeature(user.features, key)) throw new ForbiddenException('این امکان در لایسنس فروشگاه شما فعال نیست');
        return true;
    }
}
