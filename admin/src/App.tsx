import { useCallback, useEffect, useState, type FormEvent, type ReactNode } from 'react';
import { ApiError, api, hasSession, login, logout, setLogoutHandler, type Me, type Meta } from './api';

type Plan = 'FREE' | 'BASIC' | 'PRO' | 'ENTERPRISE';
type Status = 'TRIAL' | 'ACTIVE' | 'SUSPENDED' | 'EXPIRED' | 'CANCELLED';
const PLAN_FA: Record<Plan, string> = { FREE: 'رایگان', BASIC: 'پایه', PRO: 'حرفه‌ای', ENTERPRISE: 'سازمانی' };
const STATUS_FA: Record<Status, string> = { TRIAL: 'آزمایشی', ACTIVE: 'فعال', SUSPENDED: 'تعلیق', EXPIRED: 'منقضی', CANCELLED: 'لغو' };

interface Admin { id: string; name: string; phone: string; isActive: boolean; lastLoginAt: string | null }
interface Tenant {
  id: string; name: string; slug: string; ownerName: string; ownerPhone: string;
  planType: Plan; planStatus: Status; trialEndDate: string | null; subscriptionStart: string | null; subscriptionEnd: string | null;
  maxProducts: number; maxUsers: number; maxBranches: number; features: string[]; lastLoginAt: string | null; createdAt: string;
  usage?: { products: number; users: number; branches: number }; admins?: Admin[]; _count?: { users: number };
}
interface Stats { total: number; byStatus: Partial<Record<Status, number>> }

const fa = (v: string | null) => (v ? new Date(v).toLocaleDateString('fa-IR') : '—');
const toInput = (v: string | null) => (v ? new Date(v).toLocaleDateString('en-CA') : '');
const fromInput = (d: string, endOfDay: boolean) => new Date(`${d}T${endOfDay ? '23:59:59' : '00:00:00'}`).toISOString();
const errText = (e: unknown) => (e instanceof ApiError ? [e.message, ...(e.details ?? [])].join(' — ') : 'خطای ناشناخته');

/* ---------- فرم لایسنس (برای ثبت و ویرایش) ---------- */
interface LicenseForm { planType: Plan; planStatus: Status; trialEndDate: string; subscriptionStart: string; subscriptionEnd: string; maxProducts: string; maxUsers: string; maxBranches: string; features: string }
const emptyLicense = (): LicenseForm => ({ planType: 'FREE', planStatus: 'TRIAL', trialEndDate: '', subscriptionStart: '', subscriptionEnd: '', maxProducts: '100', maxUsers: '3', maxBranches: '1', features: '' });
const toForm = (t: Tenant): LicenseForm => ({
  planType: t.planType, planStatus: t.planStatus, trialEndDate: toInput(t.trialEndDate), subscriptionStart: toInput(t.subscriptionStart), subscriptionEnd: toInput(t.subscriptionEnd),
  maxProducts: String(t.maxProducts), maxUsers: String(t.maxUsers), maxBranches: String(t.maxBranches), features: t.features.join(', '),
});
const toPayload = (f: LicenseForm) => ({
  planType: f.planType, planStatus: f.planStatus,
  trialEndDate: f.trialEndDate ? fromInput(f.trialEndDate, true) : null,
  subscriptionStart: f.subscriptionStart ? fromInput(f.subscriptionStart, false) : null,
  subscriptionEnd: f.subscriptionEnd ? fromInput(f.subscriptionEnd, true) : null,
  maxProducts: Number(f.maxProducts), maxUsers: Number(f.maxUsers), maxBranches: Number(f.maxBranches),
  features: f.features.split(',').map((s) => s.trim()).filter(Boolean),
});

const Field = ({ label, children }: { label: string; children: ReactNode }) => <label className="field"><span>{label}</span>{children}</label>;

