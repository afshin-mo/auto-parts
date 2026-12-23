import { useState } from 'react';
import { api, ApiError } from '../lib/api';
import { useAuth } from '../lib/auth';
import { useSmsSettings } from '../lib/integrations';
import { useUi } from './ui';

/** گزینه‌ی «پیامک تشکر و فاکتور» هنگام فروش؛ خطای پیامک هرگز ثبت فروش را خراب نمی‌کند */
export function useSaleSms(partyMobile?: string) {
  const { has, feature } = useAuth(); const { toast } = useUi();
  const allowed = feature('sms') && has('sms.use');
  const { data } = useSmsSettings();
  const [on, setOn] = useState(false);
  const [typed, setTyped] = useState('');
  const mobile = typed.trim() || partyMobile || '';
  const field = allowed && data?.enabled ? (
    <div className="row wrap" style={{ gap: 8 }}>
      <label className="check"><input type="checkbox" checked={on} onChange={(e) => setOn(e.target.checked)} />پیامک تشکر و فاکتور</label>
      {on && <input className="input input--num" style={{ maxWidth: 180 }} inputMode="tel" aria-label="موبایل گیرنده‌ی پیامک" placeholder={partyMobile || 'موبایل مشتری'} value={typed} onChange={(e) => setTyped(e.target.value)} />}
    </div>
  ) : null;
  const send = async (invoiceId: string) => {
    if (!field || !on) return;
    try { await api.post(`/sms/invoice/${invoiceId}`, { mobile: mobile || undefined }); toast('پیامک تشکر ارسال شد'); }
    catch (e) { toast(`فاکتور ثبت شد ولی پیامک ارسال نشد: ${(e as ApiError).message}`, 'error'); }
    setTyped('');
  };
  return { field, send, wanted: !!field && on };
}
