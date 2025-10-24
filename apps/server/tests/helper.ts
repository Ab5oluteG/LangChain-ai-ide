import Fastify from 'fastify';
import websocket from '@fastify/websocket';
import cors from '@fastify/cors';
import { registerRoutes } from '../src/routes.js';

export async function buildApp() {
  const app = Fastify({ logger: false });
  
  await app.register(websocket);
  await app.register(cors, { origin: true });
  await registerRoutes(app);
  
  return app;
}