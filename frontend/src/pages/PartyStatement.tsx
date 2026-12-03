import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { api } from '../lib/api';
import { useAuth } from '../lib/auth';
import { Icon } from '../components/Icon';
import { JalaliDate } from '../components/JalaliDate';
import { PageHead, Loading, Empty, Stamp, Field } from '../components/ui';
import { INVOICE_STATUS, fmtDate, fmtMoney, toFa } from '../lib/format';
import { currentMonthStartISO, currentYearStartISO, todayISO, addDaysISO } from '../lib/jalali';
import { saveXlsx } from '../lib/xlsx';

interface Entry { kind: 'INVOICE' | 'PAYMENT' | 'OPENING'; id: string; date: string; ref: string; description: string; debit: number; credit: number; balance: number; items?: { name: string; quantity: number }[] }
interface Stmt { party: { id: string; name: string; code: string; partyType: string }; currentBalance: number; range: { from: string | null; to: string | null }; entries: Entry[] }

export default function PartyStatement() {
  const { id } = useParams();
  const { user } = useAuth();
  const nav = useNavigate();
  const [from, setFrom] = useState(''); const [to, setTo] = useState(''); const [showItems, setShowItems] = useState(true);
  const { data, isLoading } = useQuery({
    queryKey: ['statement', id, from, to],
    queryFn: async () => (await api.get<Stmt>(`/parties/${id}/statement`, { from: from || undefined, to: to || undefined })).data,
  });
  const cust = data?.party.partyType === 'CUSTOMER';
  // فاکتورهای فروش (یا خرید) همین طرف‌حساب؛ با کلیک، خود فاکتور باز می‌شود
  const kind = cust ? 'sales' : 'purchases';
  const invs = useQuery({ queryKey: ['invoice-list', kind, id], enabled: !!data, queryFn: async () => (await api.get<{ id: string; invoiceNumber: string; date: string; status: string; totalAmount: number; remainingAmount: number }[]>(`/${kind}`, { partyId: id, limit: 100 })).data });
  if (isLoading || !data) return <Loading />;

  const rows = data.entries.filter((e) => e.kind !== 'OPENING');
  const opening = data.entries.find((e) => e.kind === 'OPENING' && (e.id === 'range-opening' || e === data.entries[0]));
  const sumD = rows.reduce((s, e) => s + e.debit, 0), sumC = rows.reduce((s, e) => s + e.credit, 0);
  const endBalance = data.entries.length ? data.entries[data.entries.length - 1].balance : data.currentBalance;
  // بدهکار/بستانکار از دید خودِ طرف‌حساب: مشتریِ دارای مانده‌ی مثبت بدهکار است؛ تأمین‌کننده‌ای که ما به او بدهکاریم بستانکار
  const side = (b: number) => (b === 0 ? '' : (b > 0) === cust ? 'بدهکار' : 'بستانکار');
  const period = from || to ? `از ${from ? fmtDate(from) : 'ابتدا'} تا ${to ? fmtDate(to) : 'امروز'}` : 'همه‌ی گردش';
  const itemsText = (e: Entry) => (e.items ?? []).map((i) => `${i.name} ×${i.quantity}`).join('، ');
  const dLabel = cust ? 'بدهکار' : 'بستانکار', cLabel = cust ? 'بستانکار' : 'بدهکار';
  let seq = 0;   // شماره‌ی ردیف در چاپ (ردیف «مانده‌ی اول دوره» شماره ندارد)

  const presets: [string, () => void][] = [
    ['همه', () => { setFrom(''); setTo(''); }],
    ['۳۰ روز اخیر', () => { setFrom(addDaysISO(todayISO(), -29)); setTo(todayISO()); }],
    ['این ماه', () => { setFrom(currentMonthStartISO()); setTo(todayISO()); }],
    ['امسال', () => { setFrom(currentYearStartISO()); setTo(todayISO()); }],
  ];
  const exportXlsx = () => saveXlsx(`صورت‌حساب ${data.party.name}.xlsx`, [
    [`صورت‌حساب ${cust ? 'مشتری' : 'تأمین‌کننده'}: ${data.party.name} (${data.party.code})`],
    [period],
    [],
    ['تاریخ', 'شرح', 'اقلام', 'مرجع', cust ? 'بدهکار (فاکتور)' : 'بستانکار (فاکتور)', cust ? 'بستانکار (دریافت)' : 'بدهکار (پرداخت)', 'مانده', 'وضعیت مانده'],
    ...data.entries.map((e) => [fmtDate(e.date), e.description, itemsText(e), e.ref, e.debit, e.credit, Math.abs(e.balance), side(e.balance)]),
    [],
    ['جمع', '', '', '', sumD, sumC, Math.abs(endBalance), side(endBalance)],
  ]);

  return (
    <>
      <PageHead title={data.party.name} sub={`صورت‌حساب ${cust ? 'مشتری' : 'تأمین‌کننده'} | کد ${data.party.code}`}>
        <Link to="/statements" className="btn">بازگشت</Link>
        <button className="btn" onClick={exportXlsx}><Icon name="receipt" size={17} />خروجی اکسل</button>
        <button className="btn" onClick={() => window.print()}><Icon name="print" size={17} />چاپ</button>
        {cust && <Link to="/payments?party=" className="btn btn--blue" onClick={() => sessionStorage.setItem('payParty', id!)}><Icon name="wallet" size={17} />ثبت دریافت</Link>}
      </PageHead>

      {/* ───── نسخه‌ی چاپی: سربرگ یک‌خطی، خلاصه‌ی یک‌ردیفه و جدول فشرده (فقط هنگام چاپ دیده می‌شود) ───── */}
      <div className="stmt-head">
        <div>
          <h2>{user?.tenantName}</h2>
          <div className="sm">صورت‌حساب {cust ? 'مشتری' : 'تأمین‌کننده'}: <b>{data.party.name}</b> (کد {data.party.code})</div>
        </div>
        <div className="sm" style={{ textAlign: 'end' }}>
          <div>{period}</div>
          <div>تاریخ چاپ: {fmtDate(todayISO())}</div>
        </div>
      </div>
      <table className="stmt-sum">
        <tbody><tr>
          <td>مانده‌ی ابتدای دوره<b>{opening ? `${fmtMoney(Math.abs(opening.balance))} ${side(opening.balance)}` : '—'}</b></td>
          <td>جمع {cust ? 'فروش' : 'خرید'}<b>{fmtMoney(sumD)}</b></td>
          <td>جمع {cust ? 'دریافتی' : 'پرداختی'}<b>{fmtMoney(sumC)}</b></td>
          <td>مانده‌ی نهایی (ریال)<b>{fmtMoney(Math.abs(endBalance))} {side(endBalance)}</b></td>
        </tr></tbody>
      </table>
      <table className="stmt-print">
        <thead><tr>
          <th className="c">ردیف</th><th>تاریخ</th><th>شرح{showItems ? ' و اقلام' : ''}</th><th>مرجع</th>
          <th className="n">{dLabel}</th><th className="n">{cLabel}</th><th className="n">مانده</th>
        </tr></thead>
        <tbody>{data.entries.map((e) => (
          <tr key={'p' + e.kind + e.id} className={e.kind === 'OPENING' ? 'op' : ''}>
            <td className="c">{e.kind === 'OPENING' ? '' : toFa(String(++seq))}</td>
            <td className="n">{fmtDate(e.date)}</td>
            <td>
              {e.description}
              {showItems && !!e.items?.length && <span className="it">{itemsText(e)}</span>}
            </td>
            <td className="n">{e.ref || ''}</td>
            <td className="n">{e.debit ? fmtMoney(e.debit) : ''}</td>
            <td className="n">{e.credit ? fmtMoney(e.credit) : ''}</td>
            <td className="n">{fmtMoney(Math.abs(e.balance))} <small>{side(e.balance)}</small></td>
          </tr>))}
        </tbody>
        <tfoot><tr>
          <td colSpan={4}>جمع گردش</td>
          <td className="n">{fmtMoney(sumD)}</td><td className="n">{fmtMoney(sumC)}</td>
          <td className="n">{fmtMoney(Math.abs(endBalance))} <small>{side(endBalance)}</small></td>
        </tr></tfoot>
      </table>

      {/* ───── نسخه‌ی صفحه (در چاپ پنهان است) ───── */}
      <section className="sheet no-print" style={{ marginBottom: 16 }}>
        <div className="filters">
          <div className="pair">
            <Field label="از تاریخ"><JalaliDate value={from} onChange={(v) => setFrom(v ?? '')} /></Field>
            <Field label="تا تاریخ"><JalaliDate value={to} onChange={(v) => setTo(v ?? '')} /></Field>
          </div>
          <div className="chips" style={{ paddingBottom: 6 }}>{presets.map(([l, fn]) => <button key={l} className="chip" onClick={fn}>{l}</button>)}</div>
          <label className="check" style={{ alignSelf: 'end', paddingBottom: 8 }}><input type="checkbox" checked={showItems} onChange={(e) => setShowItems(e.target.checked)} /> نمایش اقلام</label>
        </div>
      </section>

      <div className="signs signs--2 no-print">
        {opening && <div className="sign sign--yellow"><div className="sign__in"><span className="sign__label">مانده‌ی ابتدای دوره</span><span className="sign__value num">{fmtMoney(Math.abs(opening.balance))}</span><span className="sm">{side(opening.balance)}</span></div></div>}
        <div className="sign sign--dark"><div className="sign__in"><span className="sign__label">جمع {cust ? 'فروش' : 'خرید'}</span><span className="sign__value num">{fmtMoney(sumD)}</span></div></div>
        <div className="sign sign--blue"><div className="sign__in"><span className="sign__label">جمع {cust ? 'دریافتی' : 'پرداختی'}</span><span className="sign__value num">{fmtMoney(sumC)}</span></div></div>
        <div className={`sign ${endBalance > 0 ? 'sign--red' : 'sign--green'}`}><div className="sign__in"><span className="sign__label">مانده‌ی حساب</span><span className="sign__value num">{fmtMoney(Math.abs(endBalance))}</span><span className="sm">{side(endBalance)}</span></div></div>
      </div>

      <section className="sheet no-print">
        {data.entries.length === 0 ? <Empty icon="receipt" title="در این بازه گردشی ندارد" /> : (
          <div className="tbl-wrap"><table className="tbl tbl--cards">
            <thead><tr><th>تاریخ</th><th>شرح{showItems ? ' و اقلام' : ''}</th><th>مرجع</th><th className="n">{cust ? 'بدهکار (فاکتور)' : 'بستانکار (فاکتور)'}</th><th className="n">{cust ? 'بستانکار (دریافت)' : 'بدهکار (پرداخت)'}</th><th className="n">مانده</th></tr></thead>
            <tbody>{data.entries.map((e) => (
              <tr key={e.kind + e.id}>
                <td data-label="تاریخ">{fmtDate(e.date)}</td>
                <td data-label="شرح">
                  {e.kind === 'INVOICE' ? <Stamp tone="blue">{e.description}</Stamp> : e.kind === 'OPENING' ? <Stamp tone="gray">{e.description}</Stamp> : <Stamp tone="green">{e.description.split(' ')[0]}</Stamp>}{' '}
                  <span className="muted sm">{e.kind === 'PAYMENT' ? e.description.split(' ').slice(1).join(' ') : ''}</span>
                  {showItems && !!e.items?.length && <div className="sm muted" style={{ marginTop: 4 }}>{e.items.map((i) => `${i.name} ×${toFa(String(i.quantity))}`).join('، ')}</div>}
                </td>
                <td data-label="مرجع"><span className="sku">{e.ref || '—'}</span></td>
                <td className="n" data-label={dLabel}>{e.debit ? fmtMoney(e.debit) : ''}</td>
                <td className="n t-pos" data-label={cLabel}>{e.credit ? fmtMoney(e.credit) : ''}</td>
                <td className="n strong" data-label="مانده"><span className={e.balance > 0 ? 't-neg' : ''}>{fmtMoney(Math.abs(e.balance))}</span> <small className="muted">{side(e.balance)}</small></td>
              </tr>))}</tbody>
          </table></div>)}
      </section>

      <section className="sheet no-print" style={{ marginTop: 16 }}>
        <div className="sheet__head"><h2>{cust ? 'فاکتورهای فروش' : 'فاکتورهای خرید'}</h2></div>
        {!invs.data?.length ? <Empty icon="receipt" title="فاکتوری ثبت نشده" /> : (
          <div className="tbl-wrap"><table className="tbl tbl--cards">
            <thead><tr><th>شماره</th><th>تاریخ</th><th>وضعیت</th><th className="n">مبلغ</th><th className="n">مانده</th></tr></thead>
            <tbody>{invs.data.map((i) => (
              <tr key={i.id} className="clickable" onClick={() => nav(`/${kind}/${i.id}`)}>
                <td data-label="شماره"><span className="sku">{i.invoiceNumber}</span></td><td data-label="تاریخ">{fmtDate(i.date)}</td>
                <td data-label="وضعیت"><Stamp tone={INVOICE_STATUS[i.status]?.tone ?? 'gray'}>{INVOICE_STATUS[i.status]?.label ?? i.status}</Stamp></td>
                <td className="n strong" data-label="مبلغ">{fmtMoney(i.totalAmount)}</td><td className="n" data-label="مانده"><span className={i.remainingAmount > 0 ? 't-neg' : ''}>{fmtMoney(i.remainingAmount)}</span></td>
              </tr>))}</tbody>
          </table></div>)}
      </section>
    </>
  );
}
