import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { api, hasSession, login, logout, setLogoutHandler, type Me, type Meta as PageMeta } from './api';
import { Badge, Field, LicenseFields, PLAN_FA, STATUS_FA, emptyLicense, errText, fa, toPayload, type Meta, type Status, type Tenant } from './common';
import Detail from './Detail';
import OtpSettings from './OtpSettings';

interface Stats { total: number; byStatus: Partial<Record<Status, number>> }

/* ---------- ورود ---------- */
function Login({ onDone }: { onDone: (m: Me) => void }) {
  const [phone, setPhone] = useState(''); const [password, setPassword] = useState('');
  const [err, setErr] = useState(''); const [busy, setBusy] = useState(false);
  const submit = async (e: FormEvent) => {
    e.preventDefault(); setBusy(true); setErr('');
    try { onDone(await login(phone, password)); } catch (x) { setErr(errText(x)); } finally { setBusy(false); }
  };
  return (
    <form className="card login" onSubmit={submit}>
      <h1>مدیریت پلتفرم</h1>
      <Field label="شماره موبایل"><input value={phone} onChange={(e) => setPhone(e.target.value)} dir="ltr" autoComplete="username" required /></Field>
      <Field label="رمز عبور"><input type="password" value={password} onChange={(e) => setPassword(e.target.value)} dir="ltr" autoComplete="current-password" required /></Field>
      {err && <p className="err">{err}</p>}
      <button disabled={busy}>{busy ? '...' : 'ورود'}</button>
    </form>
  );
}

/* ---------- فهرست فروشگاه‌ها ---------- */
function List({ open, create }: { open: (id: string) => void; create: () => void }) {
  const [rows, setRows] = useState<Tenant[]>([]); const [meta, setMeta] = useState<PageMeta>(); const [stats, setStats] = useState<Stats>();
  const [search, setSearch] = useState(''); const [page, setPage] = useState(1); const [err, setErr] = useState('');
  useEffect(() => {
    const t = setTimeout(() => {
      api<Tenant[]>('GET', `/platform/tenants?page=${page}&search=${encodeURIComponent(search)}`).then((r) => { setRows(r.data); setMeta(r.meta); setErr(''); }).catch((e) => setErr(errText(e)));
    }, 250);
    return () => clearTimeout(t);
  }, [search, page]);
  useEffect(() => { api<Stats>('GET', '/platform/stats').then((r) => setStats(r.data)).catch(() => { }); }, []);
  return (
    <>
      <div className="stats">
        <div className="card"><b>{stats?.total ?? '…'}</b><span>کل فروشگاه‌ها</span></div>
        {(Object.keys(STATUS_FA) as Status[]).map((s) => <div className="card" key={s}><b>{stats?.byStatus[s] ?? 0}</b><span>{STATUS_FA[s]}</span></div>)}
      </div>
      <div className="bar">
        <input placeholder="جستجوی نام، نشانی یا موبایل" value={search} onChange={(e) => { setSearch(e.target.value); setPage(1); }} />
        <button onClick={create}>+ فروشگاه جدید</button>
      </div>
      {err && <p className="err">{err}</p>}
      <div className="scroll card">
        <table>
          <thead><tr><th>فروشگاه</th><th>مالک</th><th>پلن</th><th>وضعیت</th><th>پایان</th><th>کاربران</th><th>آخرین ورود</th></tr></thead>
          <tbody>
            {rows.map((t) => (
              <tr key={t.id} onClick={() => open(t.id)}>
                <td><b>{t.name}</b><small dir="ltr">{t.slug}</small></td>
                <td>{t.ownerName}<small dir="ltr">{t.ownerPhone}</small></td>
                <td>{PLAN_FA[t.planType]}</td><td><Badge s={t.planStatus} /></td>
                <td>{fa(t.planStatus === 'TRIAL' ? t.trialEndDate : t.subscriptionEnd)}</td>
                <td>{t._count?.users}</td><td>{fa(t.lastLoginAt)}</td>
              </tr>
            ))}
            {!rows.length && <tr><td colSpan={7} className="muted">فروشگاهی پیدا نشد</td></tr>}
          </tbody>
        </table>
      </div>
      {meta && meta.totalPages > 1 && (
        <div className="bar"><button disabled={page <= 1} onClick={() => setPage(page - 1)}>قبلی</button><span>{page} / {meta.totalPages}</span><button disabled={page >= meta.totalPages} onClick={() => setPage(page + 1)}>بعدی</button></div>
      )}
    </>
  );
}

