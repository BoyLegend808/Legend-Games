(() => {
  let theme = 'dark';
  try {
    const saved = localStorage.getItem('naijaplay_theme_v4');
    if (saved === 'dark' || saved === 'light') theme = saved;
  } catch (error) {
    console.error('[Theme] Unable to read the saved appearance preference.', error);
  }
  document.documentElement.setAttribute('data-theme', theme);
})();
