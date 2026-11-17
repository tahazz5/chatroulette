import { createServer } from 'node:http';
import { randomBytes, randomInt, randomUUID, scrypt, timingSafeEqual } from 'node:crypto';
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { promisify } from 'node:util';
import process from 'node:process';
import { WebSocketServer, WebSocket } from 'ws';

const directory = process.env.DATA_DIR || 'server/data';
const database = join(directory, 'users.json');
await mkdir(directory, { recursive: true });
const users = await readFile(database, 'utf8').then(JSON.parse).catch(error => {
  if (error.code === 'ENOENT') return [];
  throw error;
});
const deriveKey = promisify(scrypt);
const sessions = new Map();
let writes = Promise.resolve();

function saveUser(user, existing) {
  const write = writes.then(async () => {
    if (!existing && users.some(entry => entry.email === user.email)) return false;
    const updated = existing
      ? users.map(entry => entry.id === user.id ? user : entry)
      : [...users, user];
    await writeFile(database + '.tmp', JSON.stringify(updated), { mode: 0o600 });
    await rename(database + '.tmp', database);
    users.splice(0, users.length, ...updated);
    return true;
  });
  writes = write.catch(() => {});
  return write;
}

function profile({ id, email, name, createdAt }) {
  return { id, email, name, createdAt };
}

function issueSession(user) {
  const token = randomBytes(32).toString('hex');
  sessions.set(token, { userId: user.id, expires: Date.now() + 86400000 });
  return { token, user: profile(user) };
}

async function readBody(req) {
  let size = 0;
  const chunks = [];
  for await (const chunk of req) {
    size += chunk.length;
    if (size > 8192) throw new Error('Requête trop volumineuse.');
    chunks.push(chunk);
  }
  const data = JSON.parse(chunks.length ? Buffer.concat(chunks).toString() : '{}');
  if (!data || typeof data !== 'object' || Array.isArray(data)) throw new Error('Requête invalide.');
  return data;
}

function sessionFor(token) {
  const session = sessions.get(token);
  return session?.expires > Date.now() ? session : null;
}

const server = createServer(async (req, res) => {
  const send = (status, data) => {
    res.writeHead(status, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
    res.end(JSON.stringify(data));
  };
  const route = req.method + ' ' + req.url;
  try {
    if (route === 'POST /api/auth/register' || route === 'POST /api/auth/login') {
      const body = await readBody(req).catch(() => null);
      const email = typeof body?.email === 'string' ? body.email.trim().toLowerCase() : '';
      const password = body?.password;
      if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ||
          typeof password !== 'string' || password.length > 128) {
        return send(400, { message: 'Email ou mot de passe invalide.' });
      }

      if (route.endsWith('/register')) {
        if (password.length < 6) {
          return send(400, { message: 'Choisis un mot de passe d’au moins 6 caractères.' });
        }
        const salt = randomBytes(16).toString('hex');
        const hash = (await deriveKey(password, salt, 64)).toString('hex');
        const name = typeof body.name === 'string' ? body.name.trim().slice(0, 80) : '';
        const user = { id: randomUUID(), name: name || email.split('@')[0].slice(0, 80),
          email, salt, hash, createdAt: new Date().toISOString() };
        if (!await saveUser(user)) return send(409, { message: 'Cet email est déjà utilisé.' });
        return send(201, issueSession(user));
      }

      const user = users.find(entry => entry.email === email);
      const hash = await deriveKey(password, user?.salt || 'unused-account-salt', 64);
      if (!user || !timingSafeEqual(hash, Buffer.from(user.hash, 'hex'))) {
        return send(401, { message: 'Email ou mot de passe incorrect.' });
      }
      return send(200, issueSession(user));
    }

    const token = req.headers.authorization?.match(/^Bearer (.+)$/i)?.[1];
    const session = sessionFor(token);
    const user = session && users.find(entry => entry.id === session.userId);
    if (!user) return send(401, { message: 'Connecte-toi pour continuer.' });

    if (route === 'GET /api/users/profile') return send(200, { user: profile(user) });
    if (route === 'PUT /api/users/profile') {
      const body = await readBody(req).catch(() => null);
      const name = typeof body?.name === 'string' ? body.name.trim() : '';
      if (!name || name.length > 80) return send(400, { message: 'Nom invalide.' });
      const updated = { ...user, name };
      await saveUser(updated, true);
      return send(200, { user: profile(updated) });
    }
    if (route === 'POST /api/auth/logout') {
      sessions.delete(token);
      for (const client of sockets.clients) {
        if (client.token === token) client.close(1008, 'Session fermée');
      }
      return send(200, {});
    }
    return send(404, { message: 'Route inconnue.' });
  } catch (error) {
    console.error(error);
    if (!res.headersSent) send(500, { message: 'Erreur du serveur.' });
  }
});

