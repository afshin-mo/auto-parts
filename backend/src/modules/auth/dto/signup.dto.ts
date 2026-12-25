import { OmitType } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { Matches } from 'class-validator';
import { normalizeDigits } from '../../../common/utils/phone.util';
import { RegisterDto } from './register.dto';

export class SignupDto extends OmitType(RegisterDto, ['tenantSlug'] as const) {
    @Transform(({ value }) => (typeof value === 'string' ? normalizeDigits(value).trim() : value))
    @Matches(/^\d{6}$/, { message: 'کد تأیید ۶ رقمی است' })
    code: string;
}
