import { Test } from '@nestjs/testing';
import { INestApplication, ValidationPipe, VersioningType } from '@nestjs/common';
import request from 'supertest';
import { AllExceptionsFilter } from '../src/common/filters/all-exceptions.filter';
import { TransformInterceptor } from '../src/common/interceptors/transform.interceptor';
import { tenantContext } from '../src/common/tenant-context';
import { registerShop } from './helpers/register-shop';

/** مرز امنیتی پنل مدیریت: فقط SUPER_ADMIN. پیش‌نیاز مثل tenant-isolation (E2E_DATABASE_URL)؛ بدون آن رد می‌شود. */
const url = process.env.E2E_DATABASE_URL;
(url ? describe : describe.skip)('platform API access (real DB)', () => {
    let app: INestApplication;
    let token = '';
    const api = () => request(app.getHttpServer());

    beforeAll(async () => {
        process.env.DATABASE_URL = url;
        process.env.JWT_SECRET = 'test-secret';
        process.env.JWT_REFRESH_SECRET = 'test-refresh';
        // eslint-disable-next-line @typescript-eslint/no-require-imports
        const { AppModule } = require('../src/app.module');
        const mod = await Test.createTestingModule({ imports: [AppModule] }).compile();
        app = mod.createNestApplication();
        app.use(tenantContext.middleware);
        app.setGlobalPrefix('api');
        app.enableVersioning({ type: VersioningType.URI, defaultVersion: '1' });
        app.useGlobalPipes(new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true, transformOptions: { enableImplicitConversion: true } }));
        app.useGlobalFilters(new AllExceptionsFilter());
        app.useGlobalInterceptors(new TransformInterceptor());
        await app.init();

        const slug = Date.now().toString(36);
        const res = await registerShop(app, { name: 'مدیر', phone: `0936${String(Date.now()).slice(-7)}`, password: 'secret123', tenantName: 'فروشگاه', tenantSlug: `plat-${slug}` });
        token = res.accessToken;
    });
    afterAll(() => app?.close());

    it('بدون توکن 401', () => api().get('/api/v1/platform/tenants').expect(401));
    it('مدیر یک فروشگاه به پنل مدیریت دسترسی ندارد (403)', async () => {
        for (const [method, path] of [['get', '/platform/tenants'], ['get', '/platform/stats'], ['post', '/platform/tenants']] as const) {
            await api()[method](`/api/v1${path}`).set('Authorization', `Bearer ${token}`).expect(403);
        }
    });
});
