import Fastify from 'fastify';
import websocket from '@fastify/websocket';
import cors from '@fastify/cors';
import { registerRoutes } from './routes.js';
import { registerAiRoutes } from './ai/routes.js';
import { getDatabase } from './ai/db/database.js';

const app = Fastify({ logger: true });

// Initialize database on startup
getDatabase();

await app.register(websocket);
await app.register(cors, { origin: true });
await registerRoutes(app);
await registerAiRoutes(app);

const port = Number(process.env.PORT || 5174);
app.listen({ port, host: '127.0.0.1' }).catch((e) => {
  app.log.error(e);
  process.exit(1);
});
