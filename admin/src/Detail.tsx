import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { api } from './api';
import { Badge, Field, LicenseFields, PLAN_FA, errText, fa, summarize, toForm, toPayload, type LicenseForm, type Meta, type Plan, type Tenant } from './common';

interface TUser { id: string; name: string; phone: string; role: string; roleName: string | null; isActive: boolean; lastLoginAt: string | null }
interface Ev { id: string; at: string; by: string; label: string; details: unknown }
interface Pay { id: string; at: string; invoiceNumber: string; amount: number; period: string; status: string; method: string | null; reference: string | null }
interface Hist { events: Ev[]; payments: Pay[] }

const ROLE_FA: Record<string, string> = { TENANT_ADMIN: 'مدیر فروشگاه', MANAGER: 'مدیر', SALESMAN: 'فروشنده', ACCOUNTANT: 'حسابدار', WAREHOUSE: 'انباردار' };
const dt = (v: string) => new Date(v).toLocaleString('fa-IR');

export default function Detail({ id, meta, back }: { id: string; meta: Meta; back: () => void }) {
  const base = `/platform/tenants/${id}`;
  const [t, setT] = useState<Tenant>(); const [form, setForm] = useState<LicenseForm>();
  const [users, setUsers] = useState<TUser[]>([]); const [hist, setHist] = useState<Hist>({ events: [], payments: [] });
  const [msg, setMsg] = useState(''); const [err, setErr] = useState(''); const [busy, setBusy] = useState(false);
  const [tab, setTab] = useState<'pay' | 'log'>('pay');

  const apply = (x: Tenant) => { setT(x); setForm(toForm(x)); };
  const loadUsers = useCallback(async () => setUsers((await api<TUser[]>('GET', `${base}/users`)).data), [base]);
  const loadHist = useCallback(async () => setHist((await api<Hist>('GET', `${base}/history`)).data), [base]);
  useEffect(() => {
    Promise.all([api<Tenant>('GET', base), loadUsers(), loadHist()]).then(([r]) => apply(r.data)).catch((e) => setErr(errText(e)));
  }, [base, loadUsers, loadHist]);

  /** اجرای یک عملیات با پیام موفقیت/خطا؛ پس از هر تغییر، سوابق تازه می‌شود */
  const run = async (fn: () => Promise<void>, ok: string) => {
    setBusy(true); setErr(''); setMsg('');
    try { await fn(); await loadHist(); setMsg(ok); } catch (x) { setErr(errText(x)); } finally { setBusy(false); }
  };
  const patch = (body: object, ok: string) => run(async () => apply((await api<Tenant>('PATCH', `${base}/license`, body)).data), ok);
  const reloadTenant = async () => apply((await api<Tenant>('GET', base)).data);

  const extend = (days: number) => {
    if (!t) return;
    const cur = t.subscriptionEnd && new Date(t.subscriptionEnd) > new Date() ? new Date(t.subscriptionEnd) : new Date();
    cur.setDate(cur.getDate() + days);
    patch({ planStatus: 'ACTIVE', subscriptionStart: t.subscriptionStart ?? new Date().toISOString(), subscriptionEnd: cur.toISOString() }, `اشتراک تا ${fa(cur.toISOString())} تمدید شد`);
  };
  const applyPlan = (p: Plan) => {
    const pr = meta.plans[p];
    if (!confirm(`پلن «${pr.label}» اعمال شود؟\nسقف‌ها: ${pr.maxProducts.toLocaleString('fa-IR')} کالا، ${pr.maxUsers} کاربر، ${pr.maxBranches} شعبه، و ${pr.features.length} امکان اختیاری.\n${p === 'TESTER' ? 'وضعیت «آزمایشی» می‌شود، ۳۰ روز اعتبار دارد (اشتراک فعلی پاک می‌شود) و ورود از فایل، مودیان و پیامک بسته است.' : 'بازه‌ی زمانی و وضعیت لایسنس دست‌نخورده می‌ماند.'}`)) return;
    run(async () => { apply((await api<Tenant>('POST', `${base}/apply-plan`, { planType: p })).data); }, `پلن ${pr.label} اعمال شد`);
  };
  const toggleUser = (u: TUser) => run(async () => { await api('PATCH', `${base}/users/${u.id}`, { isActive: !u.isActive }); await loadUsers(); await reloadTenant(); }, u.isActive ? 'کاربر غیرفعال شد' : 'کاربر فعال شد');

  if (!t || !form) return <>{err ? <p className="err">{err}</p> : <p className="muted">در حال بارگذاری…</p>}<button className="ghost" onClick={back}>بازگشت</button></>;
  return (
    <>
      <div className="bar"><button className="ghost" onClick={back}>← فهرست</button><h2>{t.name} <Badge s={t.planStatus} /></h2></div>
      {msg && <p className="ok">{msg}</p>}{err && <p className="err">{err}</p>}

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

      <div className="card">
        <h3>اعمال پلن آماده</h3>
        <p className="muted">فقط سقف‌ها و امکانات را عوض می‌کند. پلن فعلی: {PLAN_FA[t.planType]}</p>
        <div className="bar">{(Object.keys(meta.plans) as Plan[]).map((p) => <button key={p} disabled={busy} className={p === t.planType ? '' : 'ghost'} onClick={() => applyPlan(p)}>{meta.plans[p].label}</button>)}</div>
      </div>

      <form className="card" onSubmit={(e) => { e.preventDefault(); patch(toPayload(form), 'لایسنس ذخیره شد'); }}>
        <h3>لایسنس و امکانات</h3>
        <LicenseFields v={form} set={setForm} meta={meta} />
        <div className="bar"><button disabled={busy}>ذخیره</button></div>
      </form>

      <UsersCard base={base} users={users} busy={busy} toggle={toggleUser} run={run} reload={async () => { await loadUsers(); await reloadTenant(); }} />

      <div className="card">
        <div className="bar seg"><button type="button" className={tab === 'pay' ? 'on' : 'ghost'} onClick={() => setTab('pay')}>پرداخت‌های اشتراک</button><button type="button" className={tab === 'log' ? 'on' : 'ghost'} onClick={() => setTab('log')}>سوابق تغییرات</button></div>
        {tab === 'pay'
          ? <Payments base={base} pays={hist.payments} busy={busy} run={run} reload={async () => { await reloadTenant(); }} />
          : <div className="scroll"><table><thead><tr><th>زمان</th><th>عملیات</th><th>جزئیات</th><th>توسط</th></tr></thead><tbody>
            {hist.events.map((e) => <tr key={e.id}><td>{dt(e.at)}</td><td>{e.label}</td><td className="muted">{summarize(e.details)}</td><td>{e.by}</td></tr>)}
            {!hist.events.length && <tr><td colSpan={4} className="muted">هنوز تغییری ثبت نشده</td></tr>}
          </tbody></table></div>}
      </div>
    </>
  );
}

