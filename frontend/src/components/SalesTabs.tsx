import { NavLink } from 'react-router-dom';
import { useAuth } from '../lib/auth';

export function SalesTabs() {
  const { feature } = useAuth();
  const items: [string, string][] = [['/sales', 'فاکتورهای فروش'], ...(feature('proformas') ? [['/proformas', 'پیش‌فاکتورها'] as [string, string]] : []), ['/returns', 'برگشتی‌ها']];
  return (
    <div className="tabs no-print" style={{ marginBottom: 0 }}>
      {items.map(([to, label]) => <NavLink key={to} to={to} className={({ isActive }) => `tab ${isActive ? 'on' : ''}`} style={{ textDecoration: 'none' }}>{label}</NavLink>)}
    </div>
  );
}
