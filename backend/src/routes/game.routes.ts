import type { FastifyPluginAsync } from 'fastify';
import { extractBearerUser } from '../services/auth.service.js';
import {
  attachSocketToRoom,
  createGameRoom,
  listAvailableDecks,
  listPublicRooms,
  type GameMode,
} from '../services/game-room.service.js';

export const gameRoutes: FastifyPluginAsync = async (app) => {
  app.get('/games/decks', async (req, reply) => {
    const user = extractBearerUser(req.headers.authorization);
    const decks = await listAvailableDecks(user?.id);
    return reply.send({ decks });
  });

  app.get('/games/rooms', async (_req, reply) => {
    return reply.send({ rooms: listPublicRooms() });
  });

  app.post('/games/rooms', async (req, reply) => {
    const user = extractBearerUser(req.headers.authorization);
    const body = (req.body ?? {}) as {
      name?: string;
      isPrivate?: boolean;
      mode?: GameMode;
      deckIds?: string[];
      scoreLimit?: number;
      answerTimeSec?: number;
      delaySec?: number;
    };
    const room = await createGameRoom(body, user?.id);
    return reply.status(201).send({ room });
  });

  app.get('/games/ws/:roomCode', { websocket: true }, (socket, req) => {
    const params = req.params as { roomCode?: string };
    const query = req.query as { name?: string; userId?: string };
    attachSocketToRoom(params.roomCode ?? '', socket, query.name ?? 'Người chơi', query.userId);
  });
};