function LicenseFields({ v, set }: { v: LicenseForm; set: (v: LicenseForm) => void }) {
  const up = (k: keyof LicenseForm) => (e: { target: { value: string } }) => set({ ...v, [k]: e.target.value });
  return (
    <div className="grid">
      <Field label="پلن"><select value={v.planType} onChange={up('planType')}>{Object.entries(PLAN_FA).map(([k, t]) => <option key={k} value={k}>{t}</option>)}</select></Field>
      <Field label="وضعیت"><select value={v.planStatus} onChange={up('planStatus')}>{Object.entries(STATUS_FA).map(([k, t]) => <option key={k} value={k}>{t}</option>)}</select></Field>
      <Field label="پایان دوره‌ی آزمایشی"><input type="date" value={v.trialEndDate} onChange={up('trialEndDate')} /></Field>
      <Field label="شروع اشتراک"><input type="date" value={v.subscriptionStart} onChange={up('subscriptionStart')} /></Field>
      <Field label="پایان اشتراک (خالی = نامحدود)"><input type="date" value={v.subscriptionEnd} onChange={up('subscriptionEnd')} /></Field>
      <Field label="سقف کالا"><input type="number" min={0} value={v.maxProducts} onChange={up('maxProducts')} /></Field>
      <Field label="سقف کاربر"><input type="number" min={1} value={v.maxUsers} onChange={up('maxUsers')} /></Field>
      <Field label="سقف شعبه"><input type="number" min={1} value={v.maxBranches} onChange={up('maxBranches')} /></Field>
      <Field label="امکانات (با کاما جدا کنید)"><input value={v.features} onChange={up('features')} dir="ltr" /></Field>
    </div>
  );
}

const Badge = ({ s }: { s: Status }) => <span className={`badge ${s.toLowerCase()}`}>{STATUS_FA[s]}</span>;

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
  const [rows, setRows] = useState<Tenant[]>([]); const [meta, setMeta] = useState<Meta>(); const [stats, setStats] = useState<Stats>();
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
function Create({ done, back }: { done: (id: string) => void; back: () => void }) {
  const [f, setF] = useState({ tenantName: '', tenantSlug: '', name: '', phone: '', email: '', password: '' });
  const [withLicense, setWithLicense] = useState(false); const [lic, setLic] = useState(emptyLicense());
  const [err, setErr] = useState(''); const [busy, setBusy] = useState(false);
  const up = (k: keyof typeof f) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value });
  const submit = async (e: FormEvent) => {
    e.preventDefault(); setBusy(true); setErr('');
    try {
      const body = { ...f, email: f.email || undefined, ...(withLicense ? { license: toPayload(lic) } : {}) };
      const r = await api<Tenant>('POST', '/platform/tenants', body);
      done(r.data.id);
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
      <label className="check"><input type="checkbox" checked={withLicense} onChange={(e) => setWithLicense(e.target.checked)} /> تعیین لایسنس (وگرنه آزمایشی ۳۰ روزه)</label>
      {withLicense && <LicenseFields v={lic} set={setLic} />}
      {err && <p className="err">{err}</p>}
      <div className="bar"><button disabled={busy}>{busy ? '...' : 'ثبت'}</button><button type="button" className="ghost" onClick={back}>انصراف</button></div>
    </form>
  );
}

