import { useAuth } from '../lib/auth';

const PHONE = '09188774305';

export default function Expired() {
  const { logout } = useAuth();
  return (
    <div className="auth">
      <section className="auth__form">
        <div className="auth__card stack">
          <h2>برای خرید اشتراک اقدام کنید</h2>
          <p>دسترسی فروشگاه شما بسته شده است (پایان دوره‌ی تستر یا اشتراک). اطلاعات شما حفظ شده و بعد از خرید دوباره در دسترس است.</p>
          <a className="btn btn--primary btn--block" href={`https://wa.me/98${PHONE.slice(1)}`}>خرید از طریق واتساپ</a>
          <a className="btn btn--block" href={`tel:${PHONE}`}>تماس: {PHONE}</a>
          <button className="btn btn--block" onClick={() => logout()}>خروج</button>
        </div>
      </section>
    </div>
  );
}
