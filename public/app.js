const el = id => document.getElementById(id);
const host = document.body.hasAttribute('data-host');
let password = '';
let state;
let requestPending = false;
let online = false;
let generation = 0;

function indicate(message) {
  el('connection').textContent = message;
}

async function api(action, value) {
  const headers = host ? { Authorization: 'Bearer ' + password } : {};
  const options = { headers, signal: AbortSignal.timeout(8000) };
  if (action) {
    headers['Content-Type'] = 'application/json';
    options.method = 'POST';
    options.body = JSON.stringify({ action, value, revision: state.revision });
  }
  const response = await fetch(host ? '/api/host' : '/api/board', options);
  const result = await response.json();
  if (!response.ok) {
    const error = new Error(result.error || 'No se pudo conectar.');
    error.status = response.status;
    throw error;
  }
  return result;
}

function signOut(message = '') {
  generation++;
  password = '';
  state = undefined;
  online = false;
  requestPending = false;
  sessionStorage.removeItem('encuesta-host');
  el('panel').hidden = true;
  el('login').hidden = false;
  el('password').value = '';
  indicate(message);
}

let strikeTimer;

function renderBoardStrikes(previous, current) {
  const flash = el('strike-flash');
  const corner = el('strikes');
  const showCorner = count => {
    corner.textContent = '✕'.repeat(count);
    corner.setAttribute('aria-label', count + ' de 3 errores');
  };

  if (!previous || current.phase === 'finished' || current.roundId !== previous.roundId || current.strikes < previous.strikes) {
    clearTimeout(strikeTimer);
    flash.hidden = true;
    showCorner(current.strikes);
    return;
  }
  const newError = current.phase !== 'scored' &&
    current.cue?.id !== previous.cue?.id && current.cue?.names.includes('error');
  if (current.strikes === previous.strikes && !newError) return;

  clearTimeout(strikeTimer);
  flash.hidden = true;
  // Restart the animation if another error arrives while the first one is visible.
  void flash.offsetWidth;
  flash.hidden = false;
  strikeTimer = setTimeout(() => {
    flash.hidden = true;
    showCorner(current.strikes);
  }, 1800);
}

const soundNames = ['card', 'correcta', 'error', 'victory'];
const cardStepMs = 150;
let audioContext;
let audioBuffers;
const playingSounds = new Set();

function stopBoardSounds() {
  for (const source of playingSounds) source.stop();
  playingSounds.clear();
}

async function toggleBoardAudio() {
  const button = el('audio');
  button.disabled = true;
  try {
    audioContext ??= new AudioContext();
    if (audioContext.state === 'running' && audioBuffers) {
      stopBoardSounds();
      await audioContext.suspend();
      button.textContent = 'Activar sonido';
    } else {
      await audioContext.resume();
      const firstActivation = !audioBuffers;
      audioBuffers ??= new Map(await Promise.all(soundNames.map(async name => {
        const response = await fetch('/sonido/' + name + '.mp3');
        if (!response.ok) throw new Error('No se pudo cargar el sonido.');
        const buffer = await audioContext.decodeAudioData(await response.arrayBuffer());
        return [name, buffer];
      })));
      button.textContent = 'Silenciar';
      if (firstActivation && state && state.phase !== 'lobby' && !state.questionShown) dealBoardCards();
    }
  } catch {
    button.textContent = 'Reintentar sonido';
  } finally {
    button.disabled = false;
  }
}

function playBoardCue(cue) {
  if (!audioBuffers || audioContext.state !== 'running') return;
  const buffers = cue.names.map(name => audioBuffers.get(name)).filter(Boolean);
  if (!buffers.length) return;

  stopBoardSounds();
  const startAt = audioContext.currentTime + 0.02;
  for (const buffer of buffers) playBoardSound(buffer, startAt, 1 / buffers.length);
}

function playBoardSound(buffer, time, volume) {
  const source = audioContext.createBufferSource();
  const gain = audioContext.createGain();
  source.buffer = buffer;
  gain.gain.value = volume;
  source.connect(gain).connect(audioContext.destination);
  source.onended = () => {
    playingSounds.delete(source);
    source.disconnect();
    gain.disconnect();
  };
  playingSounds.add(source);
  source.start(time);
}

