import { SetMetadata } from '@nestjs/common';
import { FeatureKey } from '../features';

export const FEATURE_KEY = 'feature';
/** این کنترلر/متد فقط برای فروشگاه‌هایی است که امکان مربوط در لایسنسشان روشن است */
export const Feature = (key: FeatureKey) => SetMetadata(FEATURE_KEY, key);
