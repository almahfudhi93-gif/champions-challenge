import { useEffect, useState } from 'react';
import { usePwa } from '../lib/pwa';

/** Install button / iOS instructions, shown on the home screen. */
export function InstallCard() {
  const pwa = usePwa();
  const [iosOpen, setIosOpen] = useState(false);
  if (pwa.standalone) return null;
  if (pwa.canInstall)
    return (
      <div className="install-card">
        <img src="./icons/icon-96.png" alt="" width={48} height={48} />
        <div className="grow">
          <b>ثبّت «تحدي الأبطال» على جهازك</b>
          <small>يفتح بملء الشاشة ويعمل دون إنترنت</small>
        </div>
        <button className="btn gold" onClick={pwa.install}>📲 تثبيت التطبيق</button>
      </div>
    );
  if (pwa.iosHint)
    return (
      <div className="install-card">
        <img src="./icons/icon-96.png" alt="" width={48} height={48} />
        <div className="grow">
          <b>أضفه إلى الشاشة الرئيسية</b>
          {iosOpen ? (
            <ol className="ios-steps">
              <li>اضغط زر المشاركة <span className="ios-share" aria-hidden>⬆︎</span> في Safari</li>
              <li>اختر «إضافة إلى الشاشة الرئيسية»</li>
              <li>اضغط «إضافة»</li>
            </ol>
          ) : (
            <small>ليعمل كتطبيق مستقل بملء الشاشة ودون إنترنت</small>
          )}
        </div>
        {!iosOpen && <button className="btn gold" onClick={() => setIosOpen(true)}>كيف؟</button>}
      </div>
    );
  return null;
}

/** Global notices: new version available, offline-ready, connection lost. */
export function PwaToasts() {
  const pwa = usePwa();
  const [online, setOnline] = useState(typeof navigator === 'undefined' ? true : navigator.onLine);
  useEffect(() => {
    const on = () => setOnline(true);
    const off = () => setOnline(false);
    window.addEventListener('online', on);
    window.addEventListener('offline', off);
    return () => {
      window.removeEventListener('online', on);
      window.removeEventListener('offline', off);
    };
  }, []);
  useEffect(() => {
    if (!pwa.offlineReady) return;
    const h = setTimeout(pwa.dismissOffline, 5000);
    return () => clearTimeout(h);
  }, [pwa.offlineReady]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div className="toasts" role="status" aria-live="polite">
      {pwa.updateReady && (
        <div className="toast">
          <span>✨ يتوفر إصدار جديد</span>
          <button className="btn sm gold" onClick={pwa.applyUpdate}>تحديث الآن</button>
        </div>
      )}
      {pwa.offlineReady && (
        <div className="toast">
          <span>✅ التطبيق جاهز للعمل دون إنترنت</span>
          <button className="btn sm ghost" onClick={pwa.dismissOffline}>✕</button>
        </div>
      )}
      {!online && <div className="toast muted-toast">📴 دون اتصال — كل شيء يعمل محلياً</div>}
    </div>
  );
}
