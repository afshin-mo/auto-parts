import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { api } from '../lib/api';
import { Icon } from '../components/Icon';
import { PageHead, Stamp, Loading, Empty } from '../components/ui';
import { useAuth } from '../lib/auth';
import { CHECK_STATUS, INVOICE_STATUS, daysUntil, fmtCompact, fmtDate, fmtDateMid, fmtMoney, fmtNum, toFa, dateToISODay } from '../lib/format';
import { weekdayIndex, todayISO } from '../lib/jalali';

interface Dash {
  today: { total: number; count: number; returnsPrev?: number }; month: { total: number; count: number; returnsPrev?: number }; receivable: number; payable: number; lowStockCount: number;
  dueChecks: { id: string; checkNumber: string; checkType: string; amount: number; dueDate: string; party?: { name: string }; partyName?: string }[];
  recentInvoices: { id: string; invoiceNumber: string; date: string; totalAmount: number; status: string; partyName?: string; party?: { name: string } }[];
  salesLast30Days: { date: string; total: number }[];
}
interface DashProfit { grossProfit: number; netProfit: number; marginPercent: number; returns: { count: number; prev: { count: number; revenue: number; profit: number } } }

export default function Dashboard() {
  const { user, has } = useAuth();
  const nav = useNavigate();
  // نمایش امروز بدون محاسبه‌ی برگشتی‌هایِ فاکتورهای روزهای قبل (کاربر می‌تواند آن را خاموش/روشن کند)
  const [excludePrev, setExcludePrev] = useState(false);
  const today = todayISO();
  const showMoney = has('reports.sales', 'reports.profit');
  const { data, isLoading } = useQuery({ queryKey: ['dashboard'], queryFn: async () => (await api.get<Dash>('/reports/dashboard')).data });
  const profit = useQuery({
    enabled: has('reports.profit'), queryKey: ['dash-profit', today, excludePrev],
    queryFn: async () => (await api.get<DashProfit>('/reports/profit', { from: today, to: today, returnsMode: excludePrev ? 'EXCLUDE_PREV' : 'ACTUAL' })).data,
  });
  if (isLoading || !data) return <Loading />;

  const max = Math.max(...data.salesLast30Days.map((d) => d.total), 1);
  const total30 = data.salesLast30Days.reduce((s, d) => s + d.total, 0);
  const prevToday = data.today.returnsPrev ?? 0, prevMonth = data.month.returnsPrev ?? 0;
  // با تیک «بدون برگشتی روزهای قبل» فروش خالص بدون کسر آن برگشتی‌ها نمایش داده می‌شود
  const todayTotal = excludePrev ? data.today.total + prevToday : data.today.total;
  const monthTotal = excludePrev ? data.month.total + prevMonth : data.month.total;
  const pp = profit.data?.returns.prev;

  return (
    <>
      <PageHead title={`سلام ${user?.name?.split(' ')[0] ?? ''}`} sub="خلاصه‌ی وضعیت فروشگاه در یک نگاه">
        <Link to="/sales/new" className="btn btn--yellow"><Icon name="plus" size={18} />فاکتور فروش جدید</Link>
      </PageHead>

      {showMoney && (
        <div className="callout sm" style={{ marginBottom: 14 }}>
          <label className="check"><input type="checkbox" checked={excludePrev} onChange={(e) => setExcludePrev(e.target.checked)} /><b>نمایش امروز بدون محاسبه‌ی برگشتیِ فاکتورهای روزهای قبل</b></label>
          <div className="muted" style={{ marginTop: 4 }}>
            مبالغ فروش و سود اینجا «خالص» هستند (فروش منهای برگشتی) و هر برگشتی در روزِ ثبت خودش کم می‌شود. اگر برگشتیِ فروش روزهای قبل امروز ثبت شده باشد، فروش و سود امروز کم یا منفی دیده می‌شود. با روشن کردن این گزینه، امروز و این ماه بدون آن برگشتی‌ها حساب می‌شوند.
          </div>
        </div>
      )}
      {showMoney && (prevToday > 0 || prevMonth > 0) && (
        <div className="callout" style={{ marginBottom: 14 }}>
          <b>درباره‌ی برگشتی‌ها:</b>
          {prevToday > 0 && <> امروز {fmtMoney(prevToday)} برگشتی از فاکتورهای فروشِ روزهای قبل ثبت شده {excludePrev ? 'و در این نمایش از فروش امروز کم نشده است' : 'و از فروش امروز کم شده است؛ به همین دلیل فروش امروز کم یا منفی دیده می‌شود ولی فروش روزهای قبل تغییری نکرده'}.</>}
          {prevMonth > 0 && <> در این ماه جمع برگشتی فاکتورهای روزهای قبل: {fmtMoney(prevMonth)}.</>}
          {' '}برای حساب آن‌ها در تاریخ فاکتور اصلی، از «گزارش‌ها» گزینه‌ی «نحوه‌ی حساب فاکتورهای برگشتی» را تغییر دهید.
        </div>
      )}

      <div className="signs">
        <div className="sign sign--green"><div className="sign__in">
          <span className="sign__label"><Icon name="receipt" size={16} />فروش امروز (خالص)</span>
          <span className="sign__value num">{fmtNum(todayTotal)}<small>ریال</small></span>
          <span className="sign__sub">{toFa(data.today.count)} فاکتور · {excludePrev ? 'بدون برگشتی روزهای قبل' : 'پس از کسر برگشتی‌های امروز'}</span>
        </div></div>
        <div className="sign sign--blue"><div className="sign__in">
          <span className="sign__label"><Icon name="chart" size={16} />فروش این ماه (خالص)</span>
          <span className="sign__value num">{fmtCompact(monthTotal)}<small>ریال</small></span>
          <span className="sign__sub">{toFa(data.month.count)} فاکتور از اول ماه شمسی{excludePrev && prevMonth > 0 ? ' · بدون برگشتی روزهای قبل' : ''}</span>
        </div></div>
        {has('reports.profit') && (
          <div className="sign sign--yellow"><div className="sign__in">
            <span className="sign__label"><Icon name="chart" size={16} />سود ناخالص امروز</span>
            <span className={`sign__value num ${(profit.data?.grossProfit ?? 0) < 0 ? 't-neg' : ''}`}>{profit.data ? fmtNum(profit.data.grossProfit) : '—'}<small>ریال</small></span>
            <span className="sign__sub">
              {!profit.data ? 'در حال محاسبه…'
                : excludePrev ? `بدون ${toFa(pp?.count ?? 0)} برگشتی روزهای قبل${(pp?.count ?? 0) > 0 ? ` (اثر روی سود: ${fmtCompact(pp?.profit ?? 0)})` : ''}`
                  : (pp?.count ?? 0) > 0 ? `شامل کسر ${toFa(pp?.count ?? 0)} برگشتی روزهای قبل (${fmtCompact(pp?.profit ?? 0)})` : 'پس از کسر برگشتی‌ها'}
            </span>
          </div></div>
        )}
        {showMoney ? (
          <div className="sign sign--dark"><div className="sign__in">
            <span className="sign__label"><Icon name="wallet" size={16} />طلب از مشتریان</span>
            <span className="sign__value num">{fmtCompact(data.receivable)}<small>ریال</small></span>
            <span className="sign__sub">بدهی ما به تأمین‌کنندگان: {fmtCompact(data.payable)}</span>
          </div></div>
        ) : (
          <div className="sign sign--dark"><div className="sign__in"><span className="sign__label">میانگین فاکتور امروز</span>
            <span className="sign__value num">{fmtNum(data.today.count ? data.today.total / data.today.count : 0)}<small>ریال</small></span></div></div>
        )}
        <Link to="/inventory?tab=low" style={{ color: 'inherit', textDecoration: 'none' }} className="sign sign--yellow">
          <div className="sign__in">
            <span className="sign__label"><Icon name="alert" size={16} />کم‌موجودی</span>
            <span className="sign__value num">{toFa(data.lowStockCount)}<small>کالا</small></span>
            <span className="sign__sub">به حداقل موجودی رسیده یا کمتر است</span>
          </div>
        </Link>
      </div>

      <div className="grid split split--16" style={{ alignItems: 'start' }}>
        <section className="sheet">
          <div className="sheet__head"><h2>فروش ۳۰ روز اخیر</h2><span className="muted grow">جمع: {fmtMoney(total30)}</span></div>
          <div className="sheet__body">
            <div className="bars" dir="rtl">
              {data.salesLast30Days.map((d) => {
                const iso = dateToISODay(d.date);
                return (
                  <div key={d.date} className={`bar ${iso === today ? 'today' : weekdayIndex(iso) === 6 ? 'fri' : ''}`} style={{ height: `${Math.max(1.5, (d.total / max) * 100)}%` }}>
                    <span>{fmtDateMid(d.date)} — {fmtMoney(d.total)}</span>
                  </div>
                );
              })}
            </div>
            <div className="bars-axis"><span>۳۰ روز پیش</span><span className="row" style={{ gap: 14 }}><i style={{ width: 10, height: 10, background: 'var(--line-strong)', display: 'inline-block' }} /> جمعه <i style={{ width: 10, height: 10, background: 'var(--sign-blue)', display: 'inline-block' }} /> امروز</span><span>امروز</span></div>
          </div>
        </section>

        <section className="sheet">
          <div className="sheet__head"><h2>چک‌های نزدیک سررسید</h2></div>
          {data.dueChecks.length === 0 ? <Empty icon="cheque" title="چک سررسیدی نداریم" hint="۷ روز آینده خلوت است" /> : (
            <div>
              {data.dueChecks.map((c) => {
                const d = daysUntil(c.dueDate);
                return (
                  <div key={c.id} className="row" style={{ padding: '10px 16px', borderBottom: '2px dashed var(--line)' }}>
                    <div className="grow">
                      <div className="strong">{c.party?.name ?? c.partyName ?? '—'}</div>
                      <div className="muted sm">{c.checkType === 'RECEIVED' ? 'دریافتی' : 'پرداختی'} | {fmtDate(c.dueDate)}</div>
                    </div>
                    <div style={{ textAlign: 'end' }}>
                      <div className="strong num">{fmtMoney(c.amount)}</div>
                      <Stamp tone={d < 0 ? 'red' : d <= 2 ? 'amber' : 'blue'}>{d < 0 ? `${toFa(-d)} روز گذشته` : d === 0 ? 'امروز' : `${toFa(d)} روز دیگر`}</Stamp>
                    </div>
                  </div>
                );
              })}
              <div className="sheet__foot"><Link to="/checks">همه‌ی چک‌ها ←</Link></div>
            </div>
          )}
        </section>
      </div>

      <section className="sheet" style={{ marginTop: 16 }}>
        <div className="sheet__head"><h2>آخرین فاکتورها</h2><span className="grow" /><Link to="/sales" className="btn btn--sm">همه‌ی فاکتورها</Link></div>
        <div className="tbl-wrap"><table className="tbl">
          <thead><tr><th>شماره</th><th>تاریخ</th><th>مشتری</th><th>وضعیت</th><th className="n">مبلغ (ریال)</th></tr></thead>
          <tbody>{data.recentInvoices.map((i) => (
            <tr key={i.id} className="clickable" onClick={() => nav(`/sales/${i.id}`)}>
              <td><span className="sku">{i.invoiceNumber}</span></td><td>{fmtDate(i.date)}</td><td>{i.party?.name ?? i.partyName ?? 'مشتری متفرقه'}</td>
              <td><Stamp tone={INVOICE_STATUS[i.status]?.tone ?? 'gray'}>{INVOICE_STATUS[i.status]?.label ?? i.status}</Stamp></td>
              <td className="n strong">{fmtMoney(i.totalAmount)}</td>
            </tr>))}</tbody>
        </table></div>
      </section>
    </>
  );
}