function dealBoardCards() {
  const tiles = Array.from(el('answers').children);
  const cardSound = audioBuffers?.get('card');
  const play = Boolean(cardSound && audioContext.state === 'running');
  const startAt = play ? audioContext.currentTime + 0.02 : 0;
  if (play) stopBoardSounds();

  tiles.forEach(tile => tile.classList.remove('card-entry'));
  void el('answers').offsetWidth;
  tiles.forEach((tile, index) => {
    const delay = index * cardStepMs;
    tile.style.setProperty('--card-delay', delay + 'ms');
    tile.classList.add('card-entry');
    if (play) playBoardSound(cardSound, startAt + delay / 1000, 0.5);
  });
}

let celebrationTimer;

function renderRoundCelebration(previous, current) {
  const overlay = el('round-celebration');
  if (current.phase !== 'scored') {
    clearTimeout(celebrationTimer);
    overlay.hidden = true;
    return;
  }
  if (current.roundWinner === null) return;
  if (!overlay.hidden || (previous && previous.phase !== 'scored')) {
    el('celebration-team').textContent = current.teams[current.roundWinner];
    el('celebration-points').textContent = current.pool + (current.pool === 1 ? ' punto en la ronda' : ' puntos en la ronda');
  }
  if (!previous || previous.phase === 'scored') return;

  overlay.hidden = false;
  celebrationTimer = setTimeout(() => { overlay.hidden = true; }, 4200);
}

function render(current) {
  if (state?.revision === current.revision) return;
  const previous = state;
  state = current;
  document.body.dataset.theme = current.theme;
  if (host) el('theme').value = current.theme;
  if (!host && previous && current.cue && previous.cue?.id !== current.cue.id) {
    playBoardCue(current.cue);
  }
  const { scores, team, phase, round, total, pool, strikes, question, message, answers } = state;
  const lobby = phase === 'lobby';
  document.body.dataset.phase = phase;
  const showFinal = !host && phase === 'finished';
  el('scoreboard').hidden = lobby || showFinal;
  el('round-board').hidden = lobby || showFinal;
  if (!host) {
    const result = el('final-result');
    if (showFinal) {
      el('final-title').textContent = message;
      scores.forEach((score, i) => {
        el('final-name' + i).textContent = current.teams[i];
        el('final-score' + i).textContent = score;
        el('final-team' + i).classList.toggle('active', score > scores[1 - i]);
      });
    }
    result.hidden = !showFinal;
  }
  const active = phase === 'play' || phase === 'faceoff' ? team : phase === 'steal' ? 1 - team : null;
  scores.forEach((score, i) => {
    el('name' + i).textContent = state.teams[i];
    el('score' + i).textContent = score;
    el('team' + i).classList.toggle('active', i === active);
  });
  const roundLabel = el('round');
  roundLabel.textContent = 'RONDA ' + round + ' / ' + total;
  if (current.multiplier === 2 && phase !== 'finished') {
    const badge = document.createElement('span');
    badge.className = 'double-points';
    badge.textContent = 'PUNTOS DOBLES ×2';
    roundLabel.append(' ', badge);
  }
  el('pool').textContent = 'PUNTOS EN JUEGO ' + pool;
  if (host) el('strikes').textContent = 'ERRORES ' + strikes + ' / 3';
  else {
    const board = el('answers').closest('.board');
    if (phase === 'steal') board.dataset.alert = 'steal';
    else if (phase === 'play' && strikes === 2) board.dataset.alert = 'warning';
    else delete board.dataset.alert;
    renderBoardStrikes(previous, current);
    renderRoundCelebration(previous, current);
  }
  el('strikes').classList.toggle('errors', strikes > 0);
  el('question').textContent = question ?? (phase === 'finished' ? 'Resultado final' : 'Pregunta por revelar');
  el('message').textContent = host || current.questionShown || phase === 'finished' ? message : '';
  const grid = el('answers');
  const newRound = current.roundId !== previous?.roundId;
  function makeTile(answer, index) {
    const tile = document.createElement(host ? 'button' : 'div');
    tile.className = answer.shown ? 'tile shown' : 'tile';
    const number = document.createElement('b');
    number.textContent = String(index + 1).padStart(2, '0');
    const label = document.createElement('span');
    label.textContent = answer.label ?? '••••••';
    const points = document.createElement('em');
    points.textContent = answer.points ?? '';
    const newlyShown = !host && answer.shown && !newRound &&
      previous.answers[index]?.shown === false && phase !== 'finished';
    if (newlyShown) {
      const content = document.createElement('span');
      content.className = 'answer-reveal';
      content.append(label, points);
      tile.append(number, content);
    } else {
      tile.append(number, label, points);
    }
    if (host) {
      tile.disabled = answer.shown || phase === 'waiting' || phase === 'finished';
      tile.onclick = () => move('reveal', index);
    }
    return tile;
  }
  if (host || newRound) {
    grid.replaceChildren(...answers.map(makeTile));
    if (!host && !lobby && (previous || !current.questionShown)) dealBoardCards();
  } else {
    answers.forEach((answer, index) => {
      if (answer.shown !== previous.answers[index]?.shown) {
        grid.children[index].replaceWith(makeTile(answer, index));
      }
    });
  }
  if (!host) return;

  el('login').hidden = true;
  el('panel').hidden = false;
  document.querySelector('[data-action="start-game"]').hidden = !lobby;
  el('category-control').hidden = !lobby;
  if (lobby) {
    const picker = el('category');
    const options = [...current.categoryOptions];
    if (current.category === 'custom') {
      options.push({ id: 'custom', label: 'Banco personalizado', count: current.total });
    }
    picker.replaceChildren(...options.map(({ id, label, count }) => {
      const option = document.createElement('option');
      option.value = id;
      option.textContent = label + ' · ' + count + (count === 1 ? ' pregunta' : ' preguntas');
      option.disabled = id === 'custom';
      return option;
    }));
    picker.value = current.category;
  }
  const showQuestion = document.querySelector('[data-action="show-question"]');
  showQuestion.hidden = current.questionShown || phase === 'finished';
  const doublePoints = document.querySelector('[data-action="double-points"]');
  doublePoints.setAttribute('aria-pressed', current.multiplier === 2);
  doublePoints.disabled = (phase !== 'waiting' && phase !== 'faceoff') || answers.some(answer => answer.shown);
  document.querySelector('[data-action="skip-question"]').disabled = phase === 'scored' || phase === 'finished';
  document.querySelectorAll('[data-action="team"]').forEach(button => {
    button.disabled = !current.questionShown ||
      (phase !== 'waiting' && !(phase === 'faceoff' && !answers.some(answer => answer.shown)));
    button.querySelector('.button-label').textContent = 'Dar turno a ' + state.teams[Number(button.dataset.value)];
    button.setAttribute('aria-pressed', phase === 'faceoff' && Number(button.dataset.value) === active);
  });
  document.querySelector('[data-action="strike"]').disabled =
    !current.questionShown || !['waiting', 'faceoff', 'play'].includes(phase);
  const failed = document.querySelector('[data-action="steal-failed"]');
  failed.hidden = phase !== 'steal';
  const next = document.querySelector('[data-action="next"]');
  next.disabled = phase !== 'scored';
  next.querySelector('.button-label').textContent = round === total ? 'Ver resultado final' : 'Siguiente ronda';
}

