import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import {
  addAdminFlashcardCard,
  bulkAddAdminFlashcardCards,
  createAdminFlashcardDeck,
  deleteAdminFlashcardCard,
  deleteAdminFlashcardDeck,
  fetchAdminFlashcardDeckDetail,
  fetchAdminFlashcardDecks,
  updateAdminFlashcardCard,
  updateAdminFlashcardDeck,
  type AdminFlashcardCardDto,
  type AdminFlashcardDeckDetailDto,
  type AdminFlashcardDeckDto,
} from './admin-api';
import { adminTheme, formatDateVn } from './admin-theme';
import { AdminConfirmModal } from './AdminConfirmModal';

type JlptLevel = 'N5' | 'N4' | 'N3' | 'N2' | 'N1';

const LEVELS: readonly JlptLevel[] = ['N5', 'N4', 'N3', 'N2', 'N1'];

export function AdminFlashcardsTab({ refreshSignal }: { refreshSignal: number }) {
  const [decks, setDecks] = useState<AdminFlashcardDeckDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selectedDeck, setSelectedDeck] = useState<AdminFlashcardDeckDetailDto | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);

  // Deck Modal
  const [deckModalOpen, setDeckModalOpen] = useState(false);
  const [editingDeck, setEditingDeck] = useState<AdminFlashcardDeckDto | null>(null);
  const [deckTitle, setDeckTitle] = useState('');
  const [deckDesc, setDeckDesc] = useState('');
  const [deckLevel, setDeckLevel] = useState<JlptLevel>('N3');
  const [deckStatus, setDeckStatus] = useState<'published' | 'draft'>('published');
  const [savingDeck, setSavingDeck] = useState(false);

  // Card Form
  const [editingCard, setEditingCard] = useState<AdminFlashcardCardDto | null>(null);
  const [cardWord, setCardWord] = useState('');
  const [cardReading, setCardReading] = useState('');
  const [cardMeaning, setCardMeaning] = useState('');
  const [cardSino, setCardSino] = useState('');
  const [cardExample, setCardExample] = useState('');
  const [savingCard, setSavingCard] = useState(false);

  // Bulk import
  const [bulkOpen, setBulkOpen] = useState(false);
  const [bulkText, setBulkText] = useState('');
  const [bulkBusy, setBulkBusy] = useState(false);

  // Delete confirm
  const [confirmDeleteDeck, setConfirmDeleteDeck] = useState<AdminFlashcardDeckDto | null>(null);

  const loadDecks = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetchAdminFlashcardDecks();
      setDecks(res.decks);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không tải được danh sách bộ Flashcard.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadDecks();
  }, [loadDecks, refreshSignal]);

  const openDeckDetail = async (deckId: string) => {
    setDetailLoading(true);
    try {
      const res = await fetchAdminFlashcardDeckDetail(deckId);
      setSelectedDeck(res.deck);
      setEditingCard(null);
      setCardWord('');
      setCardReading('');
      setCardMeaning('');
      setCardSino('');
      setCardExample('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không tải được chi tiết bộ thẻ.');
    } finally {
      setDetailLoading(false);
    }
  };

  const openCreateDeck = () => {
    setEditingDeck(null);
    setDeckTitle('');
    setDeckDesc('');
    setDeckLevel('N3');
    setDeckStatus('published');
    setDeckModalOpen(true);
  };

  const openEditDeck = (deck: AdminFlashcardDeckDto) => {
    setEditingDeck(deck);
    setDeckTitle(deck.title);
    setDeckDesc(deck.description);
    setDeckLevel(deck.jlptLevel);
    setDeckStatus(deck.status);
    setDeckModalOpen(true);
  };

  const handleSaveDeck = async () => {
    if (!deckTitle.trim() || savingDeck) return;
    setSavingDeck(true);
    try {
      if (editingDeck) {
        await updateAdminFlashcardDeck(editingDeck.id, {
          title: deckTitle.trim(),
          description: deckDesc.trim(),
          jlptLevel: deckLevel,
          status: deckStatus,
        });
      } else {
        await createAdminFlashcardDeck({
          title: deckTitle.trim(),
          description: deckDesc.trim(),
          jlptLevel: deckLevel,
          status: deckStatus,
        });
      }
      setDeckModalOpen(false);
      await loadDecks();
      if (selectedDeck && editingDeck?.id === selectedDeck.id) {
        await openDeckDetail(selectedDeck.id);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không lưu được bộ thẻ.');
    } finally {
      setSavingDeck(false);
    }
  };

  const handleConfirmDeleteDeck = async () => {
    if (!confirmDeleteDeck) return;
    try {
      await deleteAdminFlashcardDeck(confirmDeleteDeck.id);
      if (selectedDeck?.id === confirmDeleteDeck.id) {
        setSelectedDeck(null);
      }
      setConfirmDeleteDeck(null);
      await loadDecks();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không xóa được bộ thẻ.');
    }
  };

  const handleSaveCard = async () => {
    if (!selectedDeck || !cardWord.trim() || !cardMeaning.trim() || savingCard) return;
    setSavingCard(true);
    try {
      if (editingCard) {
        await updateAdminFlashcardCard(selectedDeck.id, editingCard.id, {
          word: cardWord.trim(),
          reading: cardReading.trim(),
          meaning: cardMeaning.trim(),
          sinoVietnamese: cardSino.trim() || null,
          example: cardExample.trim() || null,
        });
      } else {
        await addAdminFlashcardCard(selectedDeck.id, {
          word: cardWord.trim(),
          reading: cardReading.trim(),
          meaning: cardMeaning.trim(),
          sinoVietnamese: cardSino.trim() || null,
          example: cardExample.trim() || null,
        });
      }
      setEditingCard(null);
      setCardWord('');
      setCardReading('');
      setCardMeaning('');
      setCardSino('');
      setCardExample('');
      await Promise.all([openDeckDetail(selectedDeck.id), loadDecks()]);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không lưu được thẻ.');
    } finally {
      setSavingCard(false);
    }
  };

  const handleBulkImport = async () => {
    if (!selectedDeck || !bulkText.trim() || bulkBusy) return;
    const parsed = bulkText
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter(Boolean)
      .map((line) => {
        const parts = line.split(/[|\t]/).map((p) => p.trim());
        return {
          word: parts[0] ?? '',
          reading: parts[1] ?? '',
          meaning: parts[2] ?? parts[1] ?? '',
          sinoVietnamese: parts[3] || null,
        };
      })
      .filter((c) => c.word && c.meaning);

    if (parsed.length === 0) return;
    setBulkBusy(true);
    try {
      await bulkAddAdminFlashcardCards(selectedDeck.id, parsed);
      setBulkText('');
      setBulkOpen(false);
      await Promise.all([openDeckDetail(selectedDeck.id), loadDecks()]);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Lỗi nhập hàng loạt.');
    } finally {
      setBulkBusy(false);
    }
  };

  const handleDeleteCard = async (cardId: string) => {
    if (!selectedDeck) return;
    try {
      await deleteAdminFlashcardCard(selectedDeck.id, cardId);
      await Promise.all([openDeckDetail(selectedDeck.id), loadDecks()]);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không xóa được thẻ.');
    }
  };

  return (
    <View style={styles.root}>
      <View style={styles.topRow}>
        <View>
          <Text style={styles.heading}>Bộ Flashcard có sẵn</Text>
          <Text style={styles.subheading}>
            Tạo và quản lý các bộ từ vựng mẫu hiển thị ở sảnh Flashcard cho học viên
          </Text>
        </View>
        <Pressable style={styles.primaryBtn} onPress={openCreateDeck}>
          <Text style={styles.primaryBtnText}>+ Tạo bộ thẻ</Text>
        </Pressable>
      </View>

      {error ? <Text style={styles.errorText}>{error}</Text> : null}

      <View style={styles.splitRow}>
        {/* Left: Deck List */}
        <View style={styles.deckListCol}>
          {loading ? (
            <ActivityIndicator color={adminTheme.colors.accent} />
          ) : decks.length === 0 ? (
            <View style={styles.emptyCard}>
              <Text style={styles.emptyText}>Chưa có bộ Flashcard nào. Bấm &quot;+ Tạo bộ thẻ&quot; để thêm.</Text>
            </View>
          ) : (
            <View style={styles.listGap}>
              {decks.map((d) => {
                const active = selectedDeck?.id === d.id;
                return (
                  <Pressable
                    key={d.id}
                    style={[styles.deckCard, active && styles.deckCardActive]}
                    onPress={() => void openDeckDetail(d.id)}
                  >
                    <View style={styles.deckCardTop}>
                      <Text style={styles.deckTitle}>{d.title}</Text>
                      <View style={styles.badgeRow}>
                        <View style={styles.levelBadge}>
                          <Text style={styles.levelBadgeText}>{d.jlptLevel}</Text>
                        </View>
                        <View
                          style={[
                            styles.statusBadge,
                            d.status === 'draft' && styles.statusDraft,
                          ]}
                        >
                          <Text
                            style={[
                              styles.statusText,
                              d.status === 'draft' && styles.statusDraftText,
                            ]}
                          >
                            {d.status === 'published' ? 'Xuất bản' : 'Nháp'}
                          </Text>
                        </View>
                      </View>
                    </View>

                    {d.description ? (
                      <Text style={styles.deckDesc} numberOfLines={2}>
                        {d.description}
                      </Text>
                    ) : null}

                    <View style={styles.deckFooter}>
                      <Text style={styles.deckMeta}>
                        {d.cardCount} thẻ · Cập nhật {formatDateVn(d.updatedAt)}
                      </Text>
                      <View style={styles.deckActions}>
                        <Pressable onPress={() => openEditDeck(d)}>
                          <Text style={styles.linkAction}>Sửa</Text>
                        </Pressable>
                        <Pressable onPress={() => setConfirmDeleteDeck(d)}>
                          <Text style={[styles.linkAction, styles.dangerLink]}>Xóa</Text>
                        </Pressable>
                      </View>
                    </View>
                  </Pressable>
                );
              })}
            </View>
          )}
        </View>

        {/* Right: Selected Deck Cards */}
        <View style={styles.detailCol}>
          {detailLoading ? (
            <View style={styles.emptyCard}>
              <ActivityIndicator color={adminTheme.colors.accent} />
            </View>
          ) : !selectedDeck ? (
            <View style={styles.emptyCard}>
              <Text style={styles.emptyText}>Chọn một bộ thẻ bên trái để xem và thêm từ vựng.</Text>
            </View>
          ) : (
            <View style={styles.detailCard}>
              <View style={styles.detailHeader}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.detailTitle}>{selectedDeck.title}</Text>
                  <Text style={styles.deckMeta}>
                    {selectedDeck.jlptLevel} · {selectedDeck.cards.length} thẻ từ vựng
                  </Text>
                </View>
                <Pressable style={styles.secondaryBtn} onPress={() => setBulkOpen((v) => !v)}>
                  <Text style={styles.secondaryBtnText}>
                    {bulkOpen ? 'Đóng nhập nhanh' : '+ Nhập hàng loạt'}
                  </Text>
                </Pressable>
              </View>

              {bulkOpen ? (
                <View style={styles.bulkBox}>
                  <Text style={styles.bulkHint}>
                    Mỗi dòng 1 từ theo định dạng: Từ | Cách đọc | Nghĩa | Âm Hán Việt (tùy chọn)
                  </Text>
                  <TextInput
                    value={bulkText}
                    onChangeText={setBulkText}
                    placeholder={'野菜 | やさい | Rau củ | DÃ THÁI\n果物 | くだもの | Trái cây | QUẢ VẬT'}
                    placeholderTextColor={adminTheme.colors.textMuted}
                    multiline
                    style={styles.bulkInput}
                  />
                  <Pressable
                    style={[styles.primaryBtn, bulkBusy && { opacity: 0.6 }]}
                    disabled={bulkBusy}
                    onPress={() => void handleBulkImport()}
                  >
                    <Text style={styles.primaryBtnText}>
                      {bulkBusy ? 'Đang nhập...' : 'Xác nhận nhập'}
                    </Text>
                  </Pressable>
                </View>
              ) : (
                <View style={styles.cardForm}>
                  <View style={styles.formRow}>
                    <TextInput
                      value={cardWord}
                      onChangeText={setCardWord}
                      placeholder="Từ tiếng Nhật *"
                      placeholderTextColor={adminTheme.colors.textMuted}
                      style={[styles.input, { flex: 1 }]}
                    />
                    <TextInput
                      value={cardReading}
                      onChangeText={setCardReading}
                      placeholder="Cách đọc (Hiragana)"
                      placeholderTextColor={adminTheme.colors.textMuted}
                      style={[styles.input, { flex: 1 }]}
                    />
                  </View>
                  <View style={styles.formRow}>
                    <TextInput
                      value={cardMeaning}
                      onChangeText={setCardMeaning}
                      placeholder="Nghĩa tiếng Việt *"
                      placeholderTextColor={adminTheme.colors.textMuted}
                      style={[styles.input, { flex: 1.4 }]}
                    />
                    <TextInput
                      value={cardSino}
                      onChangeText={setCardSino}
                      placeholder="Hán Việt"
                      placeholderTextColor={adminTheme.colors.textMuted}
                      style={[styles.input, { flex: 1 }]}
                    />
                  </View>
                  <View style={styles.formRow}>
                    <TextInput
                      value={cardExample}
                      onChangeText={setCardExample}
                      placeholder="Câu ví dụ (tùy chọn)"
                      placeholderTextColor={adminTheme.colors.textMuted}
                      style={[styles.input, { flex: 1 }]}
                    />
                    <Pressable
                      style={[styles.primaryBtn, savingCard && { opacity: 0.6 }]}
                      disabled={savingCard}
                      onPress={() => void handleSaveCard()}
                    >
                      <Text style={styles.primaryBtnText}>
                        {editingCard ? 'Cập nhật thẻ' : '+ Thêm thẻ'}
                      </Text>
                    </Pressable>
                    {editingCard ? (
                      <Pressable
                        style={styles.secondaryBtn}
                        onPress={() => {
                          setEditingCard(null);
                          setCardWord('');
                          setCardReading('');
                          setCardMeaning('');
                          setCardSino('');
                          setCardExample('');
                        }}
                      >
                        <Text style={styles.secondaryBtnText}>Hủy</Text>
                      </Pressable>
                    ) : null}
                  </View>
                </View>
              )}

              <ScrollView style={styles.cardsScroll}>
                {selectedDeck.cards.length === 0 ? (
                  <Text style={styles.emptyText}>Chưa có thẻ nào trong bộ này.</Text>
                ) : (
                  selectedDeck.cards.map((c, i) => (
                    <View key={c.id} style={styles.cardItem}>
                      <Text style={styles.cardIdx}>{i + 1}.</Text>
                      <View style={{ flex: 1 }}>
                        <Text style={styles.cardWordText}>
                          {c.word} {c.reading ? `(${c.reading})` : ''}
                          {c.sinoVietnamese ? ` · ${c.sinoVietnamese}` : ''}
                        </Text>
                        <Text style={styles.cardMeaningText}>{c.meaning}</Text>
                      </View>
                      <View style={styles.deckActions}>
                        <Pressable
                          onPress={() => {
                            setEditingCard(c);
                            setCardWord(c.word);
                            setCardReading(c.reading);
                            setCardMeaning(c.meaning);
                            setCardSino(c.sinoVietnamese ?? '');
                            setCardExample(c.example ?? '');
                          }}
                        >
                          <Text style={styles.linkAction}>Sửa</Text>
                        </Pressable>
                        <Pressable onPress={() => void handleDeleteCard(c.id)}>
                          <Text style={[styles.linkAction, styles.dangerLink]}>Xóa</Text>
                        </Pressable>
                      </View>
                    </View>
                  ))
                )}
              </ScrollView>
            </View>
          )}
        </View>
      </View>

      {/* Deck Create/Edit Modal */}
      <Modal
        visible={deckModalOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setDeckModalOpen(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>
              {editingDeck ? 'Sửa bộ Flashcard' : 'Tạo bộ Flashcard mới'}
            </Text>

            <TextInput
              value={deckTitle}
              onChangeText={setDeckTitle}
              placeholder="Tên bộ thẻ (ví dụ: Từ vựng N3 giao tiếp) *"
              placeholderTextColor={adminTheme.colors.textMuted}
              style={styles.input}
            />
            <TextInput
              value={deckDesc}
              onChangeText={setDeckDesc}
              placeholder="Mô tả ngắn..."
              placeholderTextColor={adminTheme.colors.textMuted}
              style={styles.input}
            />

            <View style={styles.chipRow}>
              {LEVELS.map((lv) => (
                <Pressable
                  key={lv}
                  style={[styles.chip, deckLevel === lv && styles.chipActive]}
                  onPress={() => setDeckLevel(lv)}
                >
                  <Text style={[styles.chipText, deckLevel === lv && styles.chipTextActive]}>
                    {lv}
                  </Text>
                </Pressable>
              ))}
            </View>

            <View style={styles.chipRow}>
              {(['published', 'draft'] as const).map((st) => (
                <Pressable
                  key={st}
                  style={[styles.chip, deckStatus === st && styles.chipActive]}
                  onPress={() => setDeckStatus(st)}
                >
                  <Text style={[styles.chipText, deckStatus === st && styles.chipTextActive]}>
                    {st === 'published' ? 'Xuất bản' : 'Bản nháp'}
                  </Text>
                </Pressable>
              ))}
            </View>

            <View style={styles.modalActions}>
              <Pressable style={styles.secondaryBtn} onPress={() => setDeckModalOpen(false)}>
                <Text style={styles.secondaryBtnText}>Hủy</Text>
              </Pressable>
              <Pressable
                style={[styles.primaryBtn, savingDeck && { opacity: 0.6 }]}
                disabled={savingDeck}
                onPress={() => void handleSaveDeck()}
              >
                <Text style={styles.primaryBtnText}>{savingDeck ? 'Đang lưu...' : 'Lưu bộ thẻ'}</Text>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>

      <AdminConfirmModal
        visible={Boolean(confirmDeleteDeck)}
        title="Xóa bộ Flashcard?"
        message={`Bộ "${confirmDeleteDeck?.title ?? ''}" sẽ bị xóa khỏi danh sách Flashcard có sẵn.`}
        confirmLabel="Xóa"
        onCancel={() => setConfirmDeleteDeck(null)}
        onConfirm={() => void handleConfirmDeleteDeck()}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { gap: 16 },
  topRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 12,
  },
  heading: { fontSize: 20, fontWeight: '800', color: adminTheme.colors.textPrimary },
  subheading: { fontSize: 13, color: adminTheme.colors.textSecondary, marginTop: 2 },
  primaryBtn: {
    backgroundColor: adminTheme.colors.accent,
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: adminTheme.radius.input,
    alignItems: 'center',
    justifyContent: 'center',
  },
  primaryBtnText: { color: '#FFFFFF', fontWeight: '700', fontSize: 13 },
  secondaryBtn: {
    backgroundColor: adminTheme.colors.chipBg,
    borderWidth: 1,
    borderColor: adminTheme.colors.border,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: adminTheme.radius.input,
  },
  secondaryBtnText: { color: adminTheme.colors.textPrimary, fontWeight: '700', fontSize: 12 },
  errorText: { color: adminTheme.colors.dangerText, fontSize: 13, fontWeight: '600' },
  splitRow: { flexDirection: 'row', gap: 16, flexWrap: 'wrap' },
  deckListCol: { flex: 1, minWidth: 280 },
  detailCol: { flex: 1.5, minWidth: 320 },
  listGap: { gap: 10 },
  deckCard: {
    backgroundColor: adminTheme.colors.surface,
    borderRadius: adminTheme.radius.md,
    borderWidth: 1,
    borderColor: adminTheme.colors.border,
    padding: 14,
    gap: 8,
  },
  deckCardActive: {
    borderColor: adminTheme.colors.accent,
    backgroundColor: adminTheme.colors.accentSoft,
  },
  deckCardTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  deckTitle: { fontSize: 15, fontWeight: '800', color: adminTheme.colors.textPrimary, flex: 1 },
  badgeRow: { flexDirection: 'row', gap: 6 },
  levelBadge: {
    backgroundColor: adminTheme.colors.infoBg,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: adminTheme.radius.pill,
  },
  levelBadgeText: { fontSize: 11, fontWeight: '800', color: adminTheme.colors.infoText },
  statusBadge: {
    backgroundColor: adminTheme.colors.successBg,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: adminTheme.radius.pill,
  },
  statusDraft: { backgroundColor: adminTheme.colors.chipBg },
  statusText: { fontSize: 11, fontWeight: '700', color: adminTheme.colors.successText },
  statusDraftText: { color: adminTheme.colors.textSecondary },
  deckDesc: { fontSize: 12, color: adminTheme.colors.textSecondary },
  deckFooter: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  deckMeta: { fontSize: 12, color: adminTheme.colors.textMuted },
  deckActions: { flexDirection: 'row', gap: 12 },
  linkAction: { fontSize: 12, fontWeight: '700', color: adminTheme.colors.accentHover },
  dangerLink: { color: adminTheme.colors.dangerText },
  emptyCard: {
    backgroundColor: adminTheme.colors.surface,
    borderRadius: adminTheme.radius.card,
    borderWidth: 1,
    borderColor: adminTheme.colors.border,
    padding: 28,
    alignItems: 'center',
  },
  emptyText: { fontSize: 13, color: adminTheme.colors.textMuted, textAlign: 'center' },
  detailCard: {
    backgroundColor: adminTheme.colors.surface,
    borderRadius: adminTheme.radius.card,
    borderWidth: 1,
    borderColor: adminTheme.colors.border,
    padding: 16,
    gap: 12,
  },
  detailHeader: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  detailTitle: { fontSize: 17, fontWeight: '800', color: adminTheme.colors.textPrimary },
  cardForm: { gap: 8, backgroundColor: adminTheme.colors.surfaceSubtle, padding: 12, borderRadius: 12 },
  formRow: { flexDirection: 'row', gap: 8, alignItems: 'center' },
  input: {
    backgroundColor: adminTheme.colors.surface,
    borderWidth: 1,
    borderColor: adminTheme.colors.border,
    borderRadius: adminTheme.radius.input,
    paddingHorizontal: 10,
    paddingVertical: 8,
    fontSize: 13,
    color: adminTheme.colors.textPrimary,
  },
  bulkBox: { gap: 8, backgroundColor: adminTheme.colors.surfaceSubtle, padding: 12, borderRadius: 12 },
  bulkHint: { fontSize: 12, color: adminTheme.colors.textSecondary },
  bulkInput: {
    minHeight: 110,
    backgroundColor: adminTheme.colors.surface,
    borderWidth: 1,
    borderColor: adminTheme.colors.border,
    borderRadius: adminTheme.radius.input,
    padding: 10,
    fontSize: 13,
    color: adminTheme.colors.textPrimary,
    textAlignVertical: 'top',
  },
  cardsScroll: { maxHeight: 420 },
  cardItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 9,
    borderBottomWidth: 1,
    borderBottomColor: adminTheme.colors.border,
  },
  cardIdx: { fontSize: 12, fontWeight: '700', color: adminTheme.colors.textMuted, width: 24 },
  cardWordText: { fontSize: 14, fontWeight: '700', color: adminTheme.colors.textPrimary },
  cardMeaningText: { fontSize: 13, color: adminTheme.colors.textSecondary },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.35)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  modalCard: {
    width: '100%',
    maxWidth: 460,
    backgroundColor: adminTheme.colors.surface,
    borderRadius: adminTheme.radius.card,
    padding: 20,
    gap: 12,
  },
  modalTitle: { fontSize: 17, fontWeight: '800', color: adminTheme.colors.textPrimary },
  chipRow: { flexDirection: 'row', gap: 8, flexWrap: 'wrap' },
  chip: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: adminTheme.radius.pill,
    backgroundColor: adminTheme.colors.chipBg,
  },
  chipActive: { backgroundColor: adminTheme.colors.accent },
  chipText: { fontSize: 12, fontWeight: '700', color: adminTheme.colors.textSecondary },
  chipTextActive: { color: '#FFFFFF' },
  modalActions: { flexDirection: 'row', justifyContent: 'flex-end', gap: 10, marginTop: 6 },
});
