import { IsArray, IsDateString, IsEnum, IsIn, IsInt, IsNumber, IsOptional, IsString, Max, MaxLength, Min, ValidateNested } from 'class-validator';
import { ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { PlanStatus, PlanType } from '@prisma/client';
import { RegisterDto } from '../../auth/dto/register.dto';
import { ALL_FEATURES } from '../../../common/features';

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
    @ApiPropertyOptional({ type: [String], description: 'امکانات روشن؛ فقط کلیدهای تعریف‌شده در FEATURES' }) @IsArray() @IsIn(ALL_FEATURES, { each: true }) @IsOptional() features?: string[];
}

export class CreatePlatformTenantDto extends RegisterDto {
    @ApiPropertyOptional({ type: UpdateLicenseDto, description: 'اگر ندهید، آزمایشی ۳۰ روزه‌ی پیش‌فرض ثبت‌نام می‌ماند' })
    @ValidateNested() @Type(() => UpdateLicenseDto) @IsOptional()
    license?: UpdateLicenseDto;
}

export class ApplyPlanDto {
    @ApiPropertyOptional({ enum: PlanType }) @IsEnum(PlanType) planType!: PlanType;
}

/** ثبتِ دستیِ پرداختِ اشتراک؛ با extendDays > 0 همزمان اشتراک تمدید و وضعیت «فعال» می‌شود */
export class CreatePaymentDto {
    @ApiPropertyOptional() @IsNumber() @Min(0) @Max(1_000_000_000_000) amount!: number;
    @ApiPropertyOptional({ description: 'روش پرداخت (آزاد): کارت‌به‌کارت، نقد، …' }) @IsString() @MaxLength(50) @IsOptional() method?: string;
    @ApiPropertyOptional({ description: 'شماره پیگیری / توضیح' }) @IsString() @MaxLength(100) @IsOptional() reference?: string;
    @ApiPropertyOptional() @IsInt() @Min(0) @Max(3650) @IsOptional() extendDays?: number;
}
