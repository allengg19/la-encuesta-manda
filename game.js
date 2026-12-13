const { randomUUID } = require('node:crypto');
const categories = require('./categorias');

function parseBank(text) {
  const blocks = text.trim().split(/\r?\n(?:[ \t]*\r?\n)+/);
  if (blocks.length > 100) throw new Error('El banco admite hasta 100 rondas.');
  return blocks.map((block, index) => {
    const [question, ...lines] = block.split(/\r?\n/).map(line => line.trim());
    if (!question || question.length > 180 || lines.length < 1 || lines.length > 8) {
      throw new Error('La ronda ' + (index + 1) + ' necesita una pregunta y de 1 a 8 respuestas.');
    }
    const answers = lines.map(line => {
      const match = /^([^|]+)\|\s*(\d+)$/.exec(line);
      const label = match?.[1].trim();
      if (!label || label.length > 100 || Number(match[2]) > 1000) {
        throw new Error('Revisa la ronda ' + (index + 1) + '. Usa Respuesta | puntos (0 a 1000).');
      }
      return { label, points: Number(match[2]) };
    });
    return { question, answers };
  });
}

function createGame(initialBank) {
  let bank = initialBank;
  const presets = [
    { id: 'original', label: 'Banco original', bank: initialBank },
    ...categories
  ].map(preset => ({ ...preset, rounds: parseBank(preset.bank) }));
  const categoryOptions = presets.map(({ id, label, rounds }) => ({ id, label, count: rounds.length }));
  let category = 'original';
  let rounds = presets[0].rounds;
  let teams = ['Equipo A', 'Equipo B'];
  let theme = 'classic';
  let revision, index, scores, team, phase, strikes, pool, revealed, roundWinner, cue, roundId, questionShown, multiplier, firstFaceoffAnswer;

  function startRound() {
    roundId = randomUUID();
    questionShown = false;
    multiplier = 1;
    team = null;
    firstFaceoffAnswer = null;
    phase = 'waiting';
    strikes = 0;
    pool = 0;
    revealed = new Set();
    roundWinner = null;
  }

  function reset() {
    cue = undefined;
    scores = [0, 0];
    index = 0;
    revision = randomUUID();
    startRound();
    phase = 'lobby';
    roundId = null;
  }

  function award(winner) {
    scores[winner] += pool;
    phase = 'scored';
    roundWinner = winner;
  }

  function sound(...names) {
    cue = { id: randomUUID(), names };
  }

  function apply(action, value) {
    const answers = rounds[index].answers;
    switch (action) {
      case 'start-game':
        if (phase !== 'lobby') return false;
        startRound();
        break;
      case 'double-points':
        if ((phase !== 'waiting' && phase !== 'faceoff') || revealed.size) return false;
        multiplier = multiplier === 1 ? 2 : 1;
        break;
      case 'show-question':
        if (questionShown || phase !== 'waiting') return false;
        questionShown = true;
        break;
      case 'team':
        if (!questionShown) return false;
        if ((value !== 0 && value !== 1) ||
          (phase !== 'waiting' && !(phase === 'faceoff' && !revealed.size))) return false;
        team = value;
        phase = 'faceoff';
        break;
      case 'reveal':
        if (!Number.isInteger(value) || !answers[value] || revealed.has(value) || !['faceoff', 'play', 'steal', 'scored'].includes(phase)) return false;
        revealed.add(value);
        if (phase === 'scored') {
          sound('correcta');
          break;
        }
        pool += answers[value].points * multiplier;
        if (phase === 'faceoff') {
          if (firstFaceoffAnswer !== null) {
            if (value > firstFaceoffAnswer) team = 1 - team;
            phase = 'play';
          } else if (value === 0) {
            phase = 'play';
          } else {
            firstFaceoffAnswer = value;
            team = 1 - team;
          }
        }
        if (phase === 'steal' || revealed.size === answers.length) {
          sound('correcta', 'victory');
          award(phase === 'steal' ? 1 - team : team);
        } else {
          sound('correcta');
        }
        break;
      case 'strike':
        if (!questionShown || !['waiting', 'faceoff', 'play'].includes(phase)) return false;
        sound('error');
        if (phase === 'faceoff') {
          team = 1 - team;
          if (firstFaceoffAnswer !== null) phase = 'play';
          break;
        }
        if (phase === 'waiting') break;
        strikes++;
        if (strikes === 3) {
          phase = 'steal';
        }
        break;
      case 'steal-failed':
        if (phase !== 'steal') return false;
        sound('error', 'victory');
        award(team);
        break;
      case 'skip-question':
      case 'next':
        if (action === 'next' ? phase !== 'scored' : ['lobby', 'scored', 'finished'].includes(phase)) return false;
        if (action === 'skip-question') {
          pool = 0;
          strikes = 0;
          cue = undefined;
        }
        if (index + 1 < rounds.length) {
          index++;
          startRound();
        } else {
          phase = 'finished';
        }
        break;
      case 'theme':
        if (value !== 'classic' && value !== 'christmas') return false;
        theme = value;
        break;
      case 'scores':
        if (!Array.isArray(value) || value.length !== 2 ||
          value.some(score => !Number.isSafeInteger(score) || score < 0 || score > 999999999)) {
          throw new Error('Escribe un puntaje entero de 0 a 999 999 999 para cada equipo.');
        }
        scores = [...value];
        break;
      case 'teams': {
        if (!Array.isArray(value) || value.length !== 2 ||
          value.some(name => typeof name !== 'string' || !name.trim() || name.trim().length > 32)) {
          throw new Error('Escribe un nombre de 1 a 32 caracteres para cada equipo.');
        }
        teams = value.map(name => name.trim());
        break;
      }
      case 'category': {
        if (phase !== 'lobby') return false;
        const preset = presets.find(entry => entry.id === value);
        if (!preset) return false;
        bank = preset.bank;
        rounds = preset.rounds;
        category = preset.id;
        break;
      }
      case 'bank':
        if (typeof value !== 'string') return false;
        rounds = parseBank(value);
        bank = value;
        category = 'custom';
        reset();
        break;
      case 'reset':
        reset();
        break;
      default:
        return false;
    }
    revision = randomUUID();
    return true;
  }

  function statusMessage() {
    switch (phase) {
      case 'lobby': return '';
      case 'faceoff':
        return firstFaceoffAnswer === null ? 'Duelo inicial · Turno de ' + teams[team] :
          teams[team] + ' tiene una oportunidad de dar una respuesta más popular';
      case 'play': return 'Turno de ' + teams[team];
      case 'steal': return teams[1 - team] + ' tiene una oportunidad de robar';
      case 'scored': return teams[roundWinner] + ' gana la ronda y suma ' + pool + ' puntos';
      case 'finished':
        return scores[0] === scores[1] ? 'La partida termina en empate' :
          teams[scores[0] > scores[1] ? 0 : 1] + ' gana la partida';
      default: return questionShown ? 'Esperando el resultado de la botonera' : 'Pregunta por revelar';
    }
  }

  function state(host = false) {
    const round = rounds[index];
    return {
      revision, scores, phase, strikes, pool, team, teams, theme, cue, roundWinner, message: statusMessage(),
      round: index + 1, roundId, total: rounds.length, questionShown, multiplier,
      question: phase !== 'lobby' && (host || questionShown) ? round.question : null,
      answers: phase === 'lobby' ? [] : round.answers.map((answer, i) => {
        const shown = revealed.has(i) || (phase === 'finished' && roundWinner !== null);
        return host || shown ? { ...answer, points: answer.points * multiplier, shown } : { shown };
      }),
      ...(host ? { bank, category, categoryOptions } : {})
    };
  }

  reset();
  return { apply, state };
}

module.exports = { createGame };
