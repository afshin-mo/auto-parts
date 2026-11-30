import { ExecutionContext, ForbiddenException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { ALL_FEATURES, enabledFeatures, hasFeature, storeFeatures } from './features';
import { Feature } from './decorators/feature.decorator';
import { FeatureGuard } from './guards/feature.guard';

describe('features', () => {
    it('لیست خالی (فروشگاه قدیمی) یعنی همه روشن، تا داده‌ی قبلی چیزی را نبندد', () => {
        expect(enabledFeatures([])).toEqual(ALL_FEATURES);
        expect(enabledFeatures(null)).toEqual(ALL_FEATURES);
    });
    it('لیستِ دارای نشانه فقط امکانات نام‌برده را روشن می‌کند، حتی اگر هیچ‌کدام نباشد', () => {
        expect(enabledFeatures(storeFeatures([]))).toEqual([]);
        expect(enabledFeatures(storeFeatures(['checks', 'sms']))).toEqual(['checks', 'sms']);
    });
    it('کلید نامعتبر ذخیره نمی‌شود و ترتیب ثابت است', () => {
        expect(storeFeatures(['sms', 'bogus', 'checks'])).toEqual(['core', 'checks', 'sms']);
    });
    it('hasFeature', () => {
        expect(hasFeature(storeFeatures(['reports']), 'reports')).toBe(true);
        expect(hasFeature(storeFeatures(['reports']), 'checks')).toBe(false);
        expect(hasFeature([], 'checks')).toBe(true);
    });
});

describe('FeatureGuard', () => {
    @Feature('checks') class Gated { handler() { } }
    class Open { handler() { } }
    const guard = new FeatureGuard(new Reflector());
    const ctx = (cls: new () => unknown, user?: object) => ({
        getHandler: () => cls.prototype.handler, getClass: () => cls,
        switchToHttp: () => ({ getRequest: () => ({ user }) }),
    }) as unknown as ExecutionContext;

    it('مسیر بدون @Feature آزاد است', () => expect(guard.canActivate(ctx(Open, { features: storeFeatures([]) }))).toBe(true));
    it('مسیر عمومی (بدون کاربر) رد نمی‌شود', () => expect(guard.canActivate(ctx(Gated, undefined))).toBe(true));
    it('امکانِ خاموش، ۴۰۳ می‌دهد', () => expect(() => guard.canActivate(ctx(Gated, { features: storeFeatures(['reports']) }))).toThrow(ForbiddenException));
    it('امکانِ روشن و فروشگاه قدیمی (لیست خالی) عبور می‌کنند', () => {
        expect(guard.canActivate(ctx(Gated, { features: storeFeatures(['checks']) }))).toBe(true);
        expect(guard.canActivate(ctx(Gated, { features: [] }))).toBe(true);
    });
});