async function refresh() {
  if (requestPending || (host && !password)) return;
  const attempt = generation;
  requestPending = true;
  try {
    const current = await api();
    if (attempt !== generation) return;
    render(current);
    if (!online) indicate('');
    online = true;
  } catch (error) {
    if (attempt !== generation) return;
    online = false;
    if (host && error.status === 401) signOut(error.message);
    else indicate('Sin conexión. Reintentando…');
  } finally {
    if (attempt === generation) requestPending = false;
  }
}

let movePending = false;
async function move(action, value) {
  if (!online || !state) {
    indicate('Esperando conexión con la partida.');
    return false;
  }
  if (movePending) return false;
  // Invalidate an older poll before submitting a command.
  generation++;
  const commandGeneration = generation;
  requestPending = true;
  movePending = true;
  try {
    const current = await api(action, value);
    if (commandGeneration !== generation) return false;
    render(current);
    indicate('');
    return true;
  } catch (error) {
    if (commandGeneration !== generation) return false;
    if (error.status === 401) signOut(error.message);
    else if (action === 'scores') el('score-error').textContent = error.status ? error.message : 'No se pudo confirmar el cambio.';
    else if (action === 'teams') el('team-error').textContent = error.status ? error.message : 'No se pudo confirmar el cambio.';
    else if (action === 'bank') el('bank-error').textContent = error.status ? error.message : 'No se pudo confirmar el cambio.';
    else indicate(error.status ? error.message : 'No se pudo confirmar el cambio. Revisa el tablero.');
    return false;
  } finally {
    movePending = false;
    if (commandGeneration === generation) requestPending = false;
  }
}

