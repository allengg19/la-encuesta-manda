const { randomUUID } = require('node:crypto');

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
  let rounds = parseBank(bank);
  let teams = ['Equipo A', 'Equipo B'];
  let theme = 'classic';
  let revision, index, scores, team, phase, strikes, pool, revealed, roundWinner, cue, roundId, questionShown;

  function startRound() {
    roundId = randomUUID();
    questionShown = false;
    team = null;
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
      case 'show-question':
        if (questionShown || phase !== 'waiting') return false;
        questionShown = true;
        break;
      case 'team':
        if (!questionShown) return false;
        if ((value !== 0 && value !== 1) ||
          (phase !== 'waiting' && !(phase === 'play' && !strikes && !revealed.size))) return false;
        team = value;
        phase = 'play';
        break;
      case 'reveal':
        if (!Number.isInteger(value) || !answers[value] || revealed.has(value) || phase === 'waiting' || phase === 'finished') return false;
        revealed.add(value);
        if (revealed.size === answers.length) sound('correcta', 'victory');
        else sound(phase === 'steal' ? 'victory' : 'correcta');
        if (phase === 'scored') break;
        pool += answers[value].points;
        if (phase === 'steal') award(1 - team);
        else if (revealed.size === answers.length) award(team);
        break;
      case 'strike':
        if (phase !== 'play') return false;
        strikes++;
        sound('error');
        if (strikes === 3) {
          phase = 'steal';
        }
        break;
      case 'steal-failed':
        if (phase !== 'steal') return false;
        sound('victory');
        award(team);
        break;
      case 'next':
        if (phase !== 'scored') return false;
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
      case 'teams': {
        if (!Array.isArray(value) || value.length !== 2 ||
          value.some(name => typeof name !== 'string' || !name.trim() || name.trim().length > 32)) {
          throw new Error('Escribe un nombre de 1 a 32 caracteres para cada equipo.');
        }
        teams = value.map(name => name.trim());
        break;
      }
      case 'bank':
        if (typeof value !== 'string') return false;
        rounds = parseBank(value);
        bank = value;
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
      round: index + 1, roundId, total: rounds.length, questionShown,
      question: host || questionShown ? round.question : null,
      answers: round.answers.map((answer, i) => {
        const shown = revealed.has(i) || phase === 'finished';
        return host || shown ? { ...answer, shown } : { shown };
      }),
      ...(host ? { bank } : {})
    };
  }

  reset();
  return { apply, state };
}

module.exports = { createGame };
