import { OmitType } from '@nestjs/swagger';
import { RegisterDto } from './register.dto';

export class SignupDto extends OmitType(RegisterDto, ['tenantSlug'] as const) { }
