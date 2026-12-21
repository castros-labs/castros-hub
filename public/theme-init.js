// Applies the saved theme before the first paint (external file: the CSP allows no inline scripts).
(function () {
  try {
    var choice = localStorage.getItem('castros.theme') || 'system';
    var dark = choice === 'dark' || (choice === 'system' && matchMedia('(prefers-color-scheme: dark)').matches);
    document.documentElement.classList.toggle('dark', dark);
  } catch {
    /* storage blocked: keep the light theme */
  }
})();
