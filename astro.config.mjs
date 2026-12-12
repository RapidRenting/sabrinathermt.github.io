import { defineConfig } from 'astro/config';
import sitemap from '@astrojs/sitemap';
import { routePairs } from './src/data/site.ts';

const origin = 'https://sabrinathermt.com';
const localeOf = (path) => (path.startsWith('/fr/') ? 'fr-CA' : 'en-CA');

export default defineConfig({
  site: origin,
  output: 'static',
  trailingSlash: 'always',
  // The Fourth Avenue / Glebe location is closed. Its old URLs are indexed, so send them to Gladstone.
  redirects: {
    '/locations/glebe-fourth/': '/locations/centretown-gladstone/',
    '/fr/lieux/glebe-fourth/': '/fr/lieux/centre-ville-gladstone/',
  },
  build: {
    // Keep the shared site styles cacheable across both languages and all routes.
    inlineStylesheets: 'auto',
  },
  integrations: [
    sitemap({
      serialize(item) {
        const path = new URL(item.url).pathname;
        const alternate = routePairs[path];
        if (alternate) {
          item.links = [path, alternate].map((pagePath) => ({
            url: new URL(pagePath, origin).href,
            lang: localeOf(pagePath),
          }));
        }
        return item;
      },
    }),
  ],
});
