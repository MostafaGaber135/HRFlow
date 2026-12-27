// Runs before the first paint, so it is a small plain file of its own: puts the language, direction and theme on
// <html>. Same rules as resolveLocale() in packages/shared and readInitialTheme(); src/app/boot.test.ts compares them.
// It also makes sure that nobody waits on the splash for ever, whatever became of the app.
(function () {
  const root = document.documentElement;
  const read = function (key) {
    try {
      return localStorage.getItem(key);
    } catch {
      return null;
    }
  };
  const chosen = read('hrflow.locale');
  const languages = navigator.languages || [];
  const locale =
    chosen === 'ar' || chosen === 'en' ? chosen : /^ar\b/i.test(languages[0] || '') ? 'ar' : 'en';
  root.lang = locale;
  root.dir = locale === 'ar' ? 'rtl' : 'ltr';
  let theme = read('hrflow.theme');
  if (theme !== 'light' && theme !== 'dark')
    theme = matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  root.dataset.theme = theme;
  // The page background tokens of the two themes.
  const bar = document.querySelector('meta[name=theme-color]');
  if (bar) bar.content = theme === 'dark' ? '#0b1020' : '#f6f7fb';

  // A server that does not answer is reported by the app itself, after a minute (src/lib/wake-up.ts). A little later
  // comes this, for when the app's own files never arrived or one answer never ends. A page that is ready after all
  // still takes its place.
  setTimeout(function () {
    const splash = document.getElementById('boot-splash');
    const message = document.getElementById('no-answer-' + root.lang);
    if (!splash || !message) return;
    splash.replaceChildren(message.content);
    splash.querySelector('button').addEventListener('click', function () {
      location.reload();
    });
  }, 65000);
})();
