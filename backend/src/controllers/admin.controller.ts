import type { FastifyReply, FastifyRequest } from 'fastify';
import { z } from 'zod';
import {
  addAdminFlashcardCard,
  bulkAddAdminFlashcardCards,
  createAdminFlashcardDeck,
  deleteAdminFlashcardCard,
  deleteAdminFlashcardDeck,
  getAdminFlashcardDeckDetail,
  listAdminFlashcardDecks,
  updateAdminFlashcardCard,
  updateAdminFlashcardDeck,
} from '../services/flashcard-deck.service.js';
import {
  createManualOrder,
  getAdminOverview,
  getAdminUserSubscriptionDetail,
  listAdminSubscriptions,
  listAdminUsers,
  listPaymentOrders,
  updatePaymentOrderStatus,
  updateUserBan,
  updateUserRole,
} from '../services/admin.service.js';
import {
  createAdminGrammarBlitzQuestion,
  createAdminGrammarPoint,
  createAdminGrammarStarQuestion,
  deleteAdminGrammarBlitzQuestion,
  deleteAdminGrammarPoint,
  deleteAdminGrammarStarQuestion,
  listAdminGrammarBlitzQuestions,
  listAdminGrammarPoints,
  listAdminGrammarStarQuestions,
  updateAdminGrammarBlitzQuestion,
  updateAdminGrammarPoint,
  updateAdminGrammarStarQuestion,
} from '../services/grammar.service.js';
import {
  createAdminShadowingVideo,
  deleteAdminShadowingVideo,
  listAdminShadowingVideos,
  updateAdminShadowingVideo,
} from '../services/shadowing.service.js';
import {
  addLessonItem,
  addLessonMaterialLink,
  bulkAddLessonItems,
  createLesson,
  deleteLesson,
  deleteLessonItem,
  deleteLessonMaterial,
  getAdminLessonDetail,
  listAdminLessons,
  updateLesson,
  updateLessonItem,
  uploadLessonMaterialFile,
} from '../services/lesson.service.js';
import {
  adminAdjustUserKs,
  adminResetPlanDefinition,
  adminSetUserSubscription,
  adminUpdatePlanDefinition,
  getPlanCatalogSnapshot,
} from '../services/membership.service.js';
import { requireAdminUser } from '../utils/admin-guard.js';
import {
  adminAdjustPointsSchema,
  adminCreateOrderSchema,
  adminOrdersQuerySchema,
  adminOverviewQuerySchema,
  adminPlanTierParamSchema,
  adminSetSubscriptionSchema,
  adminSubscriptionsQuerySchema,
  adminUpdateOrderSchema,
  adminUpdatePlanSchema,
  adminUpdateUserBanSchema,
  adminUpdateUserRoleSchema,
  adminUsersQuerySchema,
} from '../validators/admin.js';
import {
  adminBlitzQuerySchema,
  adminGrammarQuerySchema,
  createGrammarBlitzSchema,
  createGrammarPointSchema,
  createGrammarStarSchema,
  updateGrammarBlitzSchema,
  updateGrammarPointSchema,
  updateGrammarStarSchema,
} from '../validators/grammar.js';
import {
  adminShadowingListQuerySchema,
  createAdminShadowingSchema,
  updateAdminShadowingSchema,
} from '../validators/shadowing.js';
import {
  addLessonMaterialLinkSchema,
  adminLessonsQuerySchema,
  bulkLessonItemsSchema,
  createLessonItemSchema,
  createLessonSchema,
  updateLessonItemSchema,
  updateLessonSchema,
  uploadLessonMaterialFileSchema,
} from '../validators/lesson.js';

export async function handleAdminOverview(req: FastifyRequest, reply: FastifyReply) {
  const admin = await requireAdminUser(req, reply);
  if (!admin) return;
  const parsed = adminOverviewQuerySchema.parse(req.query ?? {});
  const data = await getAdminOverview(parsed);
  return reply.send(data);
}

export async function handleAdminListOrders(req: FastifyRequest, reply: FastifyReply) {
  const admin = await requireAdminUser(req, reply);
  if (!admin) return;
  const parsed = adminOrdersQuerySchema.parse(req.query ?? {});
  const data = await listPaymentOrders(parsed);
  return reply.send(data);
}

export async function handleAdminCreateOrder(req: FastifyRequest, reply: FastifyReply) {
  const admin = await requireAdminUser(req, reply);
  if (!admin) return;
  const parsed = adminCreateOrderSchema.parse(req.body ?? {});
  const result = await createManualOrder(admin.id, parsed);
  return reply.status(201).send(result);
}

