import { readFileSync } from 'node:fs';
import { defineConfig } from 'vite';
import type { Plugin } from 'vite';
import { CITIES } from './src/cities.ts';
import { validateCollection } from './src/data.ts';
import { buildSeoFiles, STYLESHEET } from './scripts/seo-pages.ts';
import type { SeoDataset, SeoFile } from './scripts/seo-pages.ts';

function readSeoFiles(): SeoFile[] {
  const readJson = (name: string) => JSON.parse(readFileSync(new URL(`./public/data/${name}`, import.meta.url), 'utf8'));
  const datasets = CITIES.map((city): SeoDataset => {
    const collection: unknown = readJson(`${city.slug}.geojson`);
    validateCollection(collection, city);
    return { city, collection, metadata: readJson(`${city.slug}.meta.json`) };
  });
  const css = readFileSync(new URL('./scripts/seo-pages.css', import.meta.url), 'utf8');
  return [...buildSeoFiles(datasets), { fileName: STYLESHEET, source: css }];
}

/** Writes the static pages for search engines into the build, and serves them in development. */
function seoPages(): Plugin {
  return {
    name: 'barrios-colombia:seo-pages',
    generateBundle() {
      for (const file of readSeoFiles()) this.emitFile({ type: 'asset', fileName: file.fileName, source: file.source });
    },
    configureServer(server) {
      server.middlewares.use((request, response, next) => {
        const path = decodeURIComponent((request.url ?? '/').split('?')[0]).replace(/^\//, '');
        if (!CITIES.some(({ slug }) => path.startsWith(`${slug}/`)) && path !== 'sitemap.xml') return next();
        const wanted = path.endsWith('/') ? `${path}index.html` : path;
        const file = readSeoFiles().find(({ fileName }) => fileName === wanted);
        if (!file) return next();
        const type = wanted.endsWith('.css') ? 'text/css' : wanted.endsWith('.xml') ? 'application/xml' : 'text/html';
        response.setHeader('Content-Type', `${type}; charset=utf-8`);
        response.end(file.source);
      });
    },
  };
}

export default defineConfig({
  plugins: [seoPages()],
});
