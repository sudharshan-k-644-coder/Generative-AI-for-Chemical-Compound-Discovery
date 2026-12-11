(function () {
  try {
    var mode = localStorage.getItem('helixforge_theme_mode');
    if (mode === 'dark') document.documentElement.classList.add('dark');
    else if (mode === 'reading') document.documentElement.classList.add('reading');
  } catch (e) {}
})();
