import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { pingServer, waitForServer } from '../src/lib/wake.js';

// Servidor de verdad que falla las primeras peticiones y luego contesta: es el
// arranque en frío de Render (el servicio duerme y tarda en volver), que antes
// se contaba como "no hay conexión" y mandaba al usuario a revisar su red.
function startServer({ failures }) {
  return new Promise((resolve) => {
    let seen = 0;
    const server = http.createServer((req, res) => {
      seen += 1;
      if (seen <= failures) {
        res.writeHead(503, { 'content-type': 'text/html' });
        res.end('<html>service unavailable</html>');
        return;
      }
      res.writeHead(200, { 'content-type': 'application/json' });
      res.end(JSON.stringify({ status: 'OK' }));
    });
    server.listen(0, '127.0.0.1', () => resolve({ server, url: `http://127.0.0.1:${server.address().port}/health` }));
  });
}

test('espera al servidor dormido y avisa de que está arrancando', async () => {
  const { server, url } = await startServer({ failures: 3 });
  const states = [];
  const ready = await waitForServer({
    url,
    intervalMs: 20,
    maxMs: 3000,
    onState: (state) => states.push(state),
  });
  server.close();
  assert.equal(ready, true);
  assert.deepEqual(states, ['waking', 'ready']);
});

test('con el servidor despierto no hay espera que anunciar', async () => {
  const { server, url } = await startServer({ failures: 0 });
  const states = [];
  const ready = await waitForServer({ url, intervalMs: 20, maxMs: 3000, onState: (s) => states.push(s) });
  server.close();
  assert.equal(ready, true);
  assert.deepEqual(states, ['ready']);
});

test('si no vuelve en el plazo se informa del fallo en vez de esperar para siempre', async () => {
  const { server, url } = await startServer({ failures: 999 });
  const states = [];
  const ready = await waitForServer({ url, intervalMs: 20, maxMs: 150, onState: (s) => states.push(s) });
  server.close();
  assert.equal(ready, false);
  assert.deepEqual(states, ['waking', 'timeout']);
});

test('un servidor caído se detecta sin lanzar excepción', async () => {
  // Puerto cerrado: la petición no llega a ningún servidor.
  assert.equal(await pingServer({ url: 'http://127.0.0.1:1/health', timeoutMs: 500 }), false);
});