if (host) {
  password = sessionStorage.getItem('encuesta-host') || '';
  el('login').onsubmit = async event => {
    event.preventDefault();
    const key = el('password').value;
    generation++;
    requestPending = false;
    password = key;
    indicate('Conectando…');
    await refresh();
    if (online && password === key) {
      sessionStorage.setItem('encuesta-host', key);
      el('password').value = '';
    }
  };
  el('leave').onclick = () => signOut();
  el('copy').onclick = async () => {
    try {
      await navigator.clipboard.writeText(el('board-link').href);
      indicate('Enlace del tablero copiado.');
    } catch {
      indicate('Enlace del tablero · ' + el('board-link').href);
    }
  };
  document.querySelectorAll('[data-action]').forEach(button => {
    button.onclick = () => {
      const { action, value } = button.dataset;
      if (action === 'reset' && !confirm('¿Poner los marcadores en cero y volver a la portada?')) return;
      if (action === 'skip-question' && !confirm('¿Brincar esta pregunta? Los puntos en juego de esta ronda no se sumarán.')) return;
      move(action, value === undefined ? undefined : Number(value));
    };
  });
  el('category').onchange = async event => {
    const picker = event.currentTarget;
    picker.disabled = true;
    try {
      if (!await move('category', picker.value)) picker.value = state?.category ?? 'original';
    } finally {
      picker.disabled = false;
    }
  };
  el('theme').onchange = async event => {
    const picker = event.currentTarget;
    picker.disabled = true;
    try {
      if (!await move('theme', picker.value)) picker.value = state?.theme ?? 'classic';
    } finally {
      picker.disabled = false;
    }
  };
  const scoreEditor = el('score-editor');
  el('edit-scores').onclick = () => {
    state.scores.forEach((score, index) => {
      el('score-label' + index).textContent = state.teams[index];
      el('score-input' + index).value = score;
    });
    el('score-error').textContent = '';
    scoreEditor.showModal();
  };
  el('close-scores').onclick = () => scoreEditor.close();
  el('score-form').onsubmit = async event => {
    event.preventDefault();
    el('score-error').textContent = '';
    if (!online) {
      el('score-error').textContent = 'Esperando conexión con la partida.';
      return;
    }
    const scores = [el('score-input0').valueAsNumber, el('score-input1').valueAsNumber];
    if (await move('scores', scores)) scoreEditor.close();
  };
  el('edit-teams').onclick = () => {
    state.teams.forEach((name, index) => { el('team-name' + index).value = name; });
    el('team-error').textContent = '';
    el('team-editor').showModal();
  };
  el('close-teams').onclick = () => el('team-editor').close();
  el('team-form').onsubmit = async event => {
    event.preventDefault();
    el('team-error').textContent = '';
    const names = [el('team-name0').value, el('team-name1').value];
    if (!online) {
      el('team-error').textContent = 'Esperando conexión con la partida.';
      return;
    }
    if (await move('teams', names)) el('team-editor').close();
  };
  el('edit').onclick = () => {
    el('bank').value = state.bank;
    el('bank-error').textContent = '';
    el('editor').showModal();
  };
  el('close').onclick = () => el('editor').close();
  el('apply').onclick = async () => {
    if (await move('bank', el('bank').value.trim())) el('editor').close();
  };
  el('download').onclick = () => {
    const url = URL.createObjectURL(new Blob([el('bank').value], { type: 'text/plain;charset=utf-8' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = 'preguntas.txt';
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };
  el('load').onclick = () => el('file').click();
  el('file').onchange = async () => {
    const file = el('file').files[0];
    if (!file) return;
    try {
      el('bank').value = await file.text();
      el('bank-error').textContent = '';
    } catch {
      el('bank-error').textContent = 'No se pudo leer el archivo.';
    }
    el('file').value = '';
  };
} else {
  el('audio').onclick = toggleBoardAudio;
  el('full').onclick = async () => {
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else await document.documentElement.requestFullscreen();
    } catch {
      indicate('Usa F11 para activar la pantalla completa.');
    }
  };
  document.addEventListener('fullscreenchange', () => {
    el('full').textContent = document.fullscreenElement ? 'Salir de pantalla completa' : 'Pantalla completa';
  });
}

refresh();
setInterval(refresh, host ? 1200 : 650);
