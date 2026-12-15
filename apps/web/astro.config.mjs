import { defineConfig } from 'astro/config';
import sitemap from '@astrojs/sitemap';

export default defineConfig({
  site: process.env['PUBLIC_SITE_URL'] ?? 'https://phamngochai.cv',
  output: 'static',
  integrations: [
    sitemap({
      filter: (page) => !page.includes('/overlay') && !page.includes('/admin'),
    }),
  ],
});