export async function handleAdminUpdateOrder(req: FastifyRequest, reply: FastifyReply) {
  const admin = await requireAdminUser(req, reply);
  if (!admin) return;
  const { id } = req.params as { id: string };
  const parsed = adminUpdateOrderSchema.parse(req.body ?? {});
  const result = await updatePaymentOrderStatus(admin.id, id, parsed);
  return reply.send(result);
}

export async function handleAdminListSubscriptions(req: FastifyRequest, reply: FastifyReply) {
  const admin = await requireAdminUser(req, reply);
  if (!admin) return;
  const parsed = adminSubscriptionsQuerySchema.parse(req.query ?? {});
  const data = await listAdminSubscriptions(parsed);
  return reply.send(data);
}

export async function handleAdminGetSubscriptionDetail(req: FastifyRequest, reply: FastifyReply) {
  const admin = await requireAdminUser(req, reply);
  if (!admin) return;
  const { userId } = req.params as { userId: string };
  const data = await getAdminUserSubscriptionDetail(userId);
  return reply.send(data);
}

export async function handleAdminListPlans(req: FastifyRequest, reply: FastifyReply) {
  const admin = await requireAdminUser(req, reply);
  if (!admin) return;
  const data = await getPlanCatalogSnapshot();
  return reply.send(data);
}

export async function handleAdminUpdatePlan(req: FastifyRequest, reply: FastifyReply) {
  const admin = await requireAdminUser(req, reply);
  if (!admin) return;
  const { tier: rawTier } = req.params as { tier: string };
  const tier = adminPlanTierParamSchema.parse(rawTier);
  const parsed = adminUpdatePlanSchema.parse(req.body ?? {});
  const plan = await adminUpdatePlanDefinition(admin.id, tier, parsed);
  return reply.send({ plan });
}

export async function handleAdminResetPlan(req: FastifyRequest, reply: FastifyReply) {
  const admin = await requireAdminUser(req, reply);
  if (!admin) return;
  const { tier: rawTier } = req.params as { tier: string };
  const tier = adminPlanTierParamSchema.parse(rawTier);
  const plan = await adminResetPlanDefinition(admin.id, tier);
  return reply.send({ plan });
}

export async function handleAdminListUsers(req: FastifyRequest, reply: FastifyReply) {
  const admin = await requireAdminUser(req, reply);
  if (!admin) return;
  const parsed = adminUsersQuerySchema.parse(req.query ?? {});
  const data = await listAdminUsers(parsed);
  return reply.send(data);
}

export async function handleAdminUpdateUserRole(req: FastifyRequest, reply: FastifyReply) {
  const admin = await requireAdminUser(req, reply);
  if (!admin) return;
  const { id } = req.params as { id: string };
  const parsed = adminUpdateUserRoleSchema.parse(req.body ?? {});
  const result = await updateUserRole(admin.id, id, parsed.role);
  return reply.send(result);
}

export async function handleAdminUpdateUserBan(req: FastifyRequest, reply: FastifyReply) {
  const admin = await requireAdminUser(req, reply);
  if (!admin) return;
  const { id } = req.params as { id: string };
  const parsed = adminUpdateUserBanSchema.parse(req.body ?? {});
  const result = await updateUserBan(admin.id, id, parsed.isBanned);
  return reply.send(result);
}

export async function handleAdminSetSubscription(req: FastifyRequest, reply: FastifyReply) {
  const admin = await requireAdminUser(req, reply);
  if (!admin) return;
  const { id } = req.params as { id: string };
  const parsed = adminSetSubscriptionSchema.parse(req.body ?? {});
  const result = await adminSetUserSubscription({
    adminId: admin.id,
    targetUserId: id,
    ...parsed,
  });
  return reply.send(result);
}

export async function handleAdminAdjustPoints(req: FastifyRequest, reply: FastifyReply) {
  const admin = await requireAdminUser(req, reply);
  if (!admin) return;
  const { id } = req.params as { id: string };
  const parsed = adminAdjustPointsSchema.parse(req.body ?? {});
  const result = await adminAdjustUserKs({
    adminId: admin.id,
    targetUserId: id,
    delta: parsed.delta,
    reason: parsed.reason,
  });
  return reply.send(result);
}

export async function handleAdminListLessons(req: FastifyRequest, reply: FastifyReply) {
  const admin = await requireAdminUser(req, reply);
  if (!admin) return;
  const parsed = adminLessonsQuerySchema.parse(req.query ?? {});
  const data = await listAdminLessons(parsed);
  return reply.send(data);
}

