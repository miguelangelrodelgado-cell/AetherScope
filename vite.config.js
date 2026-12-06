import { defineConfig } from 'vite';

// Same defaults as before this file existed, plus two things for `npm run
// dev`: /api/news and /api/nex-annual are answered by the same handlers that
// Vercel runs in production (api/news.js, api/nex-annual.js), so the news
// section and the NASA annual summaries work locally without the Vercel CLI.
// It does not change the production build.
export default defineConfig({
  plugins: [{
    name: 'geoclimate-news-dev-api',
    configureServer(server) {
      server.middlewares.use('/api/news', async (req, res) => {
        const { default: handler } = await import('./api/news.js');
        await handler(req, res);
      });
      server.middlewares.use('/api/nex-annual', async (req, res) => {
        const { default: handler } = await import('./api/nex-annual.js');
        // Connect strips the mount path: rebuild the query from the original URL.
        req.query = Object.fromEntries(new URL(req.originalUrl || req.url, 'http://localhost').searchParams);
        await handler(req, res);
      });
    }
  }]
});
