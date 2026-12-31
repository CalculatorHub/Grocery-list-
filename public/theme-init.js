try {
  if (localStorage.getItem('manaGrocery_dark') === 'true') {
    document.documentElement.classList.add('dark');
  }
} catch (_e) {
  // ignore storage access errors
}
