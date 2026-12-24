import { FormEvent, useState } from 'react';
import { Link } from 'react-router-dom';
import { api, tokens, ApiError } from '../lib/api';
import { Field } from '../components/ui';

const FIELDS = [
  ['tenantName', 'نام فروشگاه', 'text'], ['name', 'نام و نام خانوادگی', 'text'],
  ['phone', 'شماره موبایل', 'tel'], ['password', 'رمز عبور (حداقل ۶ نویسه)', 'password'],
] as const;

export default function Register() {
  const [f, setF] = useState({ tenantName: '', name: '', phone: '', password: '' });
  const [err, setErr] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const [code, setCode] = useState('');

  async function submit(e: FormEvent) {
    e.preventDefault(); setErr([]); setBusy(true);
    try {
      if (!sent) {
        await api.post('/auth/signup/code', { phone: f.phone });
        setSent(true); setBusy(false); return;
      }
      const r = await api.post<{ accessToken: string; refreshToken: string }>('/auth/signup', { ...f, code });
      tokens.set(r.data.accessToken, r.data.refreshToken);
      window.location.assign('/');
    } catch (x) {
      const a = x as ApiError;
      setErr([a.message, ...(a.details ?? [])]); setBusy(false);
    }
  }

  return (
    <div className="auth">
      <section className="auth__form">
        <form className="auth__card stack" onSubmit={submit}>
          <div><h2>ثبت‌نام رایگان</h2><span className="muted">تستر یک‌ماهه تا ۱۰۰ کالا</span></div>
          {FIELDS.map(([k, label, type]) => (
            <Field key={k} label={label} required><input className="input" type={type} required disabled={sent && k === 'phone'} value={f[k]} onChange={(e) => setF({ ...f, [k]: e.target.value })} /></Field>
          ))}
          {sent && <>
            <Field label="کد تأیید پیامک‌شده" required><input className="input input--num" inputMode="numeric" autoComplete="one-time-code" required value={code} onChange={(e) => setCode(e.target.value)} /></Field>
            <button type="button" className="btn btn--sm" onClick={() => { setSent(false); setCode(''); setErr([]); }}>تغییر شماره یا ارسال دوباره</button>
          </>}
          {err.length > 0 && <div className="callout red">{err.map((m) => <div key={m}>{m}</div>)}</div>}
          <button className="btn btn--primary btn--block" disabled={busy}>{busy ? 'در حال ارسال…' : sent ? 'تأیید و ساخت فروشگاه' : 'دریافت کد تأیید'}</button>
          <Link to="/login">حساب دارید؟ ورود</Link>
        </form>
      </section>
    </div>
  );
}
