import { defineConfig } from 'astro/config';

export default defineConfig({
  site: 'https://brucejinji.studio',
  base: '/',
  output: 'static',
  devToolbar: { enabled: false },
  security: {
    checkOrigin: false,
  },
});
