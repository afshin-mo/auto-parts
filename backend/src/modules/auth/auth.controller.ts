import { Controller, Post, Get, Body, HttpCode, HttpStatus } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { AuthService } from './auth.service';
import { PhoneDto } from './dto/otp.dto';
import { SignupOtpService } from './signup-otp.service';
import { SignupDto } from './dto/signup.dto';
import { AllowExpired } from '../../common/decorators/allow-expired.decorator';
import { LoginDto } from './dto/login.dto';
import { ChangePasswordDto } from './dto/change-password.dto';
import { Public } from '../../common/decorators/public.decorator';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { tenantContext } from '../../common/tenant-context';

@ApiTags('Authentication')
@Controller('auth')
export class AuthController {
    constructor(private readonly authService: AuthService, private readonly otp: SignupOtpService) { }

    @Public()
    @Throttle({ default: { limit: 10, ttl: 60_000 } })
    @Post('login')
    @HttpCode(HttpStatus.OK)
    @ApiOperation({ summary: 'ورود' })
    login(@Body() dto: LoginDto) {
        return tenantContext.asSystem(() => this.authService.login(dto)); // فروشگاه هنوز مشخص نیست
    }

    @Public()
    @Throttle({ default: { limit: 5, ttl: 3_600_000 } })
    @Post('signup/code')
    @HttpCode(HttpStatus.OK)
    @ApiOperation({ summary: 'ارسال کد تأیید ثبت‌نام' })
    signupCode(@Body() dto: PhoneDto) {
        return tenantContext.asSystem(() => this.otp.sendCode(dto.phone));
    }

    @Public()
    @Throttle({ default: { limit: 10, ttl: 3_600_000 } })
    @Post('signup')
    @ApiOperation({ summary: 'ثبت‌نام رایگان با پلن تستر' })
    signup(@Body() dto: SignupDto) {
        return tenantContext.asSystem(async () => {
            await this.otp.verify(dto.phone, dto.code);
            return this.authService.signup(dto);
        });
    }

    @Public()
    @Post('refresh')
    @HttpCode(HttpStatus.OK)
    @ApiOperation({ summary: 'دریافت توکن جدید' })
    refresh(@Body('refreshToken') refreshToken: string) {
        return tenantContext.asSystem(() => this.authService.refreshToken(refreshToken));
    }

    @ApiBearerAuth()
    @AllowExpired() // تا برنامه بتواند صفحه‌ی «خرید اشتراک» را نشان دهد
    @Get('me')
    @ApiOperation({ summary: 'اطلاعات کاربر جاری' })
    me(@CurrentUser() user: { id: string }) {
        return this.authService.me(user.id);
    }

    @ApiBearerAuth()
    @Post('change-password')
    @HttpCode(HttpStatus.OK)
    @ApiOperation({ summary: 'تغییر رمز عبور' })
    changePassword(@CurrentUser() user: { id: string }, @Body() dto: ChangePasswordDto) {
        return this.authService.changePassword(user.id, dto);
    }
}
