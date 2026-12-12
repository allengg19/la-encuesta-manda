const { randomUUID } = require('node:crypto');

const teams = ['Equipo A', 'Equipo B'];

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
  let revision, index, scores, team, phase, strikes, pool, revealed, message;

  function startRound() {
    team = null;
    phase = 'waiting';
    strikes = 0;
    pool = 0;
    revealed = new Set();
    message = 'Esperando el resultado de la botonera';
  }

  function reset() {
    scores = [0, 0];
    index = 0;
    revision = randomUUID();
    startRound();
  }

  function award(winner) {
    scores[winner] += pool;
    phase = 'scored';
    message = teams[winner] + ' gana la ronda y suma ' + pool + ' puntos';
  }

  function apply(action, value) {
    const answers = rounds[index].answers;
    switch (action) {
      case 'team':
        if ((value !== 0 && value !== 1) ||
          (phase !== 'waiting' && !(phase === 'play' && !strikes && !revealed.size))) return false;
        team = value;
        phase = 'play';
        message = 'Turno de ' + teams[team];
        break;
      case 'reveal':
        if (!Number.isInteger(value) || !answers[value] || revealed.has(value) || phase === 'waiting' || phase === 'finished') return false;
        revealed.add(value);
        if (phase === 'scored') break;
        pool += answers[value].points;
        if (phase === 'steal') award(1 - team);
        else if (revealed.size === answers.length) award(team);
        break;
      case 'strike':
        if (phase !== 'play') return false;
        strikes++;
        if (strikes === 3) {
          phase = 'steal';
          message = teams[1 - team] + ' tiene una oportunidad de robar';
        }
        break;
      case 'steal-failed':
        if (phase !== 'steal') return false;
        award(team);
        break;
      case 'next':
        if (phase !== 'scored') return false;
        if (index + 1 < rounds.length) {
          index++;
          startRound();
        } else {
          phase = 'finished';
          message = scores[0] === scores[1] ? 'La partida termina en empate' :
            teams[scores[0] > scores[1] ? 0 : 1] + ' gana la partida';
        }
        break;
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

  function state(host = false) {
    const round = rounds[index];
    return {
      revision, scores, phase, strikes, pool, message, team,
      round: index + 1, total: rounds.length, question: round.question,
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
