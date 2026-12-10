// Lógica del widget. Sin dependencias: se sirve tal cual y se ejecuta dentro
// del iframe, así que no comparte nada con la app principal.
(function () {
  'use strict';

  var params = new URLSearchParams(window.location.search);
  var apiKey = params.get('key') || '';
  var apiBase = params.get('api') || '';

  var form = document.getElementById('tt-form');
  var button = document.getElementById('tt-submit');
  var status = document.getElementById('tt-status');
  var video = document.getElementById('tt-video');
  var actions = document.getElementById('tt-actions');
  var download = document.getElementById('tt-download');
  var openTaktak = document.getElementById('tt-open');

  function notifyHeight() {
    if (window.parent === window) return;
    window.parent.postMessage(
      { type: 'taktak-ad-height', height: document.documentElement.scrollHeight },
      '*'
    );
  }

  function setStatus(text, isError) {
    status.textContent = text || '';
    status.classList.toggle('tt-error', Boolean(isError));
    notifyHeight();
  }

  // Lee un campo si existe: el formulario y esta lógica se despliegan juntos,
  // pero un `getElementById(...).value` sobre un campo que ya no está deja el
  // botón en "Enviando…" para siempre.
  function val(id) {
    var el = document.getElementById(id);
    return el ? el.value : '';
  }

  function headers() {
    return { 'Content-Type': 'application/json', 'x-api-key': apiKey };
  }

  if (!apiKey) {
    setStatus('Falta la clave de API en la dirección del widget.', true);
    button.disabled = true;
    return;
  }

  var timer = null;

  function poll(adId) {
    var tries = 0;
    timer = setInterval(function () {
      tries += 1;
      fetch(apiBase + '/api/public/ads/' + adId, { headers: headers() })
        .then(function (res) {
          return res.json().then(function (body) {
            return { ok: res.ok, body: body };
          });
        })
        .then(function (result) {
          if (!result.ok) throw new Error(result.body.error || 'Error al consultar el vídeo');
          var ad = result.body.ad;
          if (ad.status === 'ready') {
            clearInterval(timer);
            setStatus('Vídeo listo.');
            video.src = ad.videoUrl;
            video.classList.remove('tt-hidden');
            actions.classList.remove('tt-hidden');
            download.href = ad.videoUrl;
            openTaktak.href = 'https://taktak.vip/';
            button.disabled = false;
            notifyHeight();
          } else if (ad.status === 'failed') {
            clearInterval(timer);
            button.disabled = false;
            setStatus(ad.error || 'No se pudo crear el vídeo.', true);
          } else if (tries > 40) {
            clearInterval(timer);
            button.disabled = false;
            setStatus('Está tardando más de lo normal. Vuelve a intentarlo.', true);
          } else {
            setStatus('Creando el vídeo… (' + ad.status + ')');
          }
        })
        .catch(function (err) {
          clearInterval(timer);
          button.disabled = false;
          setStatus(err.message, true);
        });
    }, 2000);
  }

  form.addEventListener('submit', function (event) {
    event.preventDefault();
    if (button.disabled) return;
    if (timer) clearInterval(timer);

    button.disabled = true;
    video.classList.add('tt-hidden');
    actions.classList.add('tt-hidden');
    setStatus('Enviando…');

    var data = {
      business: {
        name: val('tt-name'),
        claim: val('tt-claim'),
        cta: val('tt-cta'),
        url: val('tt-url'),
        phone: val('tt-phone'),
      },
      style: val('tt-style'),
      imageUrl: val('tt-image'),
      source: 'embed',
    };

    fetch(apiBase + '/api/public/ads', {
      method: 'POST',
      headers: headers(),
      body: JSON.stringify(data),
    })
      .then(function (res) {
        return res.json().then(function (body) {
          return { ok: res.ok, body: body };
        });
      })
      .then(function (result) {
        if (!result.ok) throw new Error(result.body.error || 'No se pudo crear el vídeo');
        setStatus('En cola…');
        poll(result.body.ad.id);
      })
      .catch(function (err) {
        button.disabled = false;
        setStatus(err.message, true);
      });
  });

  window.addEventListener('load', notifyHeight);
  window.addEventListener('resize', notifyHeight);
})();
