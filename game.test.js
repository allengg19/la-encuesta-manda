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
  assert.equal(initial.question, null);
  assert.equal(initial.questionShown, false);
  const privateState = await fetch(base + '/api/host', { headers }).then(res => res.json());
  assert.equal(privateState.answers[0].label, 'Rojo');
  assert.equal(privateState.question, 'Primera?');
  assert.equal((await command('team', 0, initial.revision, false)).status, 401);
  assert.equal((await fetch(base + '/preguntas.txt')).status, 404);
  for (const path of ['/', '/anfitrion', '/style.css', '/app.js', '/sonido/card.mp3', '/health']) {
    assert.equal((await fetch(base + path)).status, 200);
  }
  async function move(action, value) {
    const response = await command(action, value, (await board()).revision);
    assert.equal(response.status, 200);
    return board();
  }
  assert.equal((await command('team', 0, initial.revision)).status, 422);
  assert.equal((await move('show-question')).question, 'Primera?');
  await move('team', 0);
  assert.equal((await command('strike', undefined, initial.revision)).status, 409);
  assert.deepEqual((await move('reveal', 0)).answers[0], { label: 'Rojo', points: 7, shown: true });
  await move('strike');
  await move('strike');
  assert.equal((await move('strike')).phase, 'steal');
  assert.deepEqual((await move('reveal', 1)).scores, [0, 10]);
  const complete = await move('reveal', 2);
  assert.deepEqual(complete.scores, [0, 10]);
  assert.deepEqual(complete.cue.names, ['correcta', 'victory']);
  const second = await move('next');
  assert.equal(second.round, 2);
  assert.notEqual(second.roundId, initial.roundId);
  assert.equal(second.question, null);
  assert.deepEqual(second.answers, [{ shown: false }]);
  assert.equal((await move('show-question')).question, 'Segunda?');
  await move('team', 1);
  await move('strike');
  await move('strike');
  await move('strike');
  const defended = await move('steal-failed');
  assert.deepEqual(defended.scores, [0, 10]);
  assert.equal(defended.roundWinner, 1);
  assert.deepEqual(defended.cue.names, ['victory']);
  assert.equal((await move('next')).phase, 'finished');
  assert.equal((await command('bank', 'Ronda inválida', (await board()).revision)).status, 400);
  assert.equal((await board()).phase, 'finished');
  const reset = await move('bank', '¿Nueva ronda?\nPrueba | 8');
  assert.deepEqual(reset.scores, [0, 0]);
  assert.equal(reset.question, null);
  assert.equal((await move('show-question')).question, '¿Nueva ronda?');
});
