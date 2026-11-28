import crypto from 'node:crypto';
import { pool } from '../config/database.js';
import { ensureAdminAndLessonTables } from './admin-schema.service.js';
import { NotFoundError, ValidationFailedError } from '../utils/errors.js';

export type DeckJlptLevel = 'N5' | 'N4' | 'N3' | 'N2' | 'N1';
export type DeckStatus = 'draft' | 'published';

export interface FlashcardDeckSummary {
  id: string;
  title: string;
  description: string;
  jlptLevel: DeckJlptLevel;
  status: DeckStatus;
  sortOrder: number;
  cardCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface FlashcardDeckCard {
  id: string;
  deckId: string;
  word: string;
  reading: string;
  meaning: string;
  sinoVietnamese: string | null;
  example: string | null;
  exampleMeaning: string | null;
  sortOrder: number;
  createdAt: string;
  updatedAt: string;
}

export interface FlashcardDeckDetail extends FlashcardDeckSummary {
  cards: FlashcardDeckCard[];
}

function mapDeckRow(r: Record<string, unknown>): FlashcardDeckSummary {
  return {
    id: String(r.id),
    title: String(r.title),
    description: String(r.description ?? ''),
    jlptLevel: String(r.jlpt_level) as DeckJlptLevel,
    status: String(r.status) as DeckStatus,
    sortOrder: Number(r.sort_order ?? 0),
    cardCount: Number(r.card_count ?? 0),
    createdAt: new Date(String(r.created_at)).toISOString(),
    updatedAt: new Date(String(r.updated_at)).toISOString(),
  };
}

function mapCardRow(r: Record<string, unknown>): FlashcardDeckCard {
  return {
    id: String(r.id),
    deckId: String(r.deck_id),
    word: String(r.word),
    reading: String(r.reading ?? ''),
    meaning: String(r.meaning),
    sinoVietnamese: r.sino_vietnamese ? String(r.sino_vietnamese) : null,
    example: r.example ? String(r.example) : null,
    exampleMeaning: r.example_meaning ? String(r.example_meaning) : null,
    sortOrder: Number(r.sort_order ?? 0),
    createdAt: new Date(String(r.created_at)).toISOString(),
    updatedAt: new Date(String(r.updated_at)).toISOString(),
  };
}

export async function listPublicFlashcardDecks(): Promise<FlashcardDeckSummary[]> {
  await ensureAdminAndLessonTables();
  const res = await pool.query(
    `SELECT d.*,
      (SELECT COUNT(*)::int FROM admin_flashcard_cards c WHERE c.deck_id = d.id AND c.deleted_at IS NULL) AS card_count
     FROM admin_flashcard_decks d
     WHERE d.deleted_at IS NULL AND d.status = 'published'
     ORDER BY d.sort_order ASC, d.created_at DESC`,
  );
  return res.rows.map(mapDeckRow);
}

export async function getPublicFlashcardDeckDetail(deckId: string): Promise<FlashcardDeckDetail> {
  await ensureAdminAndLessonTables();
  const deckRes = await pool.query(
    `SELECT d.*,
      (SELECT COUNT(*)::int FROM admin_flashcard_cards c WHERE c.deck_id = d.id AND c.deleted_at IS NULL) AS card_count
     FROM admin_flashcard_decks d
     WHERE d.id = $1 AND d.deleted_at IS NULL AND d.status = 'published'`,
    [deckId],
  );
  if (deckRes.rowCount === 0) {
    throw new NotFoundError('Không tìm thấy bộ thẻ Flashcard.');
  }
  const cardsRes = await pool.query(
    `SELECT * FROM admin_flashcard_cards
     WHERE deck_id = $1 AND deleted_at IS NULL
     ORDER BY sort_order ASC, created_at ASC`,
    [deckId],
  );
  return {
    ...mapDeckRow(deckRes.rows[0]),
    cards: cardsRes.rows.map(mapCardRow),
  };
}

export async function listAdminFlashcardDecks(): Promise<FlashcardDeckSummary[]> {
  await ensureAdminAndLessonTables();
  const res = await pool.query(
    `SELECT d.*,
      (SELECT COUNT(*)::int FROM admin_flashcard_cards c WHERE c.deck_id = d.id AND c.deleted_at IS NULL) AS card_count
     FROM admin_flashcard_decks d
     WHERE d.deleted_at IS NULL
     ORDER BY d.sort_order ASC, d.created_at DESC`,
  );
  return res.rows.map(mapDeckRow);
}

export async function getAdminFlashcardDeckDetail(deckId: string): Promise<FlashcardDeckDetail> {
  await ensureAdminAndLessonTables();
  const deckRes = await pool.query(
    `SELECT d.*,
      (SELECT COUNT(*)::int FROM admin_flashcard_cards c WHERE c.deck_id = d.id AND c.deleted_at IS NULL) AS card_count
     FROM admin_flashcard_decks d
     WHERE d.id = $1 AND d.deleted_at IS NULL`,
    [deckId],
  );
  if (deckRes.rowCount === 0) {
    throw new NotFoundError('Không tìm thấy bộ thẻ Flashcard.');
  }
  const cardsRes = await pool.query(
    `SELECT * FROM admin_flashcard_cards
     WHERE deck_id = $1 AND deleted_at IS NULL
     ORDER BY sort_order ASC, created_at ASC`,
    [deckId],
  );
  return {
    ...mapDeckRow(deckRes.rows[0]),
    cards: cardsRes.rows.map(mapCardRow),
  };
}

export async function createAdminFlashcardDeck(
  input: {
    title: string;
    description?: string | undefined;
    jlptLevel?: DeckJlptLevel | undefined;
    status?: DeckStatus | undefined;
    sortOrder?: number | undefined;
  },
  adminUserId?: string,
): Promise<FlashcardDeckSummary> {
  await ensureAdminAndLessonTables();
  const title = input.title.trim();
  if (!title) throw new ValidationFailedError('Tên bộ thẻ không được để trống.');
  const id = `fcdeck_${crypto.randomUUID()}`;
  const res = await pool.query(
    `INSERT INTO admin_flashcard_decks (id, title, description, jlpt_level, status, sort_order, created_by)
     VALUES ($1, $2, $3, $4, $5, $6, $7)
     RETURNING *, 0 AS card_count`,
    [
      id,
      title,
      (input.description ?? '').trim(),
      input.jlptLevel ?? 'N3',
      input.status ?? 'published',
      input.sortOrder ?? 0,
      adminUserId ?? null,
    ],
  );
  return mapDeckRow(res.rows[0]);
}

export async function updateAdminFlashcardDeck(
  deckId: string,
  input: {
    title?: string | undefined;
    description?: string | undefined;
    jlptLevel?: DeckJlptLevel | undefined;
    status?: DeckStatus | undefined;
    sortOrder?: number | undefined;
  },
): Promise<FlashcardDeckSummary> {
  await ensureAdminAndLessonTables();
  const cur = await pool.query(
    `SELECT * FROM admin_flashcard_decks WHERE id = $1 AND deleted_at IS NULL`,
    [deckId],
  );
  if (cur.rowCount === 0) throw new NotFoundError('Không tìm thấy bộ thẻ.');
  const row = cur.rows[0];
  const title = input.title !== undefined ? input.title.trim() : String(row.title);
  if (!title) throw new ValidationFailedError('Tên bộ thẻ không được để trống.');

  const res = await pool.query(
    `UPDATE admin_flashcard_decks
     SET title = $2, description = $3, jlpt_level = $4, status = $5, sort_order = $6, updated_at = now()
     WHERE id = $1
     RETURNING *,
       (SELECT COUNT(*)::int FROM admin_flashcard_cards c WHERE c.deck_id = $1 AND c.deleted_at IS NULL) AS card_count`,
    [
      deckId,
      title,
      input.description !== undefined ? input.description.trim() : String(row.description ?? ''),
      input.jlptLevel ?? String(row.jlpt_level),
      input.status ?? String(row.status),
      input.sortOrder ?? Number(row.sort_order ?? 0),
    ],
  );
  return mapDeckRow(res.rows[0]);
}

export async function deleteAdminFlashcardDeck(deckId: string): Promise<void> {
  await ensureAdminAndLessonTables();
  const res = await pool.query(
    `UPDATE admin_flashcard_decks SET deleted_at = now(), updated_at = now() WHERE id = $1 AND deleted_at IS NULL`,
    [deckId],
  );
  if (res.rowCount === 0) throw new NotFoundError('Không tìm thấy bộ thẻ.');
}

export async function addAdminFlashcardCard(
  deckId: string,
  input: {
    word: string;
    reading?: string | undefined;
    meaning: string;
    sinoVietnamese?: string | null | undefined;
    example?: string | null | undefined;
    exampleMeaning?: string | null | undefined;
    sortOrder?: number | undefined;
  },
): Promise<FlashcardDeckCard> {
  await ensureAdminAndLessonTables();
  const deckCheck = await pool.query(
    `SELECT id FROM admin_flashcard_decks WHERE id = $1 AND deleted_at IS NULL`,
    [deckId],
  );
  if (deckCheck.rowCount === 0) throw new NotFoundError('Không tìm thấy bộ thẻ.');
  const word = input.word.trim();
  const meaning = input.meaning.trim();
  if (!word || !meaning) throw new ValidationFailedError('Từ vựng và nghĩa không được để trống.');

  const id = `fccard_${crypto.randomUUID()}`;
  const res = await pool.query(
    `INSERT INTO admin_flashcard_cards (id, deck_id, word, reading, meaning, sino_vietnamese, example, example_meaning, sort_order)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
     RETURNING *`,
    [
      id,
      deckId,
      word,
      (input.reading ?? '').trim(),
      meaning,
      input.sinoVietnamese?.trim() || null,
      input.example?.trim() || null,
      input.exampleMeaning?.trim() || null,
      input.sortOrder ?? 0,
    ],
  );
  await pool.query(`UPDATE admin_flashcard_decks SET updated_at = now() WHERE id = $1`, [deckId]);
  return mapCardRow(res.rows[0]);
}

export async function bulkAddAdminFlashcardCards(
  deckId: string,
  cards: Array<{
    word: string;
    reading?: string | undefined;
    meaning: string;
    sinoVietnamese?: string | null | undefined;
    example?: string | null | undefined;
    exampleMeaning?: string | null | undefined;
  }>,
): Promise<FlashcardDeckCard[]> {
  await ensureAdminAndLessonTables();
  const deckCheck = await pool.query(
    `SELECT id FROM admin_flashcard_decks WHERE id = $1 AND deleted_at IS NULL`,
    [deckId],
  );
  if (deckCheck.rowCount === 0) throw new NotFoundError('Không tìm thấy bộ thẻ.');

  const created: FlashcardDeckCard[] = [];
  let idx = 0;
  for (const item of cards) {
    const word = item.word?.trim();
    const meaning = item.meaning?.trim();
    if (!word || !meaning) continue;
    const id = `fccard_${crypto.randomUUID()}`;
    const res = await pool.query(
      `INSERT INTO admin_flashcard_cards (id, deck_id, word, reading, meaning, sino_vietnamese, example, example_meaning, sort_order)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
       RETURNING *`,
      [
        id,
        deckId,
        word,
        (item.reading ?? '').trim(),
        meaning,
        item.sinoVietnamese?.trim() || null,
        item.example?.trim() || null,
        item.exampleMeaning?.trim() || null,
        idx,
      ],
    );
    created.push(mapCardRow(res.rows[0]));
    idx += 1;
  }
  await pool.query(`UPDATE admin_flashcard_decks SET updated_at = now() WHERE id = $1`, [deckId]);
  return created;
}

export async function updateAdminFlashcardCard(
  deckId: string,
  cardId: string,
  input: {
    word?: string | undefined;
    reading?: string | undefined;
    meaning?: string | undefined;
    sinoVietnamese?: string | null | undefined;
    example?: string | null | undefined;
    exampleMeaning?: string | null | undefined;
  },
): Promise<FlashcardDeckCard> {
  await ensureAdminAndLessonTables();
  const cur = await pool.query(
    `SELECT * FROM admin_flashcard_cards WHERE id = $1 AND deck_id = $2 AND deleted_at IS NULL`,
    [cardId, deckId],
  );
  if (cur.rowCount === 0) throw new NotFoundError('Không tìm thấy thẻ.');
  const row = cur.rows[0];
  const word = input.word !== undefined ? input.word.trim() : String(row.word);
  const meaning = input.meaning !== undefined ? input.meaning.trim() : String(row.meaning);
  if (!word || !meaning) throw new ValidationFailedError('Từ vựng và nghĩa không được để trống.');

  const res = await pool.query(
    `UPDATE admin_flashcard_cards
     SET word = $3, reading = $4, meaning = $5, sino_vietnamese = $6, example = $7, example_meaning = $8, updated_at = now()
     WHERE id = $1 AND deck_id = $2
     RETURNING *`,
    [
      cardId,
      deckId,
      word,
      input.reading !== undefined ? input.reading.trim() : String(row.reading ?? ''),
      meaning,
      input.sinoVietnamese !== undefined ? input.sinoVietnamese?.trim() || null : row.sino_vietnamese,
      input.example !== undefined ? input.example?.trim() || null : row.example,
      input.exampleMeaning !== undefined ? input.exampleMeaning?.trim() || null : row.example_meaning,
    ],
  );
  await pool.query(`UPDATE admin_flashcard_decks SET updated_at = now() WHERE id = $1`, [deckId]);
  return mapCardRow(res.rows[0]);
}

export async function deleteAdminFlashcardCard(deckId: string, cardId: string): Promise<void> {
  await ensureAdminAndLessonTables();
  const res = await pool.query(
    `UPDATE admin_flashcard_cards SET deleted_at = now(), updated_at = now() WHERE id = $1 AND deck_id = $2 AND deleted_at IS NULL`,
    [cardId, deckId],
  );
  if (res.rowCount === 0) throw new NotFoundError('Không tìm thấy thẻ.');
  await pool.query(`UPDATE admin_flashcard_decks SET updated_at = now() WHERE id = $1`, [deckId]);
}
