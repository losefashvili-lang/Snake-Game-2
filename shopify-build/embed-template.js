/* Feastables Chocolate Snake - Shopify page embed (Dopamine Shop) */
(function () {
  var mount = document.getElementById('snake-game-embed');
  if (!mount || mount.getAttribute('data-ready')) return;
  mount.setAttribute('data-ready', '1');
  var html = PAGE_HTML;
  var f = document.createElement('iframe');
  f.title = 'Feastables \u10E8\u10DD\u10D9\u10DD\u10DA\u10D0\u10D3\u10D8\u10E1 \u10D2\u10D5\u10D4\u10DA\u10D8';
  f.setAttribute('allow', 'autoplay; fullscreen');
  f.style.cssText = 'display:block;width:100%;height:900px;border:0;border-radius:16px;overflow:hidden;background:#c8e8f9;';
  function fit() {
    try {
      var d = f.contentDocument, s = d && d.querySelector('.arcade-shell');
      if (!s) return;
      var h = Math.ceil(s.getBoundingClientRect().height) + 28;
      if (h > 300) f.style.height = h + 'px';
    } catch (e) {}
  }
  f.addEventListener('load', function () {
    fit(); setTimeout(fit, 300); setTimeout(fit, 1200);
    try { if (window.ResizeObserver) new ResizeObserver(fit).observe(f.contentDocument.querySelector('.arcade-shell')); } catch (e) {}
  });
  window.addEventListener('resize', fit);
  f.srcdoc = html;
  mount.innerHTML = '';
  mount.appendChild(f);
})();
