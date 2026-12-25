import { ApiProperty } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsBoolean, IsIn, IsOptional, IsString, Matches, MaxLength } from 'class-validator';
import { IR_MOBILE_REGEX, normalizePhone } from '../../../common/utils/phone.util';

export class PhoneDto {
    @ApiProperty({ example: '09123456789' })
    @Transform(({ value }) => normalizePhone(value))
    @Matches(IR_MOBILE_REGEX, { message: 'شماره موبایل معتبر نیست' })
    phone: string;
}

export class OtpSettingsDto {
    @IsOptional() @IsIn(['kavenegar', 'smsir']) provider?: 'kavenegar' | 'smsir';
    @IsOptional() @IsString() @MaxLength(300) apiKey?: string;
    @IsOptional() @IsString() @MaxLength(100) template?: string;
    @IsOptional() @IsBoolean() enabled?: boolean;
}
