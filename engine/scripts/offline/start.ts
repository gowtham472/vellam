import { randomBytes, randomInt } from 'node:crypto';
import { createSocket } from 'node:dgram';
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { isIPv4 } from 'node:net';
import { pathToFileURL, fileURLToPath } from 'node:url';
import { Desk, type Button } from './desk.ts';

const phones = process.argv[2] === '--phones';
if (phones && process.argv.length > 4 && (process.argv.length !== 6 || process.argv[4] !== '--also')) {
  throw new Error('Usage: --phones [private-IPv4 [--also second-private-IPv4]]');
}
const bind = phones ? '127.0.0.1' : process.argv[2] ?? '127.0.0.1';
const host = '127.0.0.1:8790';
if (!isIPv4(bind) || !/^(127\.|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(bind)) {
  throw new Error('Use a loopback or private IPv4 address on the isolated drill LAN.');
}
const folder = process.env['VELLAM_DRILL_DIR']
  ? pathToFileURL(process.env['VELLAM_DRILL_DIR'] + '/')
  : new URL('../../../gateway/drill/local/', import.meta.url);
mkdirSync(folder, { recursive: true, mode: 0o700 });
function register(name: string): Button {
  const file = new URL(name + '.json', folder);
  if (!existsSync(file)) {
    const button = { id: randomInt(1, 2**32), key: randomBytes(32).toString('hex'), label: name };
    writeFileSync(file, JSON.stringify(button), { mode: 0o600, flag: 'wx' });
  }
  return JSON.parse(readFileSync(file, 'utf8')) as Button;
}

// These registrations are opt-in. Never invent a replacement key for a missing house.
function readHomes(): Button[] {
  const directory = new URL('homes/', folder);
  if (!existsSync(directory)) return [];
  return readdirSync(directory).sort().filter(name => name.endsWith('.json')).map(name => {
    if (!/^H0(0[1-9]|[1-4]\d|50)\.json$/.test(name)) throw new Error('Unexpected drill house file');
    const home = JSON.parse(readFileSync(new URL(name, directory), 'utf8')) as Button;
    if (name !== home.label + '.json') throw new Error('Drill house label mismatch');
    return home;
  });
}

const html = readFileSync(new URL('console.html', import.meta.url));
const homes = readHomes();
const mobile = phones ? Array.from({length: 50}, (_, i) => register('Phone-H' + String(i+1).padStart(3,'0'))) : [];
const desk = new Desk(fileURLToPath(new URL('ward.db', folder)), [
  register('bench'), register('button'), register('lora'), ...homes, ...mobile,
]);
if (phones) {
  const { servePhones } = await import('./phones.ts');
  servePhones(process.argv[3] ?? '127.0.0.1', folder, mobile, desk, process.argv[5]);
}
const radio = createSocket('udp4');
radio.on('message', (message, from) => {
  try {
    const reply = desk.receive(message);
    if (reply) radio.send(reply, from.port, from.address, err => {
      if (err) console.error('Reply failed. Awaiting retry.', err.message);
    });
  } catch (error) {
    console.error('Local storage failed. Withholding receipt.', error);
  }
});

const consoleServer = createServer(async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('Content-Security-Policy', "default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; connect-src 'self'; frame-ancestors 'none'; form-action 'none'; base-uri 'none'");
  res.setHeader('X-Content-Type-Options', 'nosniff');
  if (req.headers.host !== host) return res.writeHead(403).end();
  try {
    if (req.method === 'GET' && req.url === '/') {
      return res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' }).end(html);
    }
    if (req.method === 'GET' && req.url === '/calls') {
      return res.writeHead(200, { 'Content-Type': 'application/json' }).end(JSON.stringify(desk.list()));
    }
    if (req.method === 'POST' && req.url === '/act') {
      if (req.headers.origin !== 'http://' + host || req.headers['content-type'] !== 'application/json') {
        return res.writeHead(403).end();
      }
      let body = '';
      for await (const part of req.setEncoding('utf8')) {
        body += part;
        if (body.length > 2048) return res.writeHead(413).end();
      }
      const data = JSON.parse(body);
      return res.writeHead(data && desk.act(data) ? 204 : 409).end();
    }
    return res.writeHead(404).end();
  } catch (error) {
    if (error instanceof RangeError || error instanceof SyntaxError) return res.writeHead(400).end();
    console.error('Desk action failed', error);
    return res.writeHead(500).end();
  }
});

radio.bind(8791, bind, () => {
  consoleServer.listen(8790, '127.0.0.1', () => {
    console.log('DRILL ONLY | Ward screen http://' + host + ' | Button UDP ' + bind + ':8791 | Numbered homes ' + homes.length);
  });
});
