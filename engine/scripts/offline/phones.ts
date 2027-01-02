/** Opt-in, isolated LAN drill. Only fictional locations, one incident per ticket per drill. */
import { createHmac } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import { isIPv4 } from 'node:net';
import { packet, type Button, type Desk } from './desk.ts';

export function servePhones(ip: string, folder: URL, phones: Button[], desk: Desk, second?: string) {
  const addresses = second === undefined ? [ip] : [ip, second];
  for (const addr of addresses) {
    if (!isIPv4(addr) || !/^(127\.|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(addr)) {
      throw Error('Specify the private IPv4 address of the isolated drill LAN.');
    }
  }
  if (second === ip) throw Error('The second drill address must be distinct.');
  const page = readFileSync(new URL('phone.html', import.meta.url));
  const codes = new Map<string,Button>();
  const cards = [second ? 'label,code,url,alternate_url' : 'label,code,url'];
  for (const phone of phones) {
    const code = createHmac('sha256', Buffer.from(phone.key,'hex')).update('phone-drill').digest('hex').slice(0,12);
    if (codes.has(code)) throw Error('Duplicate ticket');
    codes.set(code,phone);
    const links = addresses.map(addr => 'http://' + addr + ':8792/#' + code);
    cards.push([phone.label,code,...links].join(','));
  }
  writeFileSync(new URL('phone-cards.csv',folder),cards.join('\n')+'\n',{mode:0o600});
  // The two listeners share cases only. Keep Host and Origin scoped to the listener used.
  for (const addr of addresses) {
    createServer(respond).listen(8792,addr,()=>console.log('Resident drill http://' + addr + ':8792/ | Private tickets in phone-cards.csv'));
  }
  async function respond(req: IncomingMessage, res: ServerResponse) {
    const host = req.socket.localAddress + ':8792';
    res.setHeader('Cache-Control','no-store');
    res.setHeader('Referrer-Policy','no-referrer');
    res.setHeader('Content-Security-Policy',"default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'");
    if (req.headers.host !== host) return res.writeHead(403).end();
    if (req.method === 'GET' && req.url === '/') {
      return res.writeHead(200,{'Content-Type':'text/html; charset=utf-8'}).end(page);
    }
    if (req.method !== 'POST' || req.url !== '/case' || req.headers.origin !== 'http://' + host ||
        req.headers['content-type'] !== 'application/json') return res.writeHead(403).end();
    try {
      let body = '';
      for await (const part of req.setEncoding('utf8')) {
        body += part;
        if (body.length > 256) return res.writeHead(413).end();
      }
      const data = JSON.parse(body);
      const phone = codes.get(data?.code);
      if (!phone) return res.writeHead(403).end();
      // A GET or a status check can never initiate a case. One ticket maps to one fixed drill ID.
      if (data.action === 'send') {
        if (!desk.receive(packet(phone,1,0))) return res.writeHead(503).end();
      } else if (data.action !== 'check') return res.writeHead(400).end();
      if (Number.isInteger(data.echo) && data.echo >= 1 && data.echo <= 4) {
        desk.receive(packet(phone,1,128+data.echo));
      }
      const row = desk.list().find(r => r.label === phone.label);
      const state = row ? Number((row as Record<string,unknown>).state) : 0;
      return res.writeHead(200,{'Content-Type':'application/json'}).end(JSON.stringify({label:phone.label,state}));
    } catch (err) {
      return res.writeHead(err instanceof SyntaxError ? 400 : 503).end();
    }
  }
}
