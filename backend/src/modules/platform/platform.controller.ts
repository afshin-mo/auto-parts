import { Body, Controller, Get, Param, Patch, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { SignupOtpService } from '../auth/signup-otp.service';
import { OtpSettingsDto, PhoneDto } from '../auth/dto/otp.dto';
import { PlatformService } from './platform.service';
import { ApplyPlanDto, CreatePaymentDto, CreatePlatformTenantDto, UpdateLicenseDto } from './dto/platform.dto';
import { CreateUserDto, ResetPasswordDto, UpdateUserDto } from '../users/dto/user.dto';
import { Roles } from '../../common/decorators/roles.decorator';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { tenantContext } from '../../common/tenant-context';

/** پنل مدیریت پلتفرم: فقط SUPER_ADMIN (RolesGuard)؛ کار بین‌فروشگاهی با نقش سیستمی انجام می‌شود */
@ApiTags('Platform')
@ApiBearerAuth()
@Roles('SUPER_ADMIN')
@Controller('platform')
export class PlatformController {
    constructor(private readonly service: PlatformService, private readonly otp: SignupOtpService) { }

    @Get('otp-sms')
    otpSettings() { return tenantContext.asSystem(() => this.otp.getSettings()); }

    @Patch('otp-sms')
    updateOtpSettings(@Body() dto: OtpSettingsDto) { return tenantContext.asSystem(() => this.otp.updateSettings(dto)); }

    @Post('otp-sms/test')
    testOtp(@Body() dto: PhoneDto) { return tenantContext.asSystem(() => this.otp.test(dto.phone)); }

    @Get('meta')
    meta() { return this.service.meta(); }

    @Get('stats')
    stats() { return tenantContext.asSystem(() => this.service.stats()); }

    @Get('tenants')
    list(@Query('search') search?: string, @Query('page') page?: string) {
        return tenantContext.asSystem(() => this.service.list(search, Math.max(1, Number(page) || 1)));
    }

    @Post('tenants')
    create(@Body() dto: CreatePlatformTenantDto) { return tenantContext.asSystem(() => this.service.create(dto)); }

    @Get('tenants/:id')
    get(@Param('id') id: string) { return tenantContext.asSystem(() => this.service.get(id)); }

    @Patch('tenants/:id/license')
    updateLicense(@Param('id') id: string, @Body() dto: UpdateLicenseDto) { return tenantContext.asSystem(() => this.service.updateLicense(id, dto)); }

    @Post('tenants/:id/apply-plan')
    applyPlan(@Param('id') id: string, @Body() dto: ApplyPlanDto) { return tenantContext.asSystem(() => this.service.applyPlan(id, dto.planType)); }

    @Get('tenants/:id/users')
    listUsers(@Param('id') id: string) { return tenantContext.asSystem(() => this.service.listUsers(id)); }

    @Post('tenants/:id/users')
    createUser(@Param('id') id: string, @Body() dto: CreateUserDto) { return tenantContext.asSystem(() => this.service.createUser(id, dto)); }

    @Patch('tenants/:id/users/:userId')
    updateUser(@Param('id') id: string, @Param('userId') userId: string, @Body() dto: UpdateUserDto, @CurrentUser() actor: { id: string }) {
        return tenantContext.asSystem(() => this.service.updateUser(id, actor.id, userId, dto));
    }

    @Post('tenants/:id/users/:userId/reset-password')
    resetPassword(@Param('id') id: string, @Param('userId') userId: string, @Body() dto: ResetPasswordDto) {
        return tenantContext.asSystem(() => this.service.resetAdminPassword(id, userId, dto.password));
    }

    @Get('tenants/:id/history')
    history(@Param('id') id: string) { return tenantContext.asSystem(() => this.service.history(id)); }

    @Post('tenants/:id/payments')
    addPayment(@Param('id') id: string, @Body() dto: CreatePaymentDto) { return tenantContext.asSystem(() => this.service.addPayment(id, dto)); }
}
