import type { FastifyPluginAsync } from 'fastify';
import { z } from 'zod';
import { getKanjiCnnStatus } from '../services/kanji-cnn.service.js';
import { recognizeKanji } from '../services/kanji.service.js';

const recognizeSchema = z
  .object({
    strokes: z.array(z.array(z.array(z.number()))).optional(),
    imageBase64: z.string().min(10).optional(),
    mode: z.enum(['hybrid', 'cnn', 'strokes']).default('hybrid'),
    canvasSize: z.number().int().min(64).max(1024).default(280),
    canvasWidth: z.number().int().min(64).max(1600).optional(),
    canvasHeight: z.number().int().min(64).max(1600).optional(),
    isUpload: z.boolean().default(false),
    autoSegment: z.boolean().default(true),
  })
  .refine(
    (data) =>
      (Array.isArray(data.strokes) && data.strokes.length > 0) ||
      (typeof data.imageBase64 === 'string' && data.imageBase64.trim().length > 0),
    {
      message: 'Cần cung cấp strokes hoặc imageBase64 để nhận diện Kanji.',
    },
  );

export const kanjiRoutes: FastifyPluginAsync = async (app) => {
  app.get('/kanji/model-status', async (_req, reply) => {
    const status = await getKanjiCnnStatus();
    return reply.send(status);
  });

  app.post(
    '/kanji/recognize',
    { bodyLimit: 8 * 1024 * 1024 },
    async (req, reply) => {
      const parsed = recognizeSchema.parse(req.body ?? {});
      const result = await recognizeKanji(parsed);
      return reply.send(result);
    },
  );
};
