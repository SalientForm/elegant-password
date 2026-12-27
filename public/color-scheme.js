// Dark mode is the `dark` class on <html> (O3); styles.css has no prefers-color-scheme query. The app has no switch:
// it follows the visitor's OS setting, as it always has. This sets the class from that setting and keeps it in step
// when it changes. A classic script loaded from index.html's <head>, so it runs before first paint; a file of its own,
// because the Content-Security-Policy (build/csp.ts) allows no inline script. Vite copies it from public/ as it is.
{
  const query = window.matchMedia('(prefers-color-scheme: dark)');
  const apply = () => document.documentElement.classList.toggle('dark', query.matches);
  apply();
  query.addEventListener('change', apply);
}
