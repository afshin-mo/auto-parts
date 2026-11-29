import { IsArray, IsDateString, IsEnum, IsInt, IsOptional, IsString, Max, MaxLength, Min, ValidateNested } from 'class-validator';
import { ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { PlanStatus, PlanType } from '@prisma/client';
import { RegisterDto } from '../../auth/dto/register.dto';

/** لایسنس = پلن + وضعیت + بازه‌ی زمانی + سقف‌ها + امکانات. تاریخ `null` یعنی بدون محدودیت. */
export class UpdateLicenseDto {
    @ApiPropertyOptional({ enum: PlanType }) @IsEnum(PlanType) @IsOptional() planType?: PlanType;
    @ApiPropertyOptional({ enum: PlanStatus }) @IsEnum(PlanStatus) @IsOptional() planStatus?: PlanStatus;
    @ApiPropertyOptional({ nullable: true }) @IsDateString() @IsOptional() trialEndDate?: string | null;
    @ApiPropertyOptional({ nullable: true }) @IsDateString() @IsOptional() subscriptionStart?: string | null;
    @ApiPropertyOptional({ nullable: true }) @IsDateString() @IsOptional() subscriptionEnd?: string | null;
    @ApiPropertyOptional() @IsInt() @Min(0) @Max(10_000_000) @IsOptional() maxProducts?: number;
    @ApiPropertyOptional() @IsInt() @Min(1) @Max(10_000) @IsOptional() maxUsers?: number;
    @ApiPropertyOptional() @IsInt() @Min(1) @Max(1_000) @IsOptional() maxBranches?: number;
    @ApiPropertyOptional({ type: [String] }) @IsArray() @IsString({ each: true }) @MaxLength(60, { each: true }) @IsOptional() features?: string[];
}

export class CreatePlatformTenantDto extends RegisterDto {
    @ApiPropertyOptional({ type: UpdateLicenseDto, description: 'اگر ندهید، آزمایشی ۳۰ روزه‌ی پیش‌فرض ثبت‌نام می‌ماند' })
    @ValidateNested() @Type(() => UpdateLicenseDto) @IsOptional()
    license?: UpdateLicenseDto;
}
