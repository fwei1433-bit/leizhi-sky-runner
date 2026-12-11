import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';

const root = new URL('../', import.meta.url);
const contentTypes = {
  html: 'text/html; charset=utf-8',
  css: 'text/css; charset=utf-8',
  js: 'text/javascript; charset=utf-8',
  jpg: 'image/jpeg',
  webp: 'image/webp',
  m4a: 'audio/mp4',
  mp3: 'audio/mpeg',
  wav: 'audio/wav'
};

const server = createServer(async (request, response) => {
  if (!['GET', 'HEAD'].includes(request.method)) {
    response.writeHead(405, { Allow: 'GET, HEAD' }).end();
    return;
  }
  const pathname = new URL(request.url, 'http://127.0.0.1').pathname;
  const asset = pathname === '/' ? 'index.html' : pathname.slice(1);
  if (!/^(index\.html|styles\.css|src\/[a-z-]+\.js|assets\/(?:la-satellite\.jpg|flight-bgm\.m4a|crash-effect\.wav|music-(?:laser|missile|ram|carrier)\.(?:wav|m4a)|sky-(?:day|sunset|night)\.jpg|story-(?:mystery|zobayan|kobe)\.webp|elbow-sfx\/elbow-\d+\.mp3))$/.test(asset)) {
    response.writeHead(404).end();
    return;
  }

  try {
    const contents = await readFile(new URL(asset, root));
    const extension = asset.split('.').at(-1);
    response.writeHead(200, { 'Content-Type': contentTypes[extension], 'Cache-Control': 'no-cache' });
    response.end(request.method === 'HEAD' ? undefined : contents);
  } catch (error) {
    response.writeHead(error.code === 'ENOENT' ? 404 : 500).end();
  }
});

const port = Number(process.env.SKY_RUNNER_PORT ?? 8080);
server.on('error', error => {
  console.error('无法启动云海疾行。', error.message);
  process.exitCode = 1;
});
server.listen(port, '127.0.0.1', () => {
  console.log('云海疾行  http://127.0.0.1:' + server.address().port);
});
