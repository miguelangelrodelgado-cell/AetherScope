import { defineConfig } from 'vite';

// Same defaults as before this file existed, plus one thing for `npm run
// dev`: /api/news is answered by the same handler that Vercel runs in
// production (api/news.js), so the news section works locally without the
// Vercel CLI. It does not change the production build.
export default defineConfig({
  plugins: [{
    name: 'geoclimate-news-dev-api',
    configureServer(server) {
      server.middlewares.use('/api/news', async (req, res) => {
        const { default: handler } = await import('./api/news.js');
        await handler(req, res);
      });
    }
  }]
});