type Run = (fn: () => Promise<void>, ok: string) => Promise<void>;

function UsersCard({ base, users, busy, toggle, run, reload }: { base: string; users: TUser[]; busy: boolean; toggle: (u: TUser) => void; run: Run; reload: () => Promise<void> }) {
  const [open, setOpen] = useState(false); const [f, setF] = useState({ name: '', phone: '', password: '', role: 'SALESMAN' });
  const [pwFor, setPwFor] = useState<string | null>(null); const [pw, setPw] = useState('');
  const add = (e: FormEvent) => { e.preventDefault(); run(async () => { await api('POST', `${base}/users`, f); setF({ name: '', phone: '', password: '', role: 'SALESMAN' }); setOpen(false); await reload(); }, 'کاربر ساخته شد'); };
  const reset = (id: string) => run(async () => { await api('POST', `${base}/users/${id}/reset-password`, { password: pw }); setPwFor(null); setPw(''); }, 'رمز تغییر کرد');
  return (
    <div className="card">
      <div className="bar"><h3>کاربران فروشگاه ({users.length})</h3><button type="button" className="ghost" onClick={() => setOpen(!open)}>{open ? 'بستن' : '+ کاربر جدید'}</button></div>
      {open && (
        <form onSubmit={add} className="grid">
          <Field label="نام"><input value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} required /></Field>
          <Field label="موبایل (نام کاربری)"><input value={f.phone} onChange={(e) => setF({ ...f, phone: e.target.value })} dir="ltr" required /></Field>
          <Field label="رمز اولیه"><input value={f.password} onChange={(e) => setF({ ...f, password: e.target.value })} dir="ltr" minLength={6} required /></Field>
          <Field label="نقش"><select value={f.role} onChange={(e) => setF({ ...f, role: e.target.value })}>{Object.entries(ROLE_FA).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></Field>
          <div className="field"><span>&nbsp;</span><button disabled={busy}>ساخت کاربر</button></div>
        </form>
      )}
      <div className="scroll"><table><thead><tr><th>کاربر</th><th>نقش</th><th>آخرین ورود</th><th>وضعیت</th><th></th></tr></thead><tbody>
        {users.map((u) => (
          <tr key={u.id} style={{ cursor: 'default' }}>
            <td>{u.name}<small dir="ltr">{u.phone}</small></td><td>{u.roleName ?? ROLE_FA[u.role] ?? u.role}</td><td>{fa(u.lastLoginAt)}</td>
            <td><span className={`badge ${u.isActive ? 'active' : 'suspended'}`}>{u.isActive ? 'فعال' : 'غیرفعال'}</span></td>
            <td>
              {pwFor === u.id
                ? <span className="row"><input placeholder="رمز جدید" dir="ltr" value={pw} onChange={(e) => setPw(e.target.value)} /><button type="button" disabled={busy || pw.length < 6} onClick={() => reset(u.id)}>ثبت</button><button type="button" className="ghost" onClick={() => setPwFor(null)}>×</button></span>
                : <span className="row"><button type="button" className="ghost" disabled={busy} onClick={() => toggle(u)}>{u.isActive ? 'غیرفعال' : 'فعال'}</button><button type="button" className="ghost" disabled={busy} onClick={() => { setPwFor(u.id); setPw(''); }}>تغییر رمز</button></span>}
            </td>
          </tr>
        ))}
        {!users.length && <tr><td colSpan={5} className="muted">کاربری نیست</td></tr>}
      </tbody></table></div>
    </div>
  );
}