const sockets = new WebSocketServer({ server, path: '/signal', maxPayload: 65536 });
const waiting = new Set();

function send(client, message) {
  if (client.readyState === WebSocket.OPEN) client.send(JSON.stringify(message));
}

function leave(client) {
  waiting.delete(client);
  const partner = client.partner;
  client.partner = null;
  client.match = null;
  if (partner) {
    client.previousPartner = partner.userId;
    partner.previousPartner = client.userId;
    partner.partner = null;
    partner.match = null;
    send(partner, { type: 'ended' });
  }
}

function search(client) {
  if (client.partner || waiting.has(client)) return;
  const candidates = [...waiting].filter(other => other.userId !== client.userId &&
    other.userId !== client.previousPartner && other.previousPartner !== client.userId &&
    other.readyState === WebSocket.OPEN && sessionFor(other.token));
  if (!candidates.length) {
    waiting.add(client);
    send(client, { type: 'waiting' });
    return;
  }
  const partner = candidates[randomInt(candidates.length)];
  waiting.delete(partner);
  const match = randomUUID();
  client.partner = partner;
  partner.partner = client;
  client.match = match;
  partner.match = match;
  send(partner, { type: 'matched', match, initiator: false });
  send(client, { type: 'matched', match, initiator: true });
}

sockets.on('connection', client => {
  const authTimeout = setTimeout(() => client.close(1008, 'Session requise'), 5000);
  client.alive = true;
  client.on('pong', () => { client.alive = true; });
  client.on('error', () => client.terminate());
  client.on('close', () => {
    clearTimeout(authTimeout);
    leave(client);
  });
  client.on('message', raw => {
    let message;
    try { message = JSON.parse(raw.toString()); } catch { return; }
    if (!message || typeof message !== 'object') return;
    if (!client.token) {
      const session = message.type === 'auth' && sessionFor(message.token);
      if (!session) return client.close(1008, 'Session invalide');
      clearTimeout(authTimeout);
      client.token = message.token;
      client.userId = session.userId;
      send(client, { type: 'ready' });
      return;
    }
    if (!sessionFor(client.token)) return client.close(1008, 'Session expirée');
    if (message.type === 'search') search(client);
    if (message.type === 'leave') leave(client);
    if (message.type === 'next') {
      leave(client);
      search(client);
    }
    if (message.type === 'signal' && client.partner && client.match === message.match) {
      send(client.partner, { type: 'signal', match: client.match, signal: message.signal });
    }
  });
});

setInterval(() => {
  for (const client of sockets.clients) {
    if (!client.alive || (client.token && !sessionFor(client.token))) {
      client.terminate();
    } else {
      client.alive = false;
      client.ping();
    }
  }
  for (const [token, session] of sessions) {
    if (session.expires <= Date.now()) sessions.delete(token);
  }
}, 30000).unref();

server.listen(Number(process.env.PORT || 3001), process.env.HOST || '127.0.0.1', () => {
  console.log('API ChatRoulette prête.');
});
