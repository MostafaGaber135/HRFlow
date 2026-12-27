// The loading screen while the app or a page is on its way: brand mark, name and a moving bar. <SplashScreen /> covers
// the window; <SplashScreen area /> fills the page part of the signed-in shell. <NoAnswerScreen /> is what it turns into
// when the server does not answer. Both are in index.html too (splash-plugin.ts), so they are there before React;
// splash-screen.test.tsx keeps the markup equal.
import { useTranslation } from 'react-i18next';
import './splash.css';

const CHECK_PATHS = ['M20 6 9 17l-5-5'];
/** The sign on the other problem pages (Lucide's TriangleAlert). */
const WARNING_PATHS = [
  'm21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3',
  'M12 9v4',
  'M12 17h.01',
];

function Mark({ strokeWidth, paths }: { strokeWidth: number; paths: readonly string[] }) {
  return (
    <span className="splash-mark" aria-hidden="true">
      <svg
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth={strokeWidth}
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        {paths.map((path) => (
          <path key={path} d={path} />
        ))}
      </svg>
    </span>
  );
}

export function NoAnswerScreen() {
  const { t } = useTranslation('common');
  return (
    <main className="splash splash-screen splash-problem">
      <div role="alert">
        <Mark strokeWidth={1.8} paths={WARNING_PATHS} />
        <h1>{t('noAnswerTitle')}</h1>
        <p>{t('noAnswerBody')}</p>
        <button
          type="button"
          onClick={() => {
            window.location.reload();
          }}
        >
          {t('retry')}
        </button>
      </div>
    </main>
  );
}

export function SplashScreen({ area = false }: { area?: boolean }) {
  return (
    <div role="status" className={area ? 'splash splash-area' : 'splash splash-screen'}>
      <div className="splash-body">
        <Mark strokeWidth={2.4} paths={CHECK_PATHS} />
        <b className="splash-name">HRFlow</b>
        <span className="splash-track" aria-hidden="true">
          <i />
        </span>
        <span className="splash-words">
          <span lang="ar">جارٍ التحميل</span>
          <span lang="en">Loading</span>
        </span>
      </div>
    </div>
  );
}
