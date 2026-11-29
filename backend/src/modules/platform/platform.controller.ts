import { Body, Controller, Get, Param, Patch, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { PlatformService } from './platform.service';
import { CreatePlatformTenantDto, UpdateLicenseDto } from './dto/platform.dto';
import { ResetPasswordDto } from '../users/dto/user.dto';
import { Roles } from '../../common/decorators/roles.decorator';
import { tenantContext } from '../../common/tenant-context';

/** پنل مدیریت پلتفرم: فقط SUPER_ADMIN (RolesGuard)؛ کار بین‌فروشگاهی با نقش سیستمی انجام می‌شود */
@ApiTags('Platform')
@ApiBearerAuth()
@Roles('SUPER_ADMIN')
@Controller('platform')
export class PlatformController {
    constructor(private readonly service: PlatformService) { }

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

    @Post('tenants/:id/users/:userId/reset-password')
    resetPassword(@Param('id') id: string, @Param('userId') userId: string, @Body() dto: ResetPasswordDto) {
        return tenantContext.asSystem(() => this.service.resetAdminPassword(id, userId, dto.password));
    }
}
