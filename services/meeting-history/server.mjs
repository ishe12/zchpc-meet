import { createServer } from 'node:http';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const DATA_DIR = join(__dirname, 'data');
const DATA_FILE = join(DATA_DIR, 'meetings.json');
const HOST = process.env.HOST || '127.0.0.1';
const PORT = Number(process.env.PORT || 8787);
const MAX_MEETINGS = 50;

async function ensureStore() {
  await mkdir(DATA_DIR, { recursive: true });

  try {
    await readFile(DATA_FILE, 'utf8');
  } catch {
    await writeFile(DATA_FILE, JSON.stringify({ meetings: [] }, null, 2));
  }
}

async function readStore() {
  await ensureStore();
  const raw = await readFile(DATA_FILE, 'utf8');

  try {
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed.meetings)) {
      return { meetings: [] };
    }

    return parsed;
  } catch {
    return { meetings: [] };
  }
}

async function writeStore(store) {
  await writeFile(DATA_FILE, JSON.stringify(store, null, 2));
}

function sendJson(response, statusCode, payload) {
  response.writeHead(statusCode, {
    'Access-Control-Allow-Headers': 'Content-Type',
    'Access-Control-Allow-Methods': 'GET,POST,OPTIONS',
    'Access-Control-Allow-Origin': '*',
    'Content-Type': 'application/json',
  });
  response.end(JSON.stringify(payload));
}

function normalizeRoom(room) {
  return String(room || '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9-_]/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '');
}

function mergeMeeting(existing, nextEntry) {
  return {
    createdAt: existing?.createdAt || nextEntry.joinedAt,
    hits: (existing?.hits || 0) + 1,
    joinedAt: nextEntry.joinedAt,
    lastSeenAt: nextEntry.joinedAt,
    room: nextEntry.room,
    source: nextEntry.source,
    title: nextEntry.title || existing?.title || nextEntry.room,
  };
}

const server = createServer(async (request, response) => {
  const url = new URL(request.url || '/', `http://${request.headers.host || 'localhost'}`);

  if (request.method === 'OPTIONS') {
    response.writeHead(204, {
      'Access-Control-Allow-Headers': 'Content-Type',
      'Access-Control-Allow-Methods': 'GET,POST,OPTIONS',
      'Access-Control-Allow-Origin': '*',
    });
    response.end();
    return;
  }

  if (request.method === 'GET' && url.pathname === '/health') {
    sendJson(response, 200, { ok: true });
    return;
  }

  if (request.method === 'GET' && url.pathname === '/recent-meetings') {
    const store = await readStore();
    const limit = Math.min(Number(url.searchParams.get('limit') || 6), MAX_MEETINGS);
    const meetings = [...store.meetings]
      .sort((left, right) => new Date(right.lastSeenAt).getTime() - new Date(left.lastSeenAt).getTime())
      .slice(0, limit);

    sendJson(response, 200, { meetings });
    return;
  }

  if (request.method === 'POST' && url.pathname === '/recent-meetings/track') {
    let body = '';

    request.on('data', (chunk) => {
      body += chunk;
    });

    request.on('end', async () => {
      try {
        const payload = JSON.parse(body || '{}');
        const room = normalizeRoom(payload.room);

        if (!room) {
          sendJson(response, 400, { error: 'room is required' });
          return;
        }

        const joinedAt = payload.joinedAt && !Number.isNaN(new Date(payload.joinedAt).getTime())
          ? payload.joinedAt
          : new Date().toISOString();

        const store = await readStore();
        const existing = store.meetings.find((entry) => entry.room === room);
        const merged = mergeMeeting(existing, {
          joinedAt,
          room,
          source: payload.source || 'landing-page',
          title: payload.title,
        });

        const nextMeetings = store.meetings.filter((entry) => entry.room !== room);
        nextMeetings.unshift(merged);
        store.meetings = nextMeetings.slice(0, MAX_MEETINGS);

        await writeStore(store);
        sendJson(response, 200, { meeting: merged, ok: true });
      } catch (error) {
        sendJson(response, 400, { error: error instanceof Error ? error.message : 'invalid payload' });
      }
    });

    return;
  }

  sendJson(response, 404, { error: 'not found' });
});

await ensureStore();

server.listen(PORT, HOST, () => {
  console.log(`zchpc-meeting-history listening on http://${HOST}:${PORT}`);
});
