const http = require('node:http');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const { createHash, timingSafeEqual } = require('node:crypto');
const { createGame } = require('./game');

const files = {
  '/': ['board.html', 'text/html; charset=utf-8'],
  '/anfitrion': ['host.html', 'text/html; charset=utf-8'],
  '/style.css': ['style.css', 'text/css; charset=utf-8'],
  '/sonido/card.mp3': ['sonido/card.mp3', 'audio/mpeg'],
  '/sonido/correcta.mp3': ['sonido/correcta.mp3', 'audio/mpeg'],
  '/sonido/error.mp3': ['sonido/error.mp3', 'audio/mpeg'],
  '/sonido/victory.mp3': ['sonido/victory.mp3', 'audio/mpeg'],
  '/app.js': ['app.js', 'text/javascript; charset=utf-8']
};
for (const file of Object.values(files)) file[0] = readFileSync(join(__dirname, 'public', file[0]));

function hash(value) {
  return createHash('sha256').update(value).digest();
}

function createServer(password, bank = readFileSync(join(__dirname, 'preguntas.txt'), 'utf8')) {
  if (!password || password.length < 12) throw new Error('Define HOST_PASSWORD con al menos 12 caracteres.');
  const credential = hash('Bearer ' + password);
  const game = createGame(bank);
  return http.createServer(async (req, res) => {
    const path = req.url.split('?')[0];
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'no-referrer');
    res.setHeader('Content-Security-Policy', "default-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'");
    const json = (status, value) => res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' }).end(JSON.stringify(value));
    if (req.method === 'GET') {
      if (Object.hasOwn(files, path)) {
        const [body, type] = files[path];
        return res.writeHead(200, { 'Content-Type': type }).end(body);
      }
      if (path === '/health') return json(200, { ok: true });
      if (path === '/api/board') return json(200, game.state());
    }
    if (path !== '/api/host') return json(404, { error: 'Ruta no encontrada.' });
    if (!timingSafeEqual(hash(req.headers.authorization ?? ''), credential)) {
      return json(401, { error: 'La clave del anfitrión es incorrecta.' });
    }
    if (req.method === 'GET') return json(200, game.state(true));
    if (req.method !== 'POST') return json(405, { error: 'Método no permitido.' });
    if (req.headers['content-type'] !== 'application/json') return json(415, { error: 'Se esperaba JSON.' });

    let body;
    try {
      const chunks = [];
      let bytes = 0;
      for await (const chunk of req.iterator({ destroyOnReturn: false })) {
        bytes += chunk.length;
        if (bytes > 131072) {
          res.setHeader('Connection', 'close');
          return json(413, { error: 'El banco excede el tamaño permitido.' });
        }
        chunks.push(chunk);
      }
      body = JSON.parse(Buffer.concat(chunks).toString('utf8'));
    } catch {
      return json(400, { error: 'La solicitud no es válida.' });
    }
    if (body?.revision !== game.state().revision) {
      return json(409, { error: 'La partida cambió. Revisa el tablero y vuelve a intentar.' });
    }
    try {
      if (!game.apply(body.action, body.value)) return json(422, { error: 'Ese movimiento no está disponible.' });
      return json(200, game.state(true));
    } catch (error) {
      return json(400, { error: error.message });
    }
  });
}

if (require.main === module) {
  const port = Number(process.env.PORT || 3000);
  createServer(process.env.HOST_PASSWORD).listen(port, '0.0.0.0', () => console.log('Escuchando en el puerto ' + port));
}

module.exports = { createServer };
