import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { api } from '../lib/api';
import { PageHead, Field, Empty, DataTable, useDebounced } from '../components/ui';
import { fmtMoney } from '../lib/format';

interface PartyRow { id: string; name: string; code: string; mobile?: string; phone?: string; currentBalance: number }

/** منوی «صورت‌حساب‌ها»: جدا از گزارش‌های سود و زیان. طرف‌حساب را پیدا کن و صورت‌حسابش را ببین یا چاپ کن. */
export default function StatementReport() {
  const nav = useNavigate();
  const [type, setType] = useState<'CUSTOMER' | 'SUPPLIER'>('CUSTOMER');
  const [q, setQ] = useState(''); const dq = useDebounced(q);
  const [onlyBalance, setOnlyBalance] = useState(false);
  const { data, isLoading } = useQuery({
    queryKey: ['stmt-parties', type, dq, onlyBalance],
    queryFn: async () => (await api.get<PartyRow[]>('/parties', { partyType: type, search: dq || undefined, withBalance: onlyBalance || undefined, limit: 50 })).data,
  });
  const cust = type === 'CUSTOMER';
  // مانده‌ی مثبت: مشتری بدهکار است / ما به تأمین‌کننده بدهکاریم
  const side = (b: number) => (b === 0 ? '' : (b > 0) === cust ? 'بدهکار' : 'بستانکار');

  return (
    <>
      <PageHead title="صورت‌حساب‌ها" sub="صورت‌حساب مشتریان و تأمین‌کنندگان؛ مشاهده، چاپ فشرده و خروجی اکسل" />
      <section className="sheet">
        <div className="filters">
          <div className="chips" style={{ paddingBottom: 6 }}>
            {([['CUSTOMER', 'مشتریان'], ['SUPPLIER', 'تأمین‌کنندگان']] as const).map(([v, l]) => <button key={v} className={`chip ${type === v ? 'on' : ''}`} onClick={() => setType(v)}>{l}</button>)}
          </div>
          <Field label="جستجوی نام، کد یا شماره‌ی تماس"><input className="input" value={q} onChange={(e) => setQ(e.target.value)} /></Field>
          <label className="check" style={{ alignSelf: 'end', paddingBottom: 8 }}><input type="checkbox" checked={onlyBalance} onChange={(e) => setOnlyBalance(e.target.checked)} /> فقط دارای مانده</label>
        </div>
        <DataTable rows={data} loading={isLoading} rowKey={(r) => r.id} onRow={(r) => nav(`/parties/${r.id}`)}
          empty={<Empty icon="receipt" title="طرف‌حسابی پیدا نشد" hint="عبارت جستجو را تغییر دهید" />}
          cols={[
            { key: 'code', title: 'کد', render: (r) => <span className="sku">{r.code}</span> },
            { key: 'name', title: 'نام', render: (r) => <span className="strong">{r.name}</span> },
            { key: 'tel', title: 'تماس', render: (r) => <span className="muted sm">{r.mobile || r.phone || '—'}</span> },
            { key: 'bal', title: 'مانده (ریال)', num: true, render: (r) => <><b className={r.currentBalance > 0 ? 't-neg' : ''}>{fmtMoney(Math.abs(r.currentBalance))}</b> <small className="muted">{side(r.currentBalance)}</small></> },
            { key: 'go', title: '', render: () => <span className="btn btn--sm">صورت‌حساب</span> },
          ]} />
      </section>
    </>
  );
}
