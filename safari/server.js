// Hands out the files in `site/`, for the tests only. The map library comes from
// npm instead of the internet. Its copy there is packed differently, so the page's
// fingerprint of the usual one is taken out.
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname } from 'node:path';

const SITE = new URL('../site/', import.meta.url);
const LIBRARY = new URL('../node_modules/leaflet/dist/', import.meta.url);
const TYPES = { '.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.png': 'image/png', '.woff2': 'font/woff2' };

createServer(async (request, response) => {
  const { pathname } = new URL(request.url, 'http://localhost');
  const file = pathname.startsWith('/library/') ? new URL(pathname.replace('/library/', './'), LIBRARY) : new URL(pathname === '/' ? 'index.html' : `.${pathname}`, SITE);
  try {
    let body = await readFile(file);
    if (file.pathname.endsWith('.html')) {
      body = String(body).replaceAll(/https:\/\/cdnjs[^"]*\/leaflet\.min\./g, 'library/leaflet.').replaceAll(/ integrity="[^"]*"/g, '');
    }
    response.writeHead(200, { 'content-type': TYPES[extname(file.pathname)] ?? 'application/octet-stream' }).end(body);
  } catch {
    response.writeHead(404).end();
  }
}).listen(Number(process.argv[2]), 'localhost');
