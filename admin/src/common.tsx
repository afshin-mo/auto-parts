import type { ReactNode } from 'react';
import { ApiError } from './api';

export type Plan = 'FREE' | 'BASIC' | 'PRO' | 'ENTERPRISE' | 'TESTER';
export type Status = 'TRIAL' | 'ACTIVE' | 'SUSPENDED' | 'EXPIRED' | 'CANCELLED';
export const PLAN_FA: Record<Plan, string> = { FREE: 'رایگان', BASIC: 'پایه', PRO: 'حرفه‌ای', ENTERPRISE: 'سازمانی', TESTER: 'تستر' };
export const STATUS_FA: Record<Status, string> = { TRIAL: 'آزمایشی', ACTIVE: 'فعال', SUSPENDED: 'تعلیق', EXPIRED: 'منقضی', CANCELLED: 'لغو' };

export interface Meta {
  features: { key: string; label: string }[];
  plans: Record<Plan, { label: string; maxProducts: number; maxUsers: number; maxBranches: number; features: string[] }>;
}
export interface Admin { id: string; name: string; phone: string; isActive: boolean; lastLoginAt: string | null }
export interface Tenant {
  id: string; name: string; slug: string; ownerName: string; ownerPhone: string;
  planType: Plan; planStatus: Status; trialEndDate: string | null; subscriptionStart: string | null; subscriptionEnd: string | null;
  maxProducts: number; maxUsers: number; maxBranches: number; enabledFeatures: string[]; lastLoginAt: string | null; createdAt: string;
  usage?: { products: number; users: number; branches: number }; admins?: Admin[]; _count?: { users: number };
}

export const fa = (v: string | null) => (v ? new Date(v).toLocaleDateString('fa-IR') : '—');
const toInput = (v: string | null) => (v ? new Date(v).toLocaleDateString('en-CA') : '');
const fromInput = (d: string, endOfDay: boolean) => new Date(`${d}T${endOfDay ? '23:59:59' : '00:00:00'}`).toISOString();
export const errText = (e: unknown) => (e instanceof ApiError ? [e.message, ...(e.details ?? [])].join(' — ') : 'خطای ناشناخته');

/* ---------- لایسنس ---------- */
export interface LicenseForm { planType: Plan; planStatus: Status; trialEndDate: string; subscriptionStart: string; subscriptionEnd: string; maxProducts: string; maxUsers: string; maxBranches: string; features: string[] }
export const emptyLicense = (meta: Meta): LicenseForm => ({ planType: 'FREE', planStatus: 'TRIAL', trialEndDate: '', subscriptionStart: '', subscriptionEnd: '', maxProducts: '100', maxUsers: '3', maxBranches: '1', features: meta.features.map((f) => f.key) });
export const toForm = (t: Tenant): LicenseForm => ({
  planType: t.planType, planStatus: t.planStatus, trialEndDate: toInput(t.trialEndDate), subscriptionStart: toInput(t.subscriptionStart), subscriptionEnd: toInput(t.subscriptionEnd),
  maxProducts: String(t.maxProducts), maxUsers: String(t.maxUsers), maxBranches: String(t.maxBranches), features: t.enabledFeatures,
});
export const toPayload = (f: LicenseForm) => ({
  planType: f.planType, planStatus: f.planStatus,
  trialEndDate: f.trialEndDate ? fromInput(f.trialEndDate, true) : null,
  subscriptionStart: f.subscriptionStart ? fromInput(f.subscriptionStart, false) : null,
  subscriptionEnd: f.subscriptionEnd ? fromInput(f.subscriptionEnd, true) : null,
  maxProducts: Number(f.maxProducts), maxUsers: Number(f.maxUsers), maxBranches: Number(f.maxBranches),
  features: f.features,
});

export const Field = ({ label, children }: { label: string; children: ReactNode }) => <label className="field"><span>{label}</span>{children}</label>;
export const Badge = ({ s }: { s: Status }) => <span className={`badge ${s.toLowerCase()}`}>{STATUS_FA[s]}</span>;