export async function handleAdminCreateLesson(req: FastifyRequest, reply: FastifyReply) {
  const admin = await requireAdminUser(req, reply);
  if (!admin) return;
  const parsed = createLessonSchema.parse(req.body ?? {});
  const lesson = await createLesson(admin.id, parsed);
  return reply.status(201).send({ lesson });
}

export async function handleAdminGetLesson(req: FastifyRequest, reply: FastifyReply) {
  const admin = await requireAdminUser(req, reply);
  if (!admin) return;
  const { id } = req.params as { id: string };
  const detail = await getAdminLessonDetail(id);
  return reply.send(detail);
}

export async function handleAdminUpdateLesson(req: FastifyRequest, reply: FastifyReply) {
  const admin = await requireAdminUser(req, reply);
  if (!admin) return;
  const { id } = req.params as { id: string };
  const parsed = updateLessonSchema.parse(req.body ?? {});
  const lesson = await updateLesson(admin.id, id, parsed);
  return reply.send({ lesson });
}

export async function handleAdminDeleteLesson(req: FastifyRequest, reply: FastifyReply) {
  const admin = await requireAdminUser(req, reply);
  if (!admin) return;
  const { id } = req.params as { id: string };
  const result = await deleteLesson(admin.id, id);
  return reply.send(result);
}

export async function handleAdminAddLessonItem(req: FastifyRequest, reply: FastifyReply) {
  const admin = await requireAdminUser(req, reply);
  if (!admin) return;
  const { id } = req.params as { id: string };
  const parsed = createLessonItemSchema.parse(req.body ?? {});
  const item = await addLessonItem(id, parsed);
  return reply.status(201).send({ item });
}

export async function handleAdminBulkAddLessonItems(req: FastifyRequest, reply: FastifyReply) {
  const admin = await requireAdminUser(req, reply);
  if (!admin) return;
  const { id } = req.params as { id: string };
  const parsed = bulkLessonItemsSchema.parse(req.body ?? {});
  const result = await bulkAddLessonItems(admin.id, id, parsed.items);
  return reply.status(201).send(result);
}

export async function handleAdminUpdateLessonItem(req: FastifyRequest, reply: FastifyReply) {
  const admin = await requireAdminUser(req, reply);
  if (!admin) return;
  const { id, itemId } = req.params as { id: string; itemId: string };
  const parsed = updateLessonItemSchema.parse(req.body ?? {});
  const item = await updateLessonItem(id, itemId, parsed);
  return reply.send({ item });
}

export async function handleAdminDeleteLessonItem(req: FastifyRequest, reply: FastifyReply) {
  const admin = await requireAdminUser(req, reply);
  if (!admin) return;
  const { id, itemId } = req.params as { id: string; itemId: string };
  const result = await deleteLessonItem(id, itemId);
  return reply.send(result);
}

export async function handleAdminUploadMaterialFile(req: FastifyRequest, reply: FastifyReply) {
  const admin = await requireAdminUser(req, reply);
  if (!admin) return;
  const { id } = req.params as { id: string };
  const parsed = uploadLessonMaterialFileSchema.parse(req.body ?? {});
  const material = await uploadLessonMaterialFile(admin.id, id, parsed);
  return reply.status(201).send({ material });
}

export async function handleAdminAddMaterialLink(req: FastifyRequest, reply: FastifyReply) {
  const admin = await requireAdminUser(req, reply);
  if (!admin) return;
  const { id } = req.params as { id: string };
  const parsed = addLessonMaterialLinkSchema.parse(req.body ?? {});
  const material = await addLessonMaterialLink(admin.id, id, parsed);
  return reply.status(201).send({ material });
}

export async function handleAdminDeleteMaterial(req: FastifyRequest, reply: FastifyReply) {
  const admin = await requireAdminUser(req, reply);
  if (!admin) return;
  const { id, materialId } = req.params as { id: string; materialId: string };
  const result = await deleteLessonMaterial(admin.id, id, materialId);
  return reply.send(result);
}

export async function handleAdminListShadowingVideos(req: FastifyRequest, reply: FastifyReply) {
  const admin = await requireAdminUser(req, reply);
  if (!admin) return;
  const parsed = adminShadowingListQuerySchema.parse(req.query ?? {});
  const data = await listAdminShadowingVideos(parsed);
  return reply.send(data);
}

export async function handleAdminCreateShadowingVideo(req: FastifyRequest, reply: FastifyReply) {
  const admin = await requireAdminUser(req, reply);
  if (!admin) return;
  const parsed = createAdminShadowingSchema.parse(req.body ?? {});
  const video = await createAdminShadowingVideo(admin.id, parsed);
  return reply.status(201).send({ video });
}

