const { test } = require('node:test');
const assert = require('node:assert/strict');
const { createServer } = require('./server');

test('partida compartida entre tablero y anfitrión', async t => {
  const secret = 'test-password-123';
  const server = createServer(secret, 'Primera?\nRojo | 7\nAzul | 3\nVerde | 2\n\nSegunda?\nSol | 5');
  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', resolve);
  });
  t.after(() => server.close());
  const base = 'http://127.0.0.1:' + server.address().port;
  const headers = { Authorization: 'Bearer ' + secret, 'Content-Type': 'application/json' };
  const board = () => fetch(base + '/api/board').then(res => res.json());
  async function command(action, value, revision, authorize = true) {
    return fetch(base + '/api/host', {
      method: 'POST',
      headers: authorize ? headers : { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action, value, revision })
    });
  }
  const initial = await board();
  assert.deepEqual(initial.answers[0], { shown: false });
  assert.equal(initial.bank, undefined);
  const privateState = await fetch(base + '/api/host', { headers }).then(res => res.json());
  assert.equal(privateState.answers[0].label, 'Rojo');
  assert.equal((await command('team', 0, initial.revision, false)).status, 401);
  assert.equal((await fetch(base + '/preguntas.txt')).status, 404);
  for (const path of ['/', '/anfitrion', '/style.css', '/app.js', '/health']) {
    assert.equal((await fetch(base + path)).status, 200);
  }
  async function move(action, value) {
    const response = await command(action, value, (await board()).revision);
    assert.equal(response.status, 200);
    return board();
  }
  await move('team', 0);
  assert.equal((await command('strike', undefined, initial.revision)).status, 409);
  assert.deepEqual((await move('reveal', 0)).answers[0], { label: 'Rojo', points: 7, shown: true });
  await move('strike');
  await move('strike');
  assert.equal((await move('strike')).phase, 'steal');
  assert.deepEqual((await move('reveal', 1)).scores, [0, 10]);
  assert.deepEqual((await move('reveal', 2)).scores, [0, 10]);
  assert.equal((await move('next')).round, 2);
  await move('team', 1);
  await move('strike');
  await move('strike');
  await move('strike');
  assert.deepEqual((await move('steal-failed')).scores, [0, 10]);
  assert.equal((await move('next')).phase, 'finished');
  assert.equal((await command('bank', 'Ronda inválida', (await board()).revision)).status, 400);
  assert.equal((await board()).phase, 'finished');
  const reset = await move('bank', '¿Nueva ronda?\nPrueba | 8');
  assert.deepEqual(reset.scores, [0, 0]);
  assert.equal(reset.question, '¿Nueva ronda?');
});
