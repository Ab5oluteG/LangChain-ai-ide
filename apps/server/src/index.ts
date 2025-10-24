import Fastify from 'fastify';
import websocket from '@fastify/websocket';
import cors from '@fastify/cors';
import { registerRoutes } from './routes.js';

const app = Fastify({ logger: true });

await app.register(websocket);
await app.register(cors, { origin: true });
await registerRoutes(app);

const port = Number(process.env.PORT || 5174);
app.listen({ port, host: '127.0.0.1' }).catch((e) => {
  app.log.error(e);
  process.exit(1);
});
