import { ReactNode } from 'react';
import { useAuth } from '../lib/auth';

/** صفحه‌ای که امکانش در لایسنس فروشگاه خاموش است، به‌جای خطای سرور این پیام را نشان می‌دهد */
export function Gate({ f, children }: { f: string; children: ReactNode }) {
  const { feature } = useAuth();
  if (feature(f)) return <>{children}</>;
  return <div className="callout blue" style={{ margin: 16 }}>این امکان در لایسنس فروشگاه شما فعال نیست. برای فعال‌سازی با پشتیبانی تماس بگیرید.</div>;
}