/* ---------- جزئیات و لایسنس ---------- */
function Detail({ id, back }: { id: string; back: () => void }) {
  const [t, setT] = useState<Tenant>(); const [form, setForm] = useState<LicenseForm>();
  const [msg, setMsg] = useState(''); const [err, setErr] = useState(''); const [busy, setBusy] = useState(false);
  const [pw, setPw] = useState<Record<string, string>>({});
  const apply = (x: Tenant) => { setT(x); setForm(toForm(x)); };
  useEffect(() => { api<Tenant>('GET', `/platform/tenants/${id}`).then((r) => apply(r.data)).catch((e) => setErr(errText(e))); }, [id]);

  const patch = useCallback(async (body: object, okMsg: string) => {
    setBusy(true); setErr(''); setMsg('');
    try { apply((await api<Tenant>('PATCH', `/platform/tenants/${id}/license`, body)).data); setMsg(okMsg); }
    catch (x) { setErr(errText(x)); } finally { setBusy(false); }
  }, [id]);

  const extend = (days: number) => {
    if (!t) return;
    const base = t.subscriptionEnd && new Date(t.subscriptionEnd) > new Date() ? new Date(t.subscriptionEnd) : new Date();
    base.setDate(base.getDate() + days);
    patch({ planStatus: 'ACTIVE', subscriptionStart: t.subscriptionStart ?? new Date().toISOString(), subscriptionEnd: base.toISOString() }, `اشتراک تا ${fa(base.toISOString())} تمدید شد`);
  };
  const resetPw = async (userId: string) => {
    setErr(''); setMsg('');
    try { await api('POST', `/platform/tenants/${id}/users/${userId}/reset-password`, { password: pw[userId] }); setMsg('رمز تغییر کرد'); setPw({ ...pw, [userId]: '' }); }
    catch (x) { setErr(errText(x)); }
  };

  if (!t || !form) return <>{err ? <p className="err">{err}</p> : <p className="muted">در حال بارگذاری…</p>}<button className="ghost" onClick={back}>بازگشت</button></>;
  return (
    <>
      <div className="bar"><button className="ghost" onClick={back}>← فهرست</button><h2>{t.name} <Badge s={t.planStatus} /></h2></div>
      <div className="card">
        <p className="muted" dir="ltr">{t.slug} · ثبت: {fa(t.createdAt)} · آخرین ورود: {fa(t.lastLoginAt)}</p>
        <p>مصرف: {t.usage?.products} کالا از {t.maxProducts} · {t.usage?.users} کاربر از {t.maxUsers} · {t.usage?.branches} شعبه از {t.maxBranches}</p>
        <div className="bar">
          {t.planStatus === 'SUSPENDED' ? <button disabled={busy} onClick={() => patch({ planStatus: 'ACTIVE' }, 'فعال شد')}>فعال‌سازی</button>
            : <button disabled={busy} className="danger" onClick={() => confirm('فروشگاه تعلیق شود؟ کاربران فوراً دسترسی‌شان را از دست می‌دهند.') && patch({ planStatus: 'SUSPENDED' }, 'تعلیق شد')}>تعلیق</button>}
          <button disabled={busy} onClick={() => extend(30)}>تمدید ۳۰ روزه</button>
          <button disabled={busy} onClick={() => extend(365)}>تمدید یک‌ساله</button>
        </div>
      </div>
      <form className="card" onSubmit={(e) => { e.preventDefault(); patch(toPayload(form), 'لایسنس ذخیره شد'); }}>
        <h3>لایسنس</h3>
        <LicenseFields v={form} set={setForm} />
        <div className="bar"><button disabled={busy}>ذخیره</button></div>
      </form>
      <div className="card">
        <h3>مدیران فروشگاه</h3>
        {t.admins?.map((a) => (
          <div className="row" key={a.id}>
            <span>{a.name} <small dir="ltr">{a.phone}</small></span>
            <input type="text" placeholder="رمز جدید" dir="ltr" value={pw[a.id] ?? ''} onChange={(e) => setPw({ ...pw, [a.id]: e.target.value })} />
            <button type="button" disabled={(pw[a.id] ?? '').length < 6} onClick={() => resetPw(a.id)}>تغییر رمز</button>
          </div>
        ))}
      </div>
      {msg && <p className="ok">{msg}</p>}{err && <p className="err">{err}</p>}
    </>
  );
}

/* ---------- ریشه ---------- */
type Route = { name: 'list' } | { name: 'new' } | { name: 'tenant'; id: string };

export default function App() {
  const [me, setMe] = useState<Me | null>(() => { try { return hasSession() ? JSON.parse(sessionStorage.getItem('adm.me') ?? 'null') : null; } catch { return null; } });
  const [route, setRoute] = useState<Route>({ name: 'list' });
  const out = useCallback(() => { logout(); sessionStorage.removeItem('adm.me'); setMe(null); }, []);
  useEffect(() => setLogoutHandler(out), [out]);

  if (!me) return <main><Login onDone={(m) => { sessionStorage.setItem('adm.me', JSON.stringify(m)); setMe(m); }} /></main>;
  return (
    <main>
      <header><b>مدیریت پلتفرم</b><span>{me.name}</span><button className="ghost" onClick={out}>خروج</button></header>
      {route.name === 'list' && <List open={(id) => setRoute({ name: 'tenant', id })} create={() => setRoute({ name: 'new' })} />}
      {route.name === 'new' && <Create done={(id) => setRoute({ name: 'tenant', id })} back={() => setRoute({ name: 'list' })} />}
      {route.name === 'tenant' && <Detail id={route.id} back={() => setRoute({ name: 'list' })} />}
    </main>
  );
}
