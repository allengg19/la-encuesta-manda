const { test } = require('node:test');
const assert = require('node:assert/strict');
const { createServer } = require('./server');

test('partida compartida entre tablero y anfitrión', async t => {
  const secret = 'test-password-123';
  const server = createServer(secret, 'Primera?\nRojo | 7\nAzul | 3\nVerde | 2\n\nSegunda?\nSol | 5\nLuna | 4');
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
  assert.equal(initial.phase, 'lobby');
  assert.deepEqual(initial.answers, []);
  assert.equal(initial.bank, undefined);
  assert.equal(initial.question, null);
  assert.equal(initial.questionShown, false);
  const privateState = await fetch(base + '/api/host', { headers }).then(res => res.json());
  assert.deepEqual(privateState.answers, []);
  assert.equal(privateState.question, null);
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
  assert.equal((await command('show-question', undefined, initial.revision)).status, 422);
  const started = await move('start-game');
  assert.equal(started.phase, 'waiting');
  assert.deepEqual(started.answers[0], { shown: false });
  assert.equal(started.question, null);
  const hostRound = await fetch(base + '/api/host', { headers }).then(res => res.json());
  assert.equal(hostRound.question, 'Primera?');
  assert.equal(hostRound.answers[0].label, 'Rojo');
  assert.equal((await move('show-question')).question, 'Primera?');
  const warmupError = await move('strike');
  assert.equal(warmupError.strikes, 0);
  assert.deepEqual(warmupError.cue.names, ['error']);
  await move('team', 0);
  for (let i = 0; i < 3; i++) {
    const earlyError = await move('strike');
    assert.equal(earlyError.strikes, 0);
    assert.equal(earlyError.phase, 'play');
    assert.deepEqual(earlyError.cue.names, ['error']);
  }
  assert.equal((await command('strike', undefined, initial.revision)).status, 409);
  assert.deepEqual((await move('reveal', 0)).answers[0], { label: 'Rojo', points: 7, shown: true });
  await move('strike');
  await move('strike');
  assert.equal((await move('strike')).phase, 'steal');
  const stolen = await move('reveal', 1);
  assert.deepEqual(stolen.scores, [0, 10]);
  assert.deepEqual(stolen.cue.names, ['correcta', 'victory']);
  const complete = await move('reveal', 2);
  assert.deepEqual(complete.scores, [0, 10]);
  assert.deepEqual(complete.cue.names, ['correcta']);
  const second = await move('next');
  assert.equal(second.round, 2);
  assert.notEqual(second.roundId, initial.roundId);
  assert.equal(second.question, null);
  assert.deepEqual(second.answers, [{ shown: false }, { shown: false }]);
  assert.equal((await move('show-question')).question, 'Segunda?');
  await move('team', 1);
  await move('reveal', 0);
  await move('strike');
  await move('strike');
  await move('strike');
  const defended = await move('steal-failed');
  assert.deepEqual(defended.scores, [0, 15]);
  assert.equal(defended.roundWinner, 1);
  assert.deepEqual(defended.cue.names, ['error', 'victory']);
  assert.deepEqual((await move('reveal', 1)).cue.names, ['correcta']);
  const final = await move('next');
  assert.equal(final.phase, 'finished');
  assert.deepEqual(final.scores, [0, 15]);
  assert.equal(final.message, 'Equipo B gana la partida');
  assert.equal((await command('bank', 'Ronda inválida', (await board()).revision)).status, 400);
  assert.equal((await board()).phase, 'finished');
  const reset = await move('bank', '¿Nueva ronda?\nPrueba | 8');
  assert.deepEqual(reset.scores, [0, 0]);
  assert.equal(reset.question, null);
  assert.equal(reset.phase, 'lobby');
  await move('start-game');
  assert.equal((await move('show-question')).question, '¿Nueva ronda?');
  await move('team', 0);
  const wonOnLastAnswer = await move('reveal', 0);
  assert.deepEqual(wonOnLastAnswer.cue.names, ['correcta', 'victory']);
});
