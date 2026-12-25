import { FormEvent, useState } from 'react';
import { useAuth } from '../lib/auth';
import { Field } from '../components/ui';
import { ApiError, IS_MOCK } from '../lib/api';

export default function Login() {
  const { login } = useAuth();
  const [f, setF] = useState({ phone: IS_MOCK ? '09120000000' : '', password: IS_MOCK ? 'demo1234' : '' });
  const [err, setErr] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value });

  async function submit(e: FormEvent) {
    e.preventDefault(); setErr([]); setBusy(true);
    try {
      await login(f.phone, f.password);
    } catch (x) {
      const a = x as ApiError;
      setErr([a.message, ...(a.details ?? [])]);
    } finally { setBusy(false); }
  }

  return (
    <div className="auth">
      <section className="auth__sign">
        <div>
          <span className="plate"><b>IR</b><span>۱۲ ایران ۳۴۵</span></span>
          <div>
            <h1>یدکی‌یار</h1>
            <p>فروش، انبار، چک و حساب مشتری‌ها؛ همه روی یک مسیر. قطعه را با شماره فنی پیدا کن و فاکتور را در چند ثانیه بزن.</p>
          </div>
          <div className="auth__road" />
        </div>
      </section>
      <section className="auth__form">
        <form className="auth__card stack" onSubmit={submit}>
          <div><h2>ورود به فروشگاه</h2>
            <span className="muted">با شماره موبایل و رمز عبور وارد شوید</span></div>
          {IS_MOCK && <div className="callout blue sm">حالت پیش‌نمایش: اطلاعات نمونه است و به سرور وصل نیست.</div>}
          <Field label="شماره موبایل" required><input className="input input--num" inputMode="tel" autoComplete="username" placeholder="09123456789" value={f.phone} onChange={set('phone')} /></Field>
          <Field label="رمز عبور" required><input className="input input--num" type="password" autoComplete="current-password" value={f.password} onChange={set('password')} /></Field>
          {err.length > 0 && <div className="callout red">{err.map((m) => <div key={m}>{m}</div>)}</div>}
          <button className="btn btn--primary btn--block" disabled={busy}>{busy ? 'در حال ارسال…' : 'ورود'}</button>
          <a href="/register">حساب ندارید؟ ثبت‌نام رایگان</a>
        </form>
      </section>
    </div>
  );
}
