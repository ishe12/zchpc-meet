
import { createReadStream } from 'node:fs';
import { stat } from 'node:fs/promises';
import { createServer } from 'node:http';
import { extname, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../site/', import.meta.url));
const types = {
    '.css': 'text/css; charset=utf-8',
    '.html': 'text/html; charset=utf-8',
    '.ico': 'image/x-icon',
    '.jpg': 'image/jpeg',
    '.js': 'text/javascript; charset=utf-8',
    '.png': 'image/png'
};

createServer(async (request, response) => {
    try {
        if (request.method !== 'GET' && request.method !== 'HEAD') {
            response.writeHead(405, { Allow: 'GET, HEAD' }).end();
            return;
        }
        const pathname = decodeURIComponent(new URL(request.url, 'http://localhost').pathname);
        if (pathname === '/') {
            response.writeHead(302, { Location: '/landing/' }).end();
            return;
        }
        const filename = resolve(root, '.' + pathname + (pathname.endsWith('/') ? 'index.html' : ''));
        if (!filename.startsWith(resolve(root) + sep) || !types[extname(filename)]) {
            response.writeHead(404).end();
            return;
        }
        const entry = await stat(filename);
        if (!entry.isFile()) {
            response.writeHead(404).end();
            return;
        }
        response.writeHead(200, { 'Content-Type': types[extname(filename)], 'Content-Length': entry.size });
        if (request.method === 'HEAD') response.end();
        else createReadStream(filename).on('error', () => response.destroy()).pipe(response);
    } catch {
        response.writeHead(404).end();
    }
}).listen(4173, '127.0.0.1', () => console.log('ZMeet preview at http://127.0.0.1:4173/landing/'));
