import { defineConfig } from 'astro/config';

export default defineConfig({
  site: 'https://www.4thisagency.com',
  output: 'static',
  trailingSlash: 'never',
  compressHTML: true,
});