export function LicenseFields({ v, set, meta }: { v: LicenseForm; set: (v: LicenseForm) => void; meta: Meta }) {
  const up = (k: Exclude<keyof LicenseForm, 'features'>) => (e: { target: { value: string } }) => set({ ...v, [k]: e.target.value });
  const toggle = (key: string) => set({ ...v, features: v.features.includes(key) ? v.features.filter((x) => x !== key) : [...v.features, key] });
  return (
    <>
      <div className="grid">
        <Field label="پلن"><select value={v.planType} onChange={up('planType')}>{Object.entries(PLAN_FA).map(([k, t]) => <option key={k} value={k}>{t}</option>)}</select></Field>
        <Field label="وضعیت"><select value={v.planStatus} onChange={up('planStatus')}>{Object.entries(STATUS_FA).map(([k, t]) => <option key={k} value={k}>{t}</option>)}</select></Field>
        <Field label="پایان دوره‌ی آزمایشی"><input type="date" value={v.trialEndDate} onChange={up('trialEndDate')} /></Field>
        <Field label="شروع اشتراک"><input type="date" value={v.subscriptionStart} onChange={up('subscriptionStart')} /></Field>
        <Field label="پایان اشتراک (خالی = نامحدود)"><input type="date" value={v.subscriptionEnd} onChange={up('subscriptionEnd')} /></Field>
        <Field label="سقف کالا (۰ = هیچ کالایی)"><input type="number" min={0} value={v.maxProducts} onChange={up('maxProducts')} /></Field>
        <Field label="سقف کاربر"><input type="number" min={1} value={v.maxUsers} onChange={up('maxUsers')} /></Field>
        <Field label="سقف شعبه"><input type="number" min={1} value={v.maxBranches} onChange={up('maxBranches')} /></Field>
      </div>
      <p className="muted">امکانات روشن (فروش، خرید، کالا، انبار، طرف‌حساب و دریافت/پرداخت همیشه روشن‌اند)</p>
      <div className="checks">
        {meta.features.map((f) => <label key={f.key}><input type="checkbox" checked={v.features.includes(f.key)} onChange={() => toggle(f.key)} /> {f.label}</label>)}
      </div>
    </>
  );
}

/* ---------- نمایش جزئیات سوابق ---------- */
const KEY_FA: Record<string, string> = {
  planType: 'پلن', planStatus: 'وضعیت', trialEndDate: 'پایان آزمایشی', subscriptionStart: 'شروع اشتراک', subscriptionEnd: 'پایان اشتراک',
  maxProducts: 'سقف کالا', maxUsers: 'سقف کاربر', maxBranches: 'سقف شعبه', features: 'امکانات', amount: 'مبلغ', method: 'روش', reference: 'پیگیری',
  extendDays: 'تمدید (روز)', isActive: 'فعال', name: 'نام', phone: 'موبایل', role: 'نقش',
};
function fmtVal(k: string, v: unknown): string {
  if (v === null) return 'نامحدود';
  if (Array.isArray(v)) return k === 'features' ? `${v.filter((x) => x !== 'core').length} مورد` : v.join(', ');
  if (typeof v === 'boolean') return v ? 'بله' : 'خیر';
  if (k === 'planType') return PLAN_FA[v as Plan] ?? String(v);
  if (k === 'planStatus') return STATUS_FA[v as Status] ?? String(v);
  if (/Date$|^subscription(Start|End)$/.test(k) && typeof v === 'string') return fa(v);
  return String(v);
}
export function summarize(d: unknown): string {
  if (!d || typeof d !== 'object') return '';
  return Object.entries(d as Record<string, unknown>).filter(([k]) => k !== 'password').map(([k, v]) => `${KEY_FA[k] ?? k}: ${fmtVal(k, v)}`).join('، ');
}
