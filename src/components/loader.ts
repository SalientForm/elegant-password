// The loading animation, one element for the whole start: index.html holds
// it (#loader) outside React's root, showing before any script has run, and
// a page that is loading keeps it showing. React never draws it again, so it
// neither restarts nor moves when the shell appears around it. Its look, and
// the wait before it appears, are in styles.css (.loader).

let holding = 0;

/** Show the animation while something is loading, and hide it when nothing is. */
export function syncLoader(): void {
  const loader = document.getElementById('loader');
  if (loader) loader.hidden = holding === 0;
}

/** Keep the animation showing until the function it returns is called. */
export function holdLoader(): () => void {
  holding++;
  syncLoader();
  return () => {
    holding--;
    syncLoader();
  };
}