export async function handleAdminUpdateShadowingVideo(req: FastifyRequest, reply: FastifyReply) {
  const admin = await requireAdminUser(req, reply);
  if (!admin) return;
  const { id } = req.params as { id: string };
  const parsed = updateAdminShadowingSchema.parse(req.body ?? {});
  const video = await updateAdminShadowingVideo(admin.id, id, parsed);
  return reply.send({ video });
}

export async function handleAdminDeleteShadowingVideo(req: FastifyRequest, reply: FastifyReply) {
  const admin = await requireAdminUser(req, reply);
  if (!admin) return;
  const { id } = req.params as { id: string };
  const result = await deleteAdminShadowingVideo(admin.id, id);
  return reply.send(result);
}

export async function handleAdminListGrammarPoints(req: FastifyRequest, reply: FastifyReply) {
  const admin = await requireAdminUser(req, reply);
  if (!admin) return;
  const parsed = adminGrammarQuerySchema.parse(req.query ?? {});
  const data = await listAdminGrammarPoints(parsed);
  return reply.send(data);
}

export async function handleAdminCreateGrammarPoint(req: FastifyRequest, reply: FastifyReply) {
  const admin = await requireAdminUser(req, reply);
  if (!admin) return;
  const parsed = createGrammarPointSchema.parse(req.body ?? {});
  const point = await createAdminGrammarPoint(admin.id, parsed);
  return reply.status(201).send({ point });
}

export async function handleAdminUpdateGrammarPoint(req: FastifyRequest, reply: FastifyReply) {
  const admin = await requireAdminUser(req, reply);
  if (!admin) return;
  const { id } = req.params as { id: string };
  const parsed = updateGrammarPointSchema.parse(req.body ?? {});
  const point = await updateAdminGrammarPoint(admin.id, id, parsed);
  return reply.send({ point });
}

export async function handleAdminDeleteGrammarPoint(req: FastifyRequest, reply: FastifyReply) {
  const admin = await requireAdminUser(req, reply);
  if (!admin) return;
  const { id } = req.params as { id: string };
  const result = await deleteAdminGrammarPoint(admin.id, id);
  return reply.send(result);
}

export async function handleAdminListGrammarStar(req: FastifyRequest, reply: FastifyReply) {
  const admin = await requireAdminUser(req, reply);
  if (!admin) return;
  const parsed = adminGrammarQuerySchema.parse(req.query ?? {});
  const data = await listAdminGrammarStarQuestions(parsed);
  return reply.send(data);
}

export async function handleAdminCreateGrammarStar(req: FastifyRequest, reply: FastifyReply) {
  const admin = await requireAdminUser(req, reply);
  if (!admin) return;
  const parsed = createGrammarStarSchema.parse(req.body ?? {});
  const question = await createAdminGrammarStarQuestion(admin.id, parsed);
  return reply.status(201).send({ question });
}

export async function handleAdminUpdateGrammarStar(req: FastifyRequest, reply: FastifyReply) {
  const admin = await requireAdminUser(req, reply);
  if (!admin) return;
  const { id } = req.params as { id: string };
  const parsed = updateGrammarStarSchema.parse(req.body ?? {});
  const question = await updateAdminGrammarStarQuestion(admin.id, id, parsed);
  return reply.send({ question });
}

export async function handleAdminDeleteGrammarStar(req: FastifyRequest, reply: FastifyReply) {
  const admin = await requireAdminUser(req, reply);
  if (!admin) return;
  const { id } = req.params as { id: string };
  const result = await deleteAdminGrammarStarQuestion(admin.id, id);
  return reply.send(result);
}

export async function handleAdminListGrammarBlitz(req: FastifyRequest, reply: FastifyReply) {
  const admin = await requireAdminUser(req, reply);
  if (!admin) return;
  const parsed = adminBlitzQuerySchema.parse(req.query ?? {});
  const data = await listAdminGrammarBlitzQuestions(parsed);
  return reply.send(data);
}

export async function handleAdminCreateGrammarBlitz(req: FastifyRequest, reply: FastifyReply) {
  const admin = await requireAdminUser(req, reply);
  if (!admin) return;
  const parsed = createGrammarBlitzSchema.parse(req.body ?? {});
  const question = await createAdminGrammarBlitzQuestion(admin.id, parsed);
  return reply.status(201).send({ question });
}

export async function handleAdminUpdateGrammarBlitz(req: FastifyRequest, reply: FastifyReply) {
  const admin = await requireAdminUser(req, reply);
  if (!admin) return;
  const { id } = req.params as { id: string };
  const parsed = updateGrammarBlitzSchema.parse(req.body ?? {});
  const question = await updateAdminGrammarBlitzQuestion(admin.id, id, parsed);
  return reply.send({ question });
}

