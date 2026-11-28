// Runs before first paint so the page never flashes the wrong theme.
(function applyEarlyTheme() {
  try {
    var saved = JSON.parse(localStorage.getItem('airnest:v1') || '{}').theme;
    var dark = saved ? saved === 'dark' : window.matchMedia('(prefers-color-scheme: dark)').matches;
    document.documentElement.dataset.theme = dark ? 'dark' : 'light';
  } catch (e) {
    document.documentElement.dataset.theme = 'light';
  }
})();
