// Runs before first paint so a saved theme never flashes the other one.
try {
  const forced = new URLSearchParams(location.search).get('theme'); // ?theme=dark previews a theme without saving it
  const saved = forced || localStorage.getItem('seva-theme');
  if (saved === 'light' || saved === 'dark') document.documentElement.dataset.theme = saved;
} catch { /* storage blocked: follow the system theme */ }
