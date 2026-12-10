// Cargador que se pega en la web del cliente:
//
//   <div id="taktak-anuncio"></div>
//   <script src="https://taktak.vip/embed/widget.js"
//           data-key="tkt_live_..."
//           data-target="#taktak-anuncio"></script>
//
// Crea el iframe del widget y ajusta su alto con los mensajes que manda la
// página de dentro. No toca nada más de la web anfitriona.
(function () {
  'use strict';

  var script = document.currentScript;
  if (!script) return;

  var key = script.getAttribute('data-key') || '';
  var targetSelector = script.getAttribute('data-target') || '';
  var base = script.src.replace(/\/embed\/widget\.js.*$/, '');

  var host = targetSelector ? document.querySelector(targetSelector) : null;
  if (!host) {
    host = document.createElement('div');
    script.parentNode.insertBefore(host, script);
  }

  var frame = document.createElement('iframe');
  frame.src = base + '/embed/frame?key=' + encodeURIComponent(key) + '&api=' + encodeURIComponent(base);
  frame.title = 'Crear anuncio con TAK TAK';
  frame.loading = 'lazy';
  frame.setAttribute('allow', 'clipboard-write');
  frame.style.width = '100%';
  frame.style.maxWidth = '480px';
  frame.style.height = '640px';
  frame.style.border = '0';
  frame.style.borderRadius = '16px';
  frame.style.display = 'block';
  frame.style.margin = '0 auto';

  var frameId = 'taktak-ad-' + Math.random().toString(36).slice(2, 10);
  frame.id = frameId;
  host.appendChild(frame);

  window.addEventListener('message', function (event) {
    var data = event.data;
    if (!data || data.type !== 'taktak-ad-height') return;
    if (event.source !== frame.contentWindow) return;
    var height = Number(data.height);
    if (!Number.isFinite(height)) return;
    frame.style.height = Math.min(Math.max(height, 480), 1400) + 'px';
  });
})();