function Payments({ base, pays, busy, run, reload }: { base: string; pays: Pay[]; busy: boolean; run: Run; reload: () => Promise<void> }) {
  const [f, setF] = useState({ amount: '', method: 'کارت‌به‌کارت', reference: '', extendDays: '30' });
  const submit = (e: FormEvent) => {
    e.preventDefault();
    run(async () => { await api('POST', `${base}/payments`, { amount: Number(f.amount), method: f.method, reference: f.reference || undefined, extendDays: Number(f.extendDays) }); setF({ ...f, amount: '', reference: '' }); await reload(); }, 'پرداخت ثبت شد');
  };
  return (
    <>
      <form onSubmit={submit} className="grid">
        <Field label="مبلغ (ریال)"><input type="number" min={0} value={f.amount} onChange={(e) => setF({ ...f, amount: e.target.value })} dir="ltr" required /></Field>
        <Field label="روش پرداخت"><select value={f.method} onChange={(e) => setF({ ...f, method: e.target.value })}>{['کارت‌به‌کارت', 'نقد', 'واریز بانکی', 'سایر'].map((m) => <option key={m}>{m}</option>)}</select></Field>
        <Field label="شماره پیگیری / توضیح"><input value={f.reference} onChange={(e) => setF({ ...f, reference: e.target.value })} maxLength={100} /></Field>
        <Field label="تمدید اشتراک"><select value={f.extendDays} onChange={(e) => setF({ ...f, extendDays: e.target.value })}>{[['0', 'بدون تمدید'], ['30', '۳۰ روز'], ['90', '۹۰ روز'], ['180', '۱۸۰ روز'], ['365', 'یک سال']].map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></Field>
        <div className="field"><span>&nbsp;</span><button disabled={busy}>ثبت پرداخت</button></div>
      </form>
      <div className="scroll"><table><thead><tr><th>زمان</th><th>شماره</th><th>مبلغ</th><th>روش</th><th>تمدید</th><th>پیگیری</th></tr></thead><tbody>
        {pays.map((p) => <tr key={p.id} style={{ cursor: 'default' }}><td>{dt(p.at)}</td><td dir="ltr">{p.invoiceNumber}</td><td>{p.amount.toLocaleString('fa-IR')}</td><td>{p.method}</td><td>{p.period}</td><td>{p.reference ?? '—'}</td></tr>)}
        {!pays.length && <tr><td colSpan={6} className="muted">پرداختی ثبت نشده</td></tr>}
      </tbody></table></div>
    </>
  );
}
