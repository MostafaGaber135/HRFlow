// The loading screen while the app or a page is on its way: brand mark, name and a moving bar. The same markup is in
// index.html (splash-plugin.ts), so it is there before React; splash-screen.test.tsx keeps the two equal.
// <SplashScreen /> covers the window; <SplashScreen area /> fills the page part of the signed-in shell.
import './splash.css';

export function SplashScreen({ area = false }: { area?: boolean }) {
  return (
    <div role="status" className={area ? 'splash splash-area' : 'splash splash-screen'}>
      <div className="splash-body">
        <span className="splash-mark" aria-hidden="true">
          <svg
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.4"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <path d="M20 6 9 17l-5-5" />
          </svg>
        </span>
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
