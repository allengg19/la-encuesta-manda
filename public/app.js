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

function render(current) {
  if (state?.revision === current.revision) return;
  state = current;
  const { scores, team, phase, round, total, pool, strikes, question, message, answers } = state;
  const active = phase === 'play' ? team : phase === 'steal' ? 1 - team : null;
  scores.forEach((score, i) => {
    el('score' + i).textContent = score;
    el('team' + i).classList.toggle('active', i === active);
  });
  el('round').textContent = 'RONDA ' + round + ' / ' + total;
  el('pool').textContent = 'PUNTOS EN JUEGO ' + pool;
  el('strikes').textContent = 'ERRORES ' + strikes + ' / 3';
  el('strikes').classList.toggle('errors', strikes > 0);
  el('question').textContent = question;
  el('message').textContent = message;
  el('answers').replaceChildren(...answers.map((answer, index) => {
    const tile = document.createElement(host ? 'button' : 'div');
    tile.className = answer.shown ? 'tile shown' : 'tile';
    const number = document.createElement('b');
    number.textContent = String(index + 1).padStart(2, '0');
    const label = document.createElement('span');
    label.textContent = answer.label ?? '••••••';
    const points = document.createElement('em');
    points.textContent = answer.points ?? '';
    tile.append(number, label, points);
    if (host) {
      tile.disabled = answer.shown || phase === 'waiting' || phase === 'finished';
      tile.onclick = () => move('reveal', index);
    }
    return tile;
  }));
  if (!host) return;

  el('login').hidden = true;
  el('panel').hidden = false;
  document.querySelectorAll('[data-action="team"]').forEach(button => {
    button.disabled = phase !== 'waiting' && !(phase === 'play' && strikes === 0 && !answers.some(answer => answer.shown));
    button.setAttribute('aria-pressed', phase === 'play' && Number(button.dataset.value) === active);
  });
  document.querySelector('[data-action="strike"]').disabled = phase !== 'play';
  const failed = document.querySelector('[data-action="steal-failed"]');
  failed.hidden = phase !== 'steal';
  const next = document.querySelector('[data-action="next"]');
  next.disabled = phase !== 'scored';
  next.textContent = round === total ? 'Ver resultado final' : 'Siguiente ronda';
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
      if (action === 'reset' && !confirm('¿Poner los marcadores en cero y volver a la primera ronda?')) return;
      move(action, value === undefined ? undefined : Number(value));
    };
  });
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
