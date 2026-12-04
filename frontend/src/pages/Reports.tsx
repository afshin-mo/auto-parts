import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { api, ApiError } from '../lib/api';
import { PageHead, Field, Loading, Empty, DataTable, useUi } from '../components/ui';
import { useAuth } from '../lib/auth';
import { JalaliDate } from '../components/JalaliDate';
import { currentMonthStartISO, currentYearStartISO, todayISO, addDaysISO } from '../lib/jalali';
import { fmtCompact, fmtDate, fmtMoney, fmtNum, toFa } from '../lib/format';

interface Sales { rows: { label: string; count: number; total: number; vat: number; discount: number }[]; totals: { count: number; total: number; vat: number; discount: number } }
interface Profit { revenue: number; cogs: number; grossProfit: number; expenses: number; netProfit: number; marginPercent: number }
interface Top { productId: string; name: string; sku: string; quantity: number; revenue: number }
interface Mover { productId: string; sku: string; name: string; stock: number; soldQty: number; lastSaleAt: string | null; daysSinceLastSale: number | null; stockValue: number; turnover: number | null; coverDays: number | null }
interface Movers { days: number; summary: { fastCount: number; slowCount: number; deadCount: number; deadStockValue: number; totalSoldQty: number }; fast: Mover[]; slow: Mover[]; dead: Mover[] }
interface Recv { total: number; parties: { id: string; name: string; currentBalance: number; mobile?: string }[] }
interface PRow { id: string; invoiceNumber: string; date: string; type: 'SALE' | 'SALE_RETURN'; party: string; originalNumber: string | null; revenue: number; cogs: number; profit: number }
interface PExp { id: string; date: string; label: string; amount: number }
interface PDetails { rows: PRow[]; expenses: PExp[]; totals: { revenue: number; cogs: number; grossProfit: number; expenses: number; netProfit: number } }

const TYPE_LABEL: Record<string, string> = { SALE: 'فروش', SALE_RETURN: 'برگشت از فروش' };
const esc = (s: unknown) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c] as string));

/** جدول HTML جزئیات سود و زیان؛ برای چاپ (مبلغ با واحد) و اکسل (عدد خام برای جمعزدن) */
function detailsHtml(d: PDetails, from: string, to: string, fmt: (n: number) => string) {
  const th = (t: string) => `<th style="border:1px solid #888;padding:4px 8px;background:#eee">${t}</th>`;
  const td = (t: unknown, num = false, color = '') => `<td style="border:1px solid #bbb;padding:4px 8px;${num ? 'text-align:left;' : ''}${color ? `color:${color};` : ''}">${esc(t)}</td>`;
  const rows = d.rows.map((r) => `<tr>${td(r.invoiceNumber)}${td(fmtDate(r.date))}${td(TYPE_LABEL[r.type])}${td(r.party)}${td(r.originalNumber ?? '')}${td(fmt(r.revenue), true, r.type === 'SALE_RETURN' ? '#b00' : '')}${td(fmt(r.cogs), true, r.type === 'SALE_RETURN' ? '#b00' : '')}${td(fmt(r.profit), true, r.profit < 0 ? '#b00' : '')}</tr>`).join('');
  const exp = d.expenses.map((e) => `<tr>${td('هزینه')}${td(fmtDate(e.date))}${td(e.label)}${td('')}${td('')}${td('')}${td('')}${td(fmt(-e.amount), true, '#b00')}</tr>`).join('');
  const t = d.totals;
  const sum = (label: string, v: number) => `<tr><td colspan="7" style="border:1px solid #888;padding:4px 8px;font-weight:bold">${label}</td>${td(fmt(v), true, v < 0 ? '#b00' : '')}</tr>`;
  return `<h3>جزئیات سود و زیان — از ${fmtDate(from)} تا ${fmtDate(to)} (مبالغ به ریال)</h3>
<table style="border-collapse:collapse;font-size:12px"><thead><tr>${['شماره فاکتور', 'تاریخ', 'نوع', 'مشتری / شرح', 'فاکتور اصلی (برای برگشتی)', 'فروش خالص بدون مالیات (ریال)', 'بهای تمام‌شده (ریال)', 'سود / هزینه (ریال)'].map(th).join('')}</tr></thead>
<tbody>${rows}${exp}</tbody>
<tfoot>${sum('جمع فروش خالص', t.revenue)}${sum('جمع بهای تمام‌شده', t.cogs)}${sum('سود ناخالص', t.grossProfit)}${sum('جمع هزینه‌ها', t.expenses)}${sum('سود خالص', t.netProfit)}</tfoot></table>`;
}

