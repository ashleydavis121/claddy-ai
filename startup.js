// If the app cannot open, this says so instead of leaving the loading message on screen.
(function () {
  var why = '';
  function stuck() { return document.querySelector('#app > .booting'); }
  function tell() {
    var b = stuck(); if (!b) return;
    var box = document.createElement('div'), h = document.createElement('h1'), p = document.createElement('p'), r = document.createElement('button');
    box.className = 'empty'; h.textContent = 'Claddy AI could not open'; p.textContent = 'Please reload the page. If it happens again, use an up-to-date Chrome, Edge or Safari.' + (why ? ' Details: ' + why : '');
    r.className = 'btn go'; r.textContent = 'Reload'; r.onclick = function () { location.reload(); }; box.append(h, p, r); b.replaceWith(box);
  }
  addEventListener('error', function (e) { if (!stuck()) return; why = why || String(e.message || ('A file did not load: ' + ((e.target && (e.target.src || e.target.href)) || '').split('?')[0])).slice(0, 200); setTimeout(tell, 1500); }, true);
  addEventListener('unhandledrejection', function (e) { if (stuck()) { why = why || String((e.reason && e.reason.message) || e.reason).slice(0, 200); setTimeout(tell, 1500); } });
  setTimeout(tell, 20000);
})();
