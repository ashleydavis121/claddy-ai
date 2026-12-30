// Runs before the page is drawn so the right theme shows straight away.
try { var t = localStorage.getItem('claddy-theme'); if (t === 'light' || t === 'dark') document.documentElement.dataset.theme = t; } catch (e) { /* default theme */ }