function ProfitDetails({ from, to, summary }: { from: string; to: string; summary?: Profit }) {
  const { toast } = useUi();
  const [open, setOpen] = useState(false);
  const { data, isLoading, isError, error } = useQuery({ enabled: open, queryKey: ['rep-profit-details', from, to], queryFn: async () => (await api.get<PDetails>('/reports/profit/details', { from, to })).data });

  const print = () => {
    if (!data) return;
    const w = window.open('', '_blank');
    if (!w) { toast('مرورگر باز شدن پنجره‌ی چاپ را مسدود کرد؛ اجازه‌ی نمایش پنجره را بدهید', 'error'); return; }
    w.document.write(`<html dir="rtl" lang="fa"><head><meta charset="utf-8"><title>جزئیات سود و زیان</title></head><body style="font-family:Tahoma,sans-serif">${detailsHtml(data, from, to, (n) => fmtMoney(n))}</body></html>`);
    w.document.close(); w.focus(); w.print();
  };
  const excel = () => {
    if (!data) return;
    // فایل قابل‌بازکردن در Excel (جدول HTML با پسوند xls)؛ مبالغ عدد خام هستند تا قابل جمعزدن باشند
    const html = `<html xmlns:x="urn:schemas-microsoft-com:office:excel"><head><meta charset="utf-8"></head><body dir="rtl">${detailsHtml(data, from, to, (n) => String(Math.round(n)))}</body></html>`;
    const blob = new Blob(['\ufeff', html], { type: 'application/vnd.ms-excel;charset=utf-8' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = `profit-details-${from}_${to}.xls`; a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  };

  const diff = data && summary ? Math.round(data.totals.netProfit - summary.netProfit) : null;
  return (
    <section className="sheet" style={{ marginBottom: 16 }}>
      <div className="sheet__head"><h2>جزئیات سود و زیان (مغایرت‌گیری)</h2><span className="grow" />
        {data && <><button className="btn btn--sm" onClick={print}>چاپ</button><button className="btn btn--sm" onClick={excel}>خروجی اکسل</button></>}
        <button className="btn btn--sm btn--primary" onClick={() => setOpen((o) => !o)}>{open ? 'بستن' : 'نمایش جزئیات'}</button>
      </div>
      {open && (isLoading ? <Loading /> : isError ? <div className="callout red" style={{ margin: 12 }}>دریافت جزئیات ناموفق بود: {(error as ApiError)?.message || 'خطای نامشخص'}</div> : !data ? null : (
        <div className="sheet__body stack" style={{ gap: 12 }}>
          <div className="muted sm">هر فاکتور فروش با علامت مثبت و هر فاکتور برگشتی با علامت منفی محاسبه می‌شود؛ فاکتورهای لغوشده حذف هستند. مبالغ به ریال است.</div>
          {diff !== null && <div className={`callout ${diff === 0 ? '' : 'red'}`}>{diff === 0 ? 'جمع جزئیات با «صورت سود و زیان» دقیقاً برابر است.' : <>اختلاف جمع جزئیات با «صورت سود و زیان»: <b>{fmtMoney(diff)}</b></>}</div>}
          <DataTable rows={data.rows} rowKey={(r) => r.id} empty={<Empty icon="chart" title="در این بازه فاکتوری نیست" />}
            rowClass={(r) => (r.type === 'SALE_RETURN' ? 'dim' : '')}
            cols={[
              { key: 'n', title: 'شماره', render: (r) => <span className="sku">{r.invoiceNumber}</span> },
              { key: 'd', title: 'تاریخ', render: (r) => fmtDate(r.date) },
              { key: 't', title: 'نوع', render: (r) => (r.type === 'SALE_RETURN' ? <span className="t-neg">{TYPE_LABEL[r.type]}{r.originalNumber ? ` (از ${toFa(r.originalNumber)})` : ''}</span> : TYPE_LABEL[r.type]) },
              { key: 'p', title: 'مشتری', render: (r) => r.party },
              { key: 'r', title: 'فروش خالص (ریال)', num: true, render: (r) => fmtMoney(r.revenue) },
              { key: 'c', title: 'بهای تمام‌شده (ریال)', num: true, render: (r) => fmtMoney(r.cogs) },
              { key: 'pr', title: 'سود (ریال)', num: true, render: (r) => <b className={r.profit < 0 ? 't-neg' : ''}>{fmtMoney(r.profit)}</b> },
            ]}
            foot={<tr><td colSpan={4}>جمع (سود ناخالص)</td><td className="n">{fmtMoney(data.totals.revenue)}</td><td className="n">{fmtMoney(data.totals.cogs)}</td><td className="n">{fmtMoney(data.totals.grossProfit)}</td></tr>} />
          {data.expenses.length > 0 && <DataTable rows={data.expenses} rowKey={(r) => r.id}
            cols={[
              { key: 'd', title: 'تاریخ هزینه', render: (r) => fmtDate(r.date) },
              { key: 'l', title: 'شرح هزینه', render: (r) => r.label },
              { key: 'a', title: 'مبلغ (ریال)', num: true, render: (r) => fmtMoney(r.amount) },
            ]}
            foot={<tr><td colSpan={2}>جمع هزینه‌ها — سود خالص: {fmtMoney(data.totals.netProfit)}</td><td className="n">{fmtMoney(data.totals.expenses)}</td></tr>} />}
        </div>
      ))}
    </section>
  );
}

function MoversReport({ from, to }: { from: string; to: string }) {
  const [tab, setTab] = useState<'fast' | 'slow' | 'dead'>('fast');
  const { data, isLoading } = useQuery({ queryKey: ['rep-movers', from, to], queryFn: async () => (await api.get<Movers>('/reports/product-movers', { from, to, limit: 100 })).data });
  const TABS = [['fast', 'پرفروش', data?.summary.fastCount], ['slow', 'کم‌فروش', data?.summary.slowCount], ['dead', 'بی‌گردش (راکد)', data?.summary.deadCount]] as const;
  return (
    <section className="sheet" style={{ marginTop: 16 }}>
      <div className="sheet__head"><h2>گردش کالا</h2><span className="muted sm">بر اساس فروش واقعی انبار در همین بازه ({toFa(data?.days ?? 0)} روز)</span></div>
      <div className="sheet__body stack" style={{ gap: 12 }}>
        <div className="muted sm">پرفروش = کالاهایی که روی هم ۸۰٪ فروش را می‌سازند · کم‌فروش = بقیه‌ی کالاهای فروخته‌شده · بی‌گردش = موجودی دارد ولی در بازه نفروخته؛ سرمایه‌ی خوابیده: <b className="t-neg">{fmtMoney(data?.summary.deadStockValue ?? 0)}</b></div>
        <div className="tabs">{TABS.map(([k, l, n]) => <button key={k} className={`tab ${tab === k ? 'on' : ''}`} onClick={() => setTab(k)}>{l} ({toFa(n ?? 0)})</button>)}</div>
        <DataTable rows={data?.[tab]} loading={isLoading} rowKey={(r) => r.productId} empty={<Empty icon="chart" title="موردی نیست" hint="بازه‌ی زمانی را بلندتر کنید" />}
          cols={[
            { key: 'sku', title: 'کد', render: (r) => <span className="sku">{r.sku}</span> },
            { key: 'name', title: 'نام کالا', render: (r) => <span className="strong">{r.name}</span> },
            { key: 'sold', title: 'فروش (عدد)', num: true, render: (r) => fmtNum(r.soldQty, 1) },
            { key: 'stock', title: 'موجودی', num: true, render: (r) => fmtNum(r.stock, 1) },
            { key: 'cover', title: 'کفایت موجودی (روز)', num: true, render: (r) => r.coverDays === null ? '—' : toFa(r.coverDays) },
            { key: 'last', title: 'آخرین فروش', render: (r) => r.lastSaleAt ? <span className="muted sm">{fmtDate(r.lastSaleAt)} ({toFa(r.daysSinceLastSale ?? 0)} روز پیش)</span> : <span className="muted sm">هرگز</span> },
            { key: 'val', title: 'ارزش موجودی', num: true, render: (r) => fmtMoney(r.stockValue) },
          ]} />
      </div>
    </section>
  );
}


export default function Reports() {
  const { has } = useAuth();
  const [from, setFrom] = useState(currentMonthStartISO()); const [to, setTo] = useState(todayISO()); const [group, setGroup] = useState<'day' | 'month'>('day');
  const range = { from, to };
  const sales = useQuery({ enabled: has('reports.sales'), queryKey: ['rep-sales', from, to, group], queryFn: async () => (await api.get<Sales>('/reports/sales', { ...range, groupBy: group })).data });
  const profit = useQuery({ enabled: has('reports.profit'), queryKey: ['rep-profit', from, to], queryFn: async () => (await api.get<Profit>('/reports/profit', range)).data });
  const top = useQuery({ enabled: has('reports.products'), queryKey: ['rep-top', from, to], queryFn: async () => (await api.get<Top[]>('/reports/top-products', { ...range, limit: 8 })).data });
  const recv = useQuery({ enabled: has('reports.debts'), queryKey: ['rep-recv'], queryFn: async () => (await api.get<Recv>('/reports/receivables', { type: 'CUSTOMER' })).data });
  const presets: [string, () => void][] = [
    ['۷ روز اخیر', () => { setFrom(addDaysISO(todayISO(), -6)); setTo(todayISO()); setGroup('day'); }],
    ['این ماه', () => { setFrom(currentMonthStartISO()); setTo(todayISO()); setGroup('day'); }],
    ['۳۰ روز اخیر', () => { setFrom(addDaysISO(todayISO(), -29)); setTo(todayISO()); setGroup('day'); }],
    ['امسال', () => { setFrom(currentYearStartISO()); setTo(todayISO()); setGroup('month'); }],
  ];
  const maxRow = Math.max(...(sales.data?.rows.map((r) => r.total) ?? [1]), 1);
  const maxTop = Math.max(...(top.data?.map((t) => t.revenue) ?? [1]), 1);

  return (
    <>
      <PageHead title="گزارش‌ها" sub="فروش، سود و زیان و حساب‌های باز…" />
      <section className="sheet" style={{ marginBottom: 16 }}>
        <div className="filters">
          <Field label="از تاریخ"><JalaliDate value={from} onChange={(v) => v && setFrom(v)} /></Field>
          <Field label="تا تاریخ"><JalaliDate value={to} onChange={(v) => v && setTo(v)} /></Field>
          <Field label="گروه‌بندی"><select className="select" value={group} onChange={(e) => setGroup(e.target.value as 'day' | 'month')}><option value="day">روزانه</option><option value="month">ماهانه</option></select></Field>
          <div className="chips" style={{ paddingBottom: 6 }}>{presets.map(([l, fn]) => <button key={l} className="chip" onClick={fn}>{l}</button>)}</div>
        </div>
      </section>
      <div className="signs">
        <div className="sign sign--green"><div className="sign__in"><span className="sign__label">جمع فروش (ریال)</span><span className="sign__value num">{fmtCompact(sales.data?.totals.total ?? 0)}</span><span className="sign__sub">{toFa(sales.data?.totals.count ?? 0)} فاکتور</span></div></div>
        <div className="sign sign--blue"><div className="sign__in"><span className="sign__label">سود ناخالص (ریال)</span><span className="sign__value num">{fmtCompact(profit.data?.grossProfit ?? 0)}</span><span className="sign__sub">حاشیه سود {toFa(profit.data?.marginPercent ?? 0)}٪</span></div></div>
        <div className="sign sign--dark"><div className="sign__in"><span className="sign__label">بهای تمام‌شده (ریال)</span><span className="sign__value num">{fmtCompact(profit.data?.cogs ?? 0)}</span><span className="sign__sub">کالای فروخته‌شده</span></div></div>
        <div className="sign sign--yellow"><div className="sign__in"><span className="sign__label">مالیات ارزش افزوده (ریال)</span><span className="sign__value num">{fmtCompact(sales.data?.totals.vat ?? 0)}</span><span className="sign__sub">تخفیف داده‌شده: {fmtCompact(sales.data?.totals.discount ?? 0)}</span></div></div>
      </div>
      <section className="sheet" style={{ marginBottom: 16 }}>
        <div className="sheet__head"><h2>صورت سود و زیان</h2><span className="muted sm">فروش خالص پس از کسر برگشتی‌ها</span></div>
        <div className="sheet__body"><div className="totals" style={{ width: '100%', maxWidth: 520, marginInlineStart: 0 }}>
          <div><span>فروش خالص (بدون مالیات)</span><b className="num">{fmtMoney(profit.data?.revenue ?? 0)}</b></div>
          <div><span>بهای تمام‌شده کالای فروخته‌شده</span><b className="num">- {fmtMoney(profit.data?.cogs ?? 0)}</b></div>
          <div><span>سود ناخالص</span><b className="num">{fmtMoney(profit.data?.grossProfit ?? 0)}</b></div>
          <div><span>هزینه‌ها (اجاره، حقوق و …)</span><b className="num">- {fmtMoney(profit.data?.expenses ?? 0)}</b></div>
          <div className="grand"><span>سود خالص</span><span className={`num ${(profit.data?.netProfit ?? 0) < 0 ? 't-neg' : 't-pos'}`}>{fmtMoney(profit.data?.netProfit ?? 0)}</span></div>
        </div></div>
      </section>
      {has('reports.profit') && <ProfitDetails from={from} to={to} summary={profit.data} />}
      <div className="grid split split--14" style={{ alignItems: 'start' }}>
        <section className="sheet">
          <div className="sheet__head"><h2>فروش {group === 'day' ? 'روزانه' : 'ماهانه'}</h2></div>
          {sales.isLoading ? <Loading /> : !sales.data?.rows.length ? <Empty icon="chart" title="در این بازه فروشی نیست" /> :
            <div className="tbl-wrap" style={{ maxHeight: 460, overflow: 'auto' }}><table className="tbl"><thead><tr><th>{group === 'day' ? 'روز' : 'ماه'}</th><th className="n">فاکتور</th><th></th><th className="n">فروش (ریال)</th></tr></thead>
              <tbody>{sales.data.rows.map((r) => <tr key={r.label}><td>{toFa(r.label)}</td><td className="n">{toFa(r.count)}</td><td style={{ width: '32%' }}><div className="hbar"><i style={{ width: `${(r.total / maxRow) * 100}%` }} /></div></td><td className="n strong">{fmtMoney(r.total)}</td></tr>)}</tbody>
              <tfoot><tr><td>جمع</td><td className="n">{toFa(sales.data.totals.count)}</td><td /><td className="n">{fmtMoney(sales.data.totals.total)}</td></tr></tfoot></table></div>}
        </section>
        <div className="stack">
          <section className="sheet"><div className="sheet__head"><h2>پرفروش‌ترین کالاها</h2></div>
            {top.isLoading ? <Loading /> : !top.data?.length ? <Empty title="داده‌ای نیست" /> : <div className="sheet__body stack" style={{ gap: 10 }}>{top.data.map((t, i) => (
              <div key={t.productId}><div className="row"><b>{toFa(i + 1)}.</b><span className="grow strong">{t.name}</span><span className="muted sm">{fmtNum(t.quantity, 1)} عدد</span></div>
                <div className="row"><div className="hbar grow"><i style={{ width: `${(t.revenue / maxTop) * 100}%`, background: 'var(--sign-green)' }} /></div><b className="num sm">{fmtMoney(t.revenue)}</b></div></div>))}</div>}
          </section>
          <section className="sheet"><div className="sheet__head"><h2>مطالبات از مشتریان</h2><span className="grow" /><b className="num t-neg">{fmtMoney(recv.data?.total ?? 0)}</b></div>
            {!recv.data?.parties.length ? <Empty icon="check" title="مطالبه‌ای نداریم" /> : <div>{recv.data.parties.filter((p) => p.currentBalance > 0).slice(0, 8).map((p) => <div key={p.id} className="row" style={{ padding: '8px 16px', borderBottom: '2px dashed var(--line)' }}><span className="grow">{p.name}</span><b className="num t-neg">{fmtMoney(p.currentBalance)}</b></div>)}</div>}
          </section>
        </div>
      </div>
      {has('reports.products') && <MoversReport from={from} to={to} />}
    </>
  );
}