export async function handleAdminDeleteGrammarBlitz(req: FastifyRequest, reply: FastifyReply) {
  const admin = await requireAdminUser(req, reply);
  if (!admin) return;
  const { id } = req.params as { id: string };
  const result = await deleteAdminGrammarBlitzQuestion(admin.id, id);
  return reply.send(result);
}

const fcDeckCreateSchema = z.object({
  title: z.string().trim().min(1),
  description: z.string().optional(),
  jlptLevel: z.enum(['N5', 'N4', 'N3', 'N2', 'N1']).optional(),
  status: z.enum(['draft', 'published']).optional(),
  sortOrder: z.number().int().optional(),
});

const fcDeckUpdateSchema = fcDeckCreateSchema.partial();

const fcCardCreateSchema = z.object({
  word: z.string().trim().min(1),
  reading: z.string().optional(),
  meaning: z.string().trim().min(1),
  sinoVietnamese: z.string().nullable().optional(),
  example: z.string().nullable().optional(),
  exampleMeaning: z.string().nullable().optional(),
  sortOrder: z.number().int().optional(),
});

const fcCardBulkSchema = z.object({
  cards: z.array(fcCardCreateSchema).min(1).max(300),
});

export async function handleAdminListFlashcardDecks(req: FastifyRequest, reply: FastifyReply) {
  const admin = await requireAdminUser(req, reply);
  if (!admin) return;
  const decks = await listAdminFlashcardDecks();
  return reply.send({ decks });
}

export async function handleAdminGetFlashcardDeck(req: FastifyRequest, reply: FastifyReply) {
  const admin = await requireAdminUser(req, reply);
  if (!admin) return;
  const { id } = req.params as { id: string };
  const deck = await getAdminFlashcardDeckDetail(id);
  return reply.send({ deck });
}

export async function handleAdminCreateFlashcardDeck(req: FastifyRequest, reply: FastifyReply) {
  const admin = await requireAdminUser(req, reply);
  if (!admin) return;
  const parsed = fcDeckCreateSchema.parse(req.body ?? {});
  const deck = await createAdminFlashcardDeck(parsed, admin.id);
  return reply.status(201).send({ deck });
}

export async function handleAdminUpdateFlashcardDeck(req: FastifyRequest, reply: FastifyReply) {
  const admin = await requireAdminUser(req, reply);
  if (!admin) return;
  const { id } = req.params as { id: string };
  const parsed = fcDeckUpdateSchema.parse(req.body ?? {});
  const deck = await updateAdminFlashcardDeck(id, parsed);
  return reply.send({ deck });
}

export async function handleAdminDeleteFlashcardDeck(req: FastifyRequest, reply: FastifyReply) {
  const admin = await requireAdminUser(req, reply);
  if (!admin) return;
  const { id } = req.params as { id: string };
  await deleteAdminFlashcardDeck(id);
  return reply.send({ ok: true });
}

export async function handleAdminAddFlashcardCard(req: FastifyRequest, reply: FastifyReply) {
  const admin = await requireAdminUser(req, reply);
  if (!admin) return;
  const { id } = req.params as { id: string };
  const parsed = fcCardCreateSchema.parse(req.body ?? {});
  const card = await addAdminFlashcardCard(id, parsed);
  return reply.status(201).send({ card });
}

export async function handleAdminBulkAddFlashcardCards(req: FastifyRequest, reply: FastifyReply) {
  const admin = await requireAdminUser(req, reply);
  if (!admin) return;
  const { id } = req.params as { id: string };
  const parsed = fcCardBulkSchema.parse(req.body ?? {});
  const cards = await bulkAddAdminFlashcardCards(id, parsed.cards);
  return reply.status(201).send({ cards });
}

export async function handleAdminUpdateFlashcardCard(req: FastifyRequest, reply: FastifyReply) {
  const admin = await requireAdminUser(req, reply);
  if (!admin) return;
  const { id, cardId } = req.params as { id: string; cardId: string };
  const parsed = fcCardCreateSchema.partial().parse(req.body ?? {});
  const card = await updateAdminFlashcardCard(id, cardId, parsed);
  return reply.send({ card });
}

export async function handleAdminDeleteFlashcardCard(req: FastifyRequest, reply: FastifyReply) {
  const admin = await requireAdminUser(req, reply);
  if (!admin) return;
  const { id, cardId } = req.params as { id: string; cardId: string };
  await deleteAdminFlashcardCard(id, cardId);
  return reply.send({ ok: true });
}
