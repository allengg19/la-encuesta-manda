const { test } = require('node:test');
const assert = require('node:assert/strict');
const { createServer } = require('./server');
const { createGame } = require('./game');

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
  for (let i = 0; i < 4; i++) {
    const earlyError = await move('strike');
    assert.equal(earlyError.strikes, 0);
    assert.equal(earlyError.phase, 'faceoff');
    assert.equal(earlyError.team, (i + 1) % 2);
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
  assert.equal((await command('scores', [-1, 15], final.revision)).status, 400);
  const corrected = await move('scores', [20, 15]);
  assert.deepEqual(corrected.scores, [20, 15]);
  assert.equal(corrected.phase, 'finished');
  assert.equal(corrected.message, 'Equipo A gana la partida');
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

test('el duelo inicial concede el turno al equipo con la respuesta más popular', () => {
  for (const [reply, winner] of [[0, 1], [1, 1], [3, 0], [null, 0]]) {
    const game = createGame('Pregunta?\nUno | 40\nDos | 30\nTres | 20\nCuatro | 10');
    game.apply('start-game');
    game.apply('show-question');
    game.apply('team', 0);
    game.apply('reveal', 2);
    assert.equal(game.state().phase, 'faceoff');
    assert.equal(game.state().team, 1);
    assert.equal(game.state().strikes, 0);
    assert.equal(game.apply('team', 0), false);
    if (reply === null) game.apply('strike');
    else game.apply('reveal', reply);
    assert.equal(game.state().phase, 'play');
    assert.equal(game.state().team, winner);
    assert.equal(game.state().strikes, 0);
    game.apply('strike');
    assert.equal(game.state().strikes, 1);
  }
});
test('el anfitrión puede elegir un banco de preguntas desde la portada', () => {
  const game = createGame('Banco original?\nSí | 100');
  const initial = game.state(true);
  assert.equal(initial.category, 'original');
  assert.equal(game.state().categoryOptions, undefined);
  assert.equal(game.apply('category', 'inexistente'), false);
  assert.equal(game.apply('category', 'navidad'), true);
  assert.equal(game.state(true).category, 'navidad');
  assert.equal(game.state().total, 4);
  assert.equal(game.apply('start-game'), true);
  assert.match(game.state(true).question, /Navidad/);
  assert.equal(game.state().question, null);
  assert.equal(game.apply('category', 'variado'), false);
  assert.equal(game.apply('reset'), true);
  assert.equal(game.state(true).category, 'navidad');
  assert.equal(game.apply('category', 'variado'), true);
  assert.equal(game.state().total, 6);
  assert.equal(game.apply('bank', 'Personalizada?\nSí | 100'), true);
  assert.equal(game.state(true).category, 'custom');
  assert.equal(game.apply('category', 'original'), true);
  assert.equal(game.state(true).bank, initial.bank);
});