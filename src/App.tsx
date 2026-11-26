import { lazy, Suspense, useCallback, useEffect, useState } from 'react';
import { HomeScreen, IntroScreen } from './screens/Home';
import { HostScreen } from './screens/Host';
import { PwaToasts } from './components/PwaUi';

// Less-used screens load on demand (and are precached by the service worker for offline use).
const AdminScreen = lazy(() => import('./screens/Admin').then((m) => ({ default: m.AdminScreen })));
const DisplayScreen = lazy(() => import('./screens/Display').then((m) => ({ default: m.DisplayScreen })));
const SetupScreen = lazy(() => import('./screens/Setup').then((m) => ({ default: m.SetupScreen })));
const TournamentNew = lazy(() => import('./screens/Tournament').then((m) => ({ default: m.TournamentNew })));
const TournamentView = lazy(() => import('./screens/Tournament').then((m) => ({ default: m.TournamentView })));

export function navigate(hash: string) {
  if (location.hash === hash) window.dispatchEvent(new HashChangeEvent('hashchange'));
  else location.hash = hash;
  window.scrollTo(0, 0);
}

function useHash() {
  const [h, setH] = useState(location.hash || '#/');
  useEffect(() => {
    const on = () => setH(location.hash || '#/');
    window.addEventListener('hashchange', on);
    return () => window.removeEventListener('hashchange', on);
  }, []);
  return h;
}

let introShown = false;

const Loading = () => (
  <div className="page center">
    <div className="spinner" aria-label="جارٍ التحميل" />
  </div>
);

export default function App() {
  const hash = useHash();
  const [intro, setIntro] = useState(() => !introShown && (hash === '#/' || hash === ''));
  const done = useCallback(() => {
    introShown = true;
    setIntro(false);
  }, []);

  const [, path, id] = hash.replace(/^#\/?/, '#/').split('/');
  let screen: React.ReactNode;
  if (path === 'display') screen = <DisplayScreen />;
  else if (intro) screen = <IntroScreen onDone={done} />;
  else
    switch (path) {
      case 'new':
        screen = <SetupScreen />;
        break;
      case 'game':
        screen = <HostScreen key={id} id={id} />;
        break;
      case 'admin':
        screen = <AdminScreen />;
        break;
      case 'tournament':
        screen = id === 'new' ? <TournamentNew /> : <TournamentView key={id} id={id} />;
        break;
      default:
        screen = <HomeScreen />;
    }
  return (
    <>
      <Suspense fallback={<Loading />}>{screen}</Suspense>
      {path !== 'display' && <PwaToasts />}
    </>
  );
}
