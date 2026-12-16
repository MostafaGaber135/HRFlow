// Runs before the first paint, so it is a small plain file of its own: puts the language, direction and theme on
// <html>. Same rules as resolveLocale() in packages/shared and readInitialTheme(); src/app/boot.test.ts compares them.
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
})();
