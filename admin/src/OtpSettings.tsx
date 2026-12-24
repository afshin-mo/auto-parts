import { useEffect, useState, type FormEvent } from 'react';
import { api } from './api';
import { Field, errText } from './common';

interface Cfg { provider: 'kavenegar' | 'smsir'; template: string; enabled: boolean; hasApiKey: boolean }

export default function OtpSettings({ back }: { back: () => void }) {
  const [f, setF] = useState<Cfg & { apiKey: string }>();
  const [mobile, setMobile] = useState(''); const [msg, setMsg] = useState(''); const [err, setErr] = useState('');
  useEffect(() => { api<Cfg>('GET', '/platform/otp-sms').then((r) => setF({ ...r.data, apiKey: '' })).catch((e) => setErr(errText(e))); }, []);
  const run = async (fn: () => Promise<unknown>, ok: string) => {
    setMsg(''); setErr('');
    try { await fn(); setMsg(ok); } catch (x) { setErr(errText(x)); }
  };
  const save = (e: FormEvent) => {
    e.preventDefault(); if (!f) return;
    void run(async () => {
      const r = await api<Cfg>('PATCH', '/platform/otp-sms', { provider: f.provider, template: f.template, enabled: f.enabled, apiKey: f.apiKey || undefined });
      setF({ ...r.data, apiKey: '' });
    }, 'ذخیره شد');
  };
  return (
    <form className="card" onSubmit={save}>
      <h2>پیامک کد تأیید ثبت‌نام (OTP)</h2>
      {f && <>
        <div className="grid">
          <Field label="سرویس‌دهنده"><select value={f.provider} onChange={(e) => setF({ ...f, provider: e.target.value as Cfg['provider'] })}><option value="kavenegar">کاوه‌نگار</option><option value="smsir">SMS.ir</option></select></Field>
          <Field label={f.hasApiKey ? 'کلید API (ذخیره شده؛ خالی = بدون تغییر)' : 'کلید API'}><input type="password" autoComplete="off" dir="ltr" value={f.apiKey} onChange={(e) => setF({ ...f, apiKey: e.target.value })} /></Field>
          <Field label={f.provider === 'smsir' ? 'شناسه‌ی قالب (متغیر: CODE)' : 'نام الگوی تأییدشده (متغیر: %token)'}><input dir="ltr" value={f.template} onChange={(e) => setF({ ...f, template: e.target.value })} /></Field>
        </div>
        <label className="check"><input type="checkbox" checked={f.enabled} onChange={(e) => setF({ ...f, enabled: e.target.checked })} /> ثبت‌نام آنلاین با کد تأیید فعال باشد</label>
        <div className="grid">
          <Field label="ارسال آزمایشی (کد 123456، بعد از ذخیره)"><input dir="ltr" inputMode="tel" placeholder="09123456789" value={mobile} onChange={(e) => setMobile(e.target.value)} /></Field>
        </div>
      </>}
      {msg && <p>{msg}</p>}{err && <p className="err">{err}</p>}
      <div className="bar">
        <button disabled={!f}>ذخیره</button>
        <button type="button" className="ghost" disabled={!mobile} onClick={() => run(() => api('POST', '/platform/otp-sms/test', { phone: mobile }), 'ارسال شد')}>ارسال آزمایشی</button>
        <button type="button" className="ghost" onClick={back}>بازگشت</button>
      </div>
    </form>
  );
}