/* ---------- ثبت فروشگاه ---------- */
function Create({ meta, done, back }: { meta: Meta; done: (id: string) => void; back: () => void }) {
  const [f, setF] = useState({ tenantName: '', tenantSlug: '', name: '', phone: '', email: '', password: '' });
  const [withLicense, setWithLicense] = useState(false); const [lic, setLic] = useState(() => emptyLicense(meta));
  const [err, setErr] = useState(''); const [busy, setBusy] = useState(false);
  const up = (k: keyof typeof f) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value });
  const submit = async (e: FormEvent) => {
    e.preventDefault(); setBusy(true); setErr('');
    try {
      const body = { ...f, email: f.email || undefined, ...(withLicense ? { license: toPayload(lic) } : {}) };
      done((await api<Tenant>('POST', '/platform/tenants', body)).data.id);
    } catch (x) { setErr(errText(x)); } finally { setBusy(false); }
  };
  return (
    <form className="card" onSubmit={submit}>
      <h2>ثبت فروشگاه جدید</h2>
      <div className="grid">
        <Field label="نام فروشگاه"><input value={f.tenantName} onChange={up('tenantName')} required /></Field>
        <Field label="نشانی اختصاصی (انگلیسی)"><input value={f.tenantSlug} onChange={up('tenantSlug')} dir="ltr" required /></Field>
        <Field label="نام مدیر"><input value={f.name} onChange={up('name')} required /></Field>
        <Field label="موبایل مدیر (نام کاربری)"><input value={f.phone} onChange={up('phone')} dir="ltr" required /></Field>
        <Field label="ایمیل (اختیاری)"><input type="email" value={f.email} onChange={up('email')} dir="ltr" /></Field>
        <Field label="رمز اولیه (حداقل ۶ کاراکتر)"><input type="text" value={f.password} onChange={up('password')} dir="ltr" minLength={6} required /></Field>
      </div>
      <label className="check"><input type="checkbox" checked={withLicense} onChange={(e) => setWithLicense(e.target.checked)} /> تعیین لایسنس و امکانات (وگرنه آزمایشی ۳۰ روزه با همه‌ی امکانات)</label>
      {withLicense && <LicenseFields v={lic} set={setLic} meta={meta} />}
      {err && <p className="err">{err}</p>}
      <div className="bar"><button disabled={busy}>{busy ? '...' : 'ثبت'}</button><button type="button" className="ghost" onClick={back}>انصراف</button></div>
    </form>
  );
}

/* ---------- ریشه ---------- */
type Route = { name: 'list' } | { name: 'new' } | { name: 'otp' } | { name: 'tenant'; id: string };

export default function App() {
  const [me, setMe] = useState<Me | null>(() => { try { return hasSession() ? JSON.parse(sessionStorage.getItem('adm.me') ?? 'null') : null; } catch { return null; } });
  const [route, setRoute] = useState<Route>({ name: 'list' });
  const [meta, setMeta] = useState<Meta>(); const [metaErr, setMetaErr] = useState('');
  const out = useCallback(() => { logout(); sessionStorage.removeItem('adm.me'); setMe(null); setMeta(undefined); }, []);
  useEffect(() => setLogoutHandler(out), [out]);
  // فهرست امکانات و قالب پلن‌ها از سرور می‌آید تا با بکند همیشه یکی باشد
  useEffect(() => { if (me) api<Meta>('GET', '/platform/meta').then((r) => setMeta(r.data)).catch((e) => setMetaErr(errText(e))); }, [me]);

  if (!me) return <main><Login onDone={(m) => { sessionStorage.setItem('adm.me', JSON.stringify(m)); setMe(m); }} /></main>;
  return (
    <main>
      <header><b>مدیریت پلتفرم</b><span>{me.name}</span><button className="ghost" onClick={() => setRoute({ name: 'otp' })}>پیامک OTP</button><button className="ghost" onClick={out}>خروج</button></header>
      {metaErr && <p className="err">{metaErr}</p>}
      {route.name === 'list' && <List open={(id) => setRoute({ name: 'tenant', id })} create={() => setRoute({ name: 'new' })} />}
      {route.name === 'otp' && <OtpSettings back={() => setRoute({ name: 'list' })} />}
      {meta && route.name === 'new' && <Create meta={meta} done={(id) => setRoute({ name: 'tenant', id })} back={() => setRoute({ name: 'list' })} />}
      {meta && route.name === 'tenant' && <Detail id={route.id} meta={meta} back={() => setRoute({ name: 'list' })} />}
    </main>
  );
}
