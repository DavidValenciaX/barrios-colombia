import assert from 'node:assert/strict';
import { test, vi } from 'vitest';
import config from '../../vite.config.ts';
import { STYLESHEET } from '../../scripts/seo-pages.ts';

type Handler = (request: { url?: string }, response: { setHeader: (...header: string[]) => void; end: (body: string) => void }, next: () => void) => void;

const plugin = config.plugins![0] as unknown as {
  generateBundle(this: { emitFile: (file: { fileName: string; source: string }) => void }): void;
  configureServer(server: { middlewares: { use: (handler: Handler) => void } }): void;
};

test('the build emits the static pages, their stylesheet and the sitemap', () => {
  const emitFile = vi.fn();
  plugin.generateBundle.call({ emitFile });
  const names = emitFile.mock.calls.map(([file]) => file.fileName);
  for (const name of ['neiva/index.html', 'neiva/el-penon/index.html', 'bogota/index.html', 'cali/index.html', 'medellin/index.html', 'barranquilla/index.html', 'cartagena/index.html', 'bucaramanga/index.html', 'pereira/index.html', 'ibague/index.html', 'manizales/index.html', '404.html', 'sitemap.xml', STYLESHEET]) {
    assert.ok(names.includes(name), name);
  }
  assert.equal(new Set(names).size, names.length);
});

test('the development server answers static pages and leaves other paths to Vite', () => {
  let handler!: Handler;
  plugin.configureServer({ middlewares: { use: (h) => { handler = h; } } });
  const get = (url?: string) => {
    const response = { setHeader: vi.fn(), end: vi.fn() };
    const next = vi.fn();
    handler({ url }, response, next);
    return { type: response.setHeader.mock.lastCall?.[1], body: response.end.mock.lastCall?.[0], passed: next.mock.calls.length === 1 };
  };
  const page = get('/neiva/el-penon/?utm_source=test');
  assert.equal(page.type, 'text/html; charset=utf-8');
  assert.match(page.body, /<h1>El Peñon<\/h1>/);
  assert.match(get('/bogota/').body, /<h1>Barrios de Bogotá por localidad<\/h1>/);
  assert.equal(get('/sitemap.xml').type, 'application/xml; charset=utf-8');
  assert.equal(get(`/${STYLESHEET}`).type, 'text/css; charset=utf-8');
  for (const url of ['/', undefined, '/src/main.ts', '/neiva/no-existe/']) {
    assert.deepEqual(get(url), { type: undefined, body: undefined, passed: true }, url);
  }
});
