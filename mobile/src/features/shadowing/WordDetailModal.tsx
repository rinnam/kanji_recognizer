import React, { useEffect, useState } from 'react';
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
import { nihongoTheme } from '../../theme/nihongo-theme';
import { VolumeIcon } from '../../components/AppIcons';
import type { AnalyzedToken } from './types';
import { speakJapanese } from '../../utils/speak-japanese';
import { readAuthSession } from '../auth/auth-store';
import { libraryEndpoint, loadLibrary } from '../../library-source';
import { saveServerCache } from '../../workspace-storage';

interface WordDetailModalProps {
  token: AnalyzedToken | null;
  onClose: () => void;
}

interface SimpleFolder {
  id: string;
  name: string;
}

interface DictionaryWordEntry {
  id: string;
  word: string;
  reading: string;
  meaningVi: string;
  meaningEn?: string;
  sinoVietnamese?: string | null;
  jlpt: string[];
  partsOfSpeech: string[];
  source: 'library' | 'jisho';
}

interface DictionaryKanjiEntry {
  kanji: string;
  strokeCount: number | null;
  jlpt: number | null;
  grade: number | null;
  onReadings: string[];
  kunReadings: string[];
  meaningsEn: string[];
  meaningsVi: string;
}

type JlptTag = 'N1' | 'N2' | 'N3' | 'N4' | 'N5';
const VALID_JLPT = new Set<JlptTag>(['N1', 'N2', 'N3', 'N4', 'N5']);

function resolveJlptLevel(jlpt: string[]): JlptTag | null {
  for (const raw of jlpt) {
    const normalized = raw.trim().toUpperCase() as JlptTag;
    if (VALID_JLPT.has(normalized)) return normalized;
  }
  return null;
}

const POS_LABELS: Record<string, { label: string; color: string; bg: string }> = {
  noun: { label: 'Danh từ (名詞)', color: '#234E78', bg: '#EDF4FA' },
  verb: { label: 'Động từ (動詞)', color: '#136B39', bg: '#EAF7EF' },
  adjective: { label: 'Tính từ (形容詞)', color: '#963657', bg: '#FDF1F5' },
  particle: { label: 'Trợ từ (助詞)', color: '#0E5F76', bg: '#EBF6F8' },
  adverb: { label: 'Phó từ (副詞)', color: '#8F5B0B', bg: '#FDF8E8' },
  conjunction: { label: 'Liên từ (接続詞)', color: '#4E3E7A', bg: '#F3F0FA' },
  symbol: { label: 'Ký hiệu (記号)', color: '#476152', bg: '#F4F9F5' },
  other: { label: 'Khác', color: '#476152', bg: '#F4F9F5' },
};

export function WordDetailModal({ token, onClose }: WordDetailModalProps) {
  const [activeTab, setActiveTab] = useState<'words' | 'kanji'>('words');
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [words, setWords] = useState<DictionaryWordEntry[]>([]);
  const [kanjiList, setKanjiList] = useState<DictionaryKanjiEntry[]>([]);

  // Save to flashcard state
  const [savingWord, setSavingWord] = useState<DictionaryWordEntry | null>(null);
  const [folders, setFolders] = useState<SimpleFolder[]>([]);
  const [existingVocabId, setExistingVocabId] = useState<string | null>(null);
  const [existingFolderIds, setExistingFolderIds] = useState<string[]>([]);
  const [loadingFolders, setLoadingFolders] = useState(false);
  const [savingBusy, setSavingBusy] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [savedNotice, setSavedNotice] = useState<string | null>(null);
  const [newFolderName, setNewFolderName] = useState('');

  useEffect(() => {
    if (!token) return;
    const lookupTerm = (token.base || token.surface || '').trim();
    if (!lookupTerm) return;

    const controller = new AbortController();
    setActiveTab('words');
    setLoading(true);
    setErrorMsg(null);
    setWords([]);
    setKanjiList([]);
    setSavingWord(null);
    setExistingVocabId(null);
    setExistingFolderIds([]);
    setSaveError(null);
    setSavedNotice(null);

    void (async () => {
      try {
        const session = await readAuthSession();
        if (controller.signal.aborted) return;
        const base = (libraryEndpoint || 'http://localhost:3000/api').replace(/\/+$/, '');
        const headers: Record<string, string> = {};
        if (session?.accessToken) headers.Authorization = `Bearer ${session.accessToken}`;
        const res = await fetch(`${base}/dictionary/search?q=${encodeURIComponent(lookupTerm)}`, {
          headers,
          signal: controller.signal,
        });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const data = (await res.json()) as {
          words?: DictionaryWordEntry[];
          kanji?: DictionaryKanjiEntry[];
        };
        if (controller.signal.aborted) return;
        const fetchedWords = data.words ?? [];
        const fetchedKanji = data.kanji ?? [];
        setWords(fetchedWords);
        setKanjiList(fetchedKanji);
        if (fetchedWords.length === 0 && fetchedKanji.length > 0) {
          setActiveTab('kanji');
        }
      } catch (err) {
        if (controller.signal.aborted) return;
        if (err instanceof Error && err.name === 'AbortError') return;
        setErrorMsg('Không kết nối được máy chủ từ điển.');
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    })();

    return () => controller.abort();
  }, [token]);

  if (!token) return null;

  const posInfo = POS_LABELS[token.pos] || POS_LABELS.other;

  const openSavePicker = async (entry: DictionaryWordEntry) => {
    setSavingWord(entry);
    setSavedNotice(null);
    setSaveError(null);
    setExistingVocabId(null);
    setExistingFolderIds([]);
    setNewFolderName('');
    setLoadingFolders(true);
    try {
      const controller = new AbortController();
      const lib = await loadLibrary(controller.signal);
      if (libraryEndpoint) {
        void saveServerCache(libraryEndpoint, lib).catch(() => undefined);
      }
      setFolders(lib.folders.filter((f) => !f.deletedAt).map((f) => ({ id: f.id, name: f.name })));
      const normalizedWord = entry.word.trim();
      const normalizedReading = (entry.reading ?? '').trim();
      const matchedVocab = lib.vocabularies.find(
        (v) =>
          !v.deletedAt &&
          (v.id === entry.id ||
            (v.word.trim() === normalizedWord && (v.reading ?? '').trim() === normalizedReading)),
      );
      setExistingVocabId(matchedVocab?.id ?? null);
      setExistingFolderIds(matchedVocab?.folderIds ?? []);
    } catch {
      setFolders([]);
      setSaveError('Không tải được danh sách thư mục. Bạn vẫn có thể tạo thư mục mới.');
    } finally {
      setLoadingFolders(false);
    }
  };

  const extractApiError = async (res: Response, fallback: string): Promise<string> => {
    try {
      const body = (await res.json()) as { message?: string; error?: string };
      return body.message || body.error || fallback;
    } catch {
      return fallback;
    }
  };

  const persistWordToFolder = async (entry: DictionaryWordEntry, folder: SimpleFolder): Promise<boolean> => {
    if (existingFolderIds.includes(folder.id)) {
      setSaveError(`Từ "${entry.word}" đã có trong bộ "${folder.name}".`);
      return false;
    }

    const session = await readAuthSession();
    const base = (libraryEndpoint || 'http://localhost:3000/api').replace(/\/+$/, '');
    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    if (session?.accessToken) headers.Authorization = `Bearer ${session.accessToken}`;

    let savedId = existingVocabId;
    let nextFolderIds = Array.from(new Set([...existingFolderIds, folder.id]));

    if (existingVocabId) {
      const res = await fetch(`${base}/vocabularies/${encodeURIComponent(existingVocabId)}`, {
        method: 'PATCH',
        headers,
        body: JSON.stringify({ folderIds: nextFolderIds }),
      });
      if (!res.ok) {
        const msg = await extractApiError(res, `Không thể thêm vào bộ này (HTTP ${res.status}).`);
        setSaveError(msg);
        return false;
      }
      const updated = (await res.json()) as { id?: string; folderIds?: string[] };
      if (updated.id) savedId = updated.id;
      if (Array.isArray(updated.folderIds)) nextFolderIds = updated.folderIds;
    } else {
      const res = await fetch(`${base}/vocabularies`, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          word: entry.word,
          reading: entry.reading || null,
          meaning: entry.meaningVi,
          sinoVietnamese: entry.sinoVietnamese ?? null,
          jlptLevel: resolveJlptLevel(entry.jlpt),
          folderIds: [folder.id],
        }),
      });
      if (res.status === 409) {
        setSaveError(`Từ "${entry.word}" đã có trong thư viện. Hãy quay lại và mở lại để đồng bộ bộ thẻ.`);
        return false;
      }
      if (!res.ok) {
        const msg = await extractApiError(res, `Không thể lưu từ này (HTTP ${res.status}).`);
        setSaveError(msg);
        return false;
      }
      const created = (await res.json()) as { id?: string; folderIds?: string[] };
      if (created.id) savedId = created.id;
      nextFolderIds = Array.isArray(created.folderIds) ? created.folderIds : [folder.id];
    }

    setExistingVocabId(savedId);
    setExistingFolderIds(nextFolderIds);
    setWords((prev) =>
      prev.map((w) => (w.id === entry.id ? { ...w, source: 'library' as const } : w)),
    );
    if (libraryEndpoint) {
      const syncController = new AbortController();
      void loadLibrary(syncController.signal)
        .then((fresh) => saveServerCache(libraryEndpoint!, fresh))
        .catch(() => undefined);
    }
    setSavedNotice(`Đã lưu "${entry.word}" vào bộ "${folder.name}".`);
    return true;
  };

  const handleSaveToFolder = async (folder: SimpleFolder) => {
    if (!savingWord || savingBusy) return;
    setSavingBusy(true);
    setSaveError(null);
    try {
      await persistWordToFolder(savingWord, folder);
    } catch {
      setSaveError('Không thể kết nối máy chủ để lưu từ.');
    } finally {
      setSavingBusy(false);
    }
  };

  const handleCreateAndSave = async () => {
    if (!savingWord || savingBusy) return;
    const name = newFolderName.trim();
    if (!name) {
      setSaveError('Vui lòng nhập tên thư mục mới.');
      return;
    }
    setSavingBusy(true);
    setSaveError(null);
    try {
      const existing = folders.find((f) => f.name.trim().toLowerCase() === name.toLowerCase());
      let targetFolder = existing;
      if (!targetFolder) {
        const session = await readAuthSession();
        const base = (libraryEndpoint || 'http://localhost:3000/api').replace(/\/+$/, '');
        const headers: Record<string, string> = { 'Content-Type': 'application/json' };
        if (session?.accessToken) headers.Authorization = `Bearer ${session.accessToken}`;
        const createRes = await fetch(`${base}/folders`, {
          method: 'POST',
          headers,
          body: JSON.stringify({ name }),
        });
        if (!createRes.ok) {
          const msg = await extractApiError(createRes, `Không thể tạo thư mục (HTTP ${createRes.status}).`);
          setSaveError(msg);
          return;
        }
        const created = (await createRes.json()) as { id: string; name: string };
        targetFolder = { id: created.id, name: created.name };
        setFolders((prev) => [...prev, targetFolder!]);
      }
      const saved = await persistWordToFolder(savingWord, targetFolder);
      if (saved) setNewFolderName('');
    } catch {
      setSaveError('Không thể tạo thư mục hoặc lưu từ.');
    } finally {
      setSavingBusy(false);
    }
  };

  return (
    <Modal visible={Boolean(token)} transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.overlay}>
        <Pressable style={styles.backdrop} onPress={onClose} />
        <View style={styles.card}>
        {/* Top Token Header */}
        <View style={styles.header}>
          <View style={styles.titleCol}>
            <View style={styles.titleRow}>
              <Text style={styles.surface}>{token.surface}</Text>
              <Pressable
                style={styles.ttsIconBtn}
                onPress={() => speakJapanese(token.surface)}
                accessibilityLabel="Nghe phát âm"
              >
                <VolumeIcon size={16} color={nihongoTheme.colors.accent} />
              </Pressable>
            </View>
            {token.reading && token.reading !== token.surface ? (
              <Text style={styles.reading}>{token.reading}</Text>
            ) : null}
          </View>
          <Pressable style={styles.closeBtn} onPress={onClose} accessibilityLabel="Đóng">
            <Text style={styles.closeText}>✕</Text>
          </Pressable>
        </View>

        <View style={styles.tokenMetaRow}>
          <View style={[styles.posBadge, { backgroundColor: posInfo.bg }]}>
            <Text style={[styles.posText, { color: posInfo.color }]}>{posInfo.label}</Text>
          </View>
          {token.base && token.base !== token.surface ? (
            <Text style={styles.baseTag}>Gốc: {token.base}</Text>
          ) : null}
        </View>

        {/* Tabs: Từ vựng & Hán tự */}
        <View style={styles.tabRow}>
          <Pressable
            style={[styles.tabBtn, activeTab === 'words' && styles.tabBtnActive]}
            onPress={() => {
              setActiveTab('words');
              setSavingWord(null);
            }}
          >
            <Text style={[styles.tabText, activeTab === 'words' && styles.tabTextActive]}>
              Từ vựng ({words.length})
            </Text>
          </Pressable>
          <Pressable
            style={[styles.tabBtn, activeTab === 'kanji' && styles.tabBtnActive]}
            onPress={() => {
              setActiveTab('kanji');
              setSavingWord(null);
            }}
          >
            <Text style={[styles.tabText, activeTab === 'kanji' && styles.tabTextActive]}>
              Hán tự ({kanjiList.length})
            </Text>
          </Pressable>
        </View>

        {savedNotice ? (
          <View style={styles.noticeBanner}>
            <Text style={styles.noticeText}>✓ {savedNotice}</Text>
          </View>
        ) : null}

        {/* Body Content */}
        <ScrollView
          style={styles.scrollBody}
          contentContainerStyle={styles.scrollContent}
          showsVerticalScrollIndicator
          nestedScrollEnabled
          keyboardShouldPersistTaps="handled"
        >
          {savingWord ? (
            <View style={styles.saveBox}>
              <View style={styles.saveBoxHeader}>
                <Text style={styles.saveBoxTitle}>Lưu &quot;{savingWord.word}&quot; vào thư mục</Text>
                <Pressable onPress={() => setSavingWord(null)}>
                  <Text style={styles.cancelLink}>Quay lại</Text>
                </Pressable>
              </View>

              {saveError ? <Text style={styles.errorText}>{saveError}</Text> : null}

              {loadingFolders ? (
                <ActivityIndicator color={nihongoTheme.colors.accent} size="small" />
              ) : (
                <View style={styles.folderList}>
                  {folders.map((folder) => {
                    const alreadySaved = existingFolderIds.includes(folder.id);
                    return (
                      <Pressable
                        key={folder.id}
                        style={[
                          styles.folderItem,
                          alreadySaved && styles.folderItemExisting,
                          savingBusy && !alreadySaved && { opacity: 0.6 },
                        ]}
                        disabled={savingBusy || alreadySaved}
                        onPress={() => void handleSaveToFolder(folder)}
                      >
                        <Text
                          style={[
                            styles.folderItemText,
                            alreadySaved && styles.folderItemTextExisting,
                          ]}
                          numberOfLines={1}
                        >
                          {folder.name}
                        </Text>
                        <View
                          style={
                            alreadySaved ? styles.folderStatusSavedBadge : styles.folderStatusAddBadge
                          }
                        >
                          <Text
                            style={
                              alreadySaved ? styles.folderStatusSavedText : styles.folderStatusAddText
                            }
                          >
                            {alreadySaved ? '✓ Đã có' : '+ Thêm'}
                          </Text>
                        </View>
                      </Pressable>
                    );
                  })}
                  {folders.length === 0 ? (
                    <Text style={styles.emptySmall}>Chưa có thư mục nào. Tạo thư mục mới bên dưới:</Text>
                  ) : null}
                </View>
              )}

              <View style={styles.newFolderRow}>
                <TextInput
                  value={newFolderName}
                  onChangeText={setNewFolderName}
                  onSubmitEditing={() => void handleCreateAndSave()}
                  placeholder="Tên thư mục mới..."
                  placeholderTextColor={nihongoTheme.colors.textMuted}
                  style={styles.newFolderInput}
                />
                <Pressable
                  style={[styles.newFolderBtn, savingBusy && { opacity: 0.6 }]}
                  disabled={savingBusy}
                  onPress={() => void handleCreateAndSave()}
                >
                  <Text style={styles.newFolderBtnText}>Tạo &amp; Lưu</Text>
                </Pressable>
              </View>
            </View>
          ) : loading ? (
            <View style={styles.centerState}>
              <ActivityIndicator color={nihongoTheme.colors.accent} />
              <Text style={styles.emptySmall}>Đang tra cứu từ điển...</Text>
            </View>
          ) : errorMsg ? (
            <View style={styles.centerState}>
              <Text style={styles.errorText}>{errorMsg}</Text>
            </View>
          ) : activeTab === 'words' ? (
            words.length === 0 ? (
              <View style={styles.centerState}>
                <Text style={styles.emptySmall}>Không tìm thấy mục từ điển cho &quot;{token.base || token.surface}&quot;.</Text>
              </View>
            ) : (
              <View style={styles.listGap}>
                {words.map((item) => (
                  <View key={item.id} style={styles.resultCard}>
                    <View style={styles.resultTop}>
                      <View style={styles.wordBlock}>
                        <Text style={styles.wordText}>{item.word}</Text>
                        {item.reading && item.reading !== item.word ? (
                          <Text style={styles.wordReading}>{item.reading}</Text>
                        ) : null}
                      </View>
                      <View style={styles.badgeRow}>
                        {item.source === 'library' ? (
                          <View style={styles.libBadge}>
                            <Text style={styles.libBadgeText}>Trong thư viện</Text>
                          </View>
                        ) : null}
                        {item.jlpt.map((lvl) => (
                          <View key={lvl} style={styles.jlptBadge}>
                            <Text style={styles.jlptBadgeText}>{lvl}</Text>
                          </View>
                        ))}
                      </View>
                    </View>

                    {item.sinoVietnamese ? (
                      <Text style={styles.sinoText}>Hán Việt: {item.sinoVietnamese}</Text>
                    ) : null}

                    <Text style={styles.meaningVi}>{item.meaningVi}</Text>
                    {item.meaningEn && item.meaningEn !== item.meaningVi ? (
                      <Text style={styles.meaningEn}>{item.meaningEn}</Text>
                    ) : null}

                    <View style={styles.cardFooter}>
                      <Text style={styles.footerPos}>{item.partsOfSpeech.join(' · ')}</Text>
                      <View style={styles.footerActions}>
                        <Pressable
                          style={styles.miniActionBtn}
                          onPress={() => speakJapanese(item.reading || item.word)}
                        >
                          <Text style={styles.miniActionText}>🔊 Nghe</Text>
                        </Pressable>
                        <Pressable
                          style={styles.saveActionBtn}
                          onPress={() => void openSavePicker(item)}
                        >
                          <Text style={styles.saveActionText}>
                            {item.source === 'library' ? '+ Lưu thêm bộ' : '+ Lưu Flashcard'}
                          </Text>
                        </Pressable>
                      </View>
                    </View>
                  </View>
                ))}
              </View>
            )
          ) : kanjiList.length === 0 ? (
            <View style={styles.centerState}>
              <Text style={styles.emptySmall}>Từ này không chứa chữ Hán.</Text>
            </View>
          ) : (
            <View style={styles.listGap}>
              {kanjiList.map((k) => (
                <View key={k.kanji} style={styles.kanjiCard}>
                  <View style={styles.kanjiHeader}>
                    <View style={styles.kanjiGlyphBox}>
                      <Text style={styles.kanjiGlyph}>{k.kanji}</Text>
                    </View>
                    <View style={styles.kanjiMeta}>
                      <Text style={styles.meaningVi}>{k.meaningsVi}</Text>
                      {k.meaningsEn.length > 0 ? (
                        <Text style={styles.meaningEn}>{k.meaningsEn.join(', ')}</Text>
                      ) : null}
                      <View style={styles.badgeRow}>
                        {k.strokeCount ? (
                          <View style={styles.metaPill}>
                            <Text style={styles.metaPillText}>{k.strokeCount} nét</Text>
                          </View>
                        ) : null}
                        {k.jlpt ? (
                          <View style={styles.jlptBadge}>
                            <Text style={styles.jlptBadgeText}>JLPT N{k.jlpt}</Text>
                          </View>
                        ) : null}
                        {k.grade ? (
                          <View style={styles.metaPill}>
                            <Text style={styles.metaPillText}>Lớp {k.grade}</Text>
                          </View>
                        ) : null}
                      </View>
                    </View>
                  </View>

                  <View style={styles.readingsBox}>
                    <View style={styles.readingLine}>
                      <Text style={styles.readingLabel}>On&apos;yomi:</Text>
                      <Text style={styles.readingValues}>
                        {k.onReadings.length > 0 ? k.onReadings.join(' · ') : '—'}
                      </Text>
                    </View>
                    <View style={styles.readingLine}>
                      <Text style={styles.readingLabel}>Kun&apos;yomi:</Text>
                      <Text style={styles.readingValues}>
                        {k.kunReadings.length > 0 ? k.kunReadings.join(' · ') : '—'}
                      </Text>
                    </View>
                  </View>
                </View>
              ))}
            </View>
          )}
        </ScrollView>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 16,
  },
  backdrop: {
    ...StyleSheet.absoluteFill,
    backgroundColor: nihongoTheme.colors.backdrop,
  },
  card: {
    width: '100%',
    maxWidth: 480,
    maxHeight: '85%',
    alignSelf: 'center',
    backgroundColor: nihongoTheme.colors.surface,
    borderRadius: nihongoTheme.radius.card,
    padding: 18,
    gap: 10,
    borderWidth: 1.5,
    borderColor: nihongoTheme.colors.borderWarm,
    ...nihongoTheme.shadow.dock,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
  },
  titleCol: {
    flex: 1,
    gap: 2,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  surface: {
    fontSize: 26,
    fontWeight: '800',
    color: nihongoTheme.colors.textPrimary,
  },
  ttsIconBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: nihongoTheme.colors.accentSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  reading: {
    fontSize: 14,
    fontWeight: '600',
    color: nihongoTheme.colors.accent,
  },
  closeBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: nihongoTheme.colors.chipNeutralBg,
    justifyContent: 'center',
    alignItems: 'center',
  },
  closeText: {
    fontSize: 14,
    fontWeight: '700',
    color: nihongoTheme.colors.textSecondary,
  },
  tokenMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 8,
  },
  posBadge: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: nihongoTheme.radius.pill,
  },
  posText: {
    fontSize: 12,
    fontWeight: '700',
  },
  baseTag: {
    fontSize: 12,
    fontWeight: '700',
    color: nihongoTheme.colors.textSecondary,
  },
  tabRow: {
    flexDirection: 'row',
    gap: 8,
    borderBottomWidth: 1,
    borderBottomColor: nihongoTheme.colors.borderLight,
    paddingBottom: 8,
  },
  tabBtn: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: nihongoTheme.radius.pill,
    backgroundColor: nihongoTheme.colors.chipNeutralBg,
  },
  tabBtnActive: {
    backgroundColor: nihongoTheme.colors.accent,
  },
  tabText: {
    fontSize: 12,
    fontWeight: '700',
    color: nihongoTheme.colors.textSecondary,
  },
  tabTextActive: {
    color: '#FFFFFF',
  },
  noticeBanner: {
    backgroundColor: nihongoTheme.colors.successBg,
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 7,
  },
  noticeText: {
    fontSize: 12,
    fontWeight: '700',
    color: nihongoTheme.colors.successText,
  },
  scrollBody: {
    flexShrink: 1,
  },
  scrollContent: {
    paddingBottom: 6,
  },
  centerState: {
    paddingVertical: 24,
    alignItems: 'center',
    gap: 8,
  },
  emptySmall: {
    fontSize: 13,
    color: nihongoTheme.colors.textMuted,
    textAlign: 'center',
  },
  errorText: {
    fontSize: 13,
    color: nihongoTheme.colors.dangerText,
    fontWeight: '600',
  },
  listGap: {
    gap: 10,
  },
  resultCard: {
    backgroundColor: nihongoTheme.colors.surfaceSubtle,
    borderRadius: 14,
    padding: 12,
    borderWidth: 1,
    borderColor: nihongoTheme.colors.borderWarm,
    gap: 6,
  },
  resultTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    gap: 8,
  },
  wordBlock: {
    flex: 1,
    gap: 1,
  },
  wordText: {
    fontSize: 18,
    fontWeight: '800',
    color: nihongoTheme.colors.textPrimary,
  },
  wordReading: {
    fontSize: 13,
    fontWeight: '600',
    color: nihongoTheme.colors.accentHover,
  },
  badgeRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 4,
  },
  libBadge: {
    backgroundColor: nihongoTheme.colors.successBg,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: nihongoTheme.radius.pill,
  },
  libBadgeText: {
    fontSize: 11,
    fontWeight: '700',
    color: nihongoTheme.colors.successText,
  },
  jlptBadge: {
    backgroundColor: nihongoTheme.colors.accentSoft,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: nihongoTheme.radius.pill,
  },
  jlptBadgeText: {
    fontSize: 11,
    fontWeight: '800',
    color: nihongoTheme.colors.accentHover,
  },
  sinoText: {
    fontSize: 12,
    fontWeight: '700',
    color: nihongoTheme.colors.accentHover,
  },
  meaningVi: {
    fontSize: 14,
    fontWeight: '700',
    color: nihongoTheme.colors.textPrimary,
    lineHeight: 20,
  },
  meaningEn: {
    fontSize: 12,
    color: nihongoTheme.colors.textSecondary,
    lineHeight: 17,
  },
  cardFooter: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: 4,
    paddingTop: 6,
    borderTopWidth: 1,
    borderTopColor: nihongoTheme.colors.borderLight,
  },
  footerPos: {
    fontSize: 11,
    color: nihongoTheme.colors.textMuted,
    flexShrink: 1,
  },
  footerActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  miniActionBtn: {
    backgroundColor: nihongoTheme.colors.chipNeutralBg,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: nihongoTheme.radius.pill,
  },
  miniActionText: {
    fontSize: 12,
    fontWeight: '700',
    color: nihongoTheme.colors.textPrimary,
  },
  saveActionBtn: {
    backgroundColor: nihongoTheme.colors.accent,
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: nihongoTheme.radius.pill,
  },
  saveActionText: {
    fontSize: 12,
    fontWeight: '800',
    color: '#FFFFFF',
  },
  kanjiCard: {
    backgroundColor: nihongoTheme.colors.surfaceSubtle,
    borderRadius: 14,
    padding: 12,
    borderWidth: 1,
    borderColor: nihongoTheme.colors.borderWarm,
    gap: 10,
  },
  kanjiHeader: {
    flexDirection: 'row',
    gap: 12,
    alignItems: 'flex-start',
  },
  kanjiGlyphBox: {
    width: 54,
    height: 54,
    borderRadius: 14,
    backgroundColor: nihongoTheme.colors.accentSoft,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: nihongoTheme.colors.accentDisabled,
  },
  kanjiGlyph: {
    fontSize: 28,
    fontWeight: '800',
    color: nihongoTheme.colors.accentHover,
  },
  kanjiMeta: {
    flex: 1,
    gap: 5,
  },
  metaPill: {
    backgroundColor: nihongoTheme.colors.chipNeutralBg,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: nihongoTheme.radius.pill,
  },
  metaPillText: {
    fontSize: 11,
    fontWeight: '700',
    color: nihongoTheme.colors.textSecondary,
  },
  readingsBox: {
    backgroundColor: nihongoTheme.colors.surface,
    borderRadius: 10,
    padding: 8,
    gap: 4,
  },
  readingLine: {
    flexDirection: 'row',
    gap: 6,
  },
  readingLabel: {
    fontSize: 12,
    fontWeight: '700',
    color: nihongoTheme.colors.textSecondary,
    width: 72,
  },
  readingValues: {
    fontSize: 12,
    fontWeight: '600',
    color: nihongoTheme.colors.textPrimary,
    flex: 1,
  },
  saveBox: {
    gap: 10,
  },
  saveBoxHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  saveBoxTitle: {
    fontSize: 14,
    fontWeight: '800',
    color: nihongoTheme.colors.textPrimary,
  },
  cancelLink: {
    fontSize: 13,
    fontWeight: '700',
    color: nihongoTheme.colors.accentHover,
  },
  folderList: {
    gap: 6,
  },
  folderItem: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 10,
    backgroundColor: nihongoTheme.colors.surfaceSubtle,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: nihongoTheme.colors.borderWarm,
  },
  folderItemExisting: {
    backgroundColor: nihongoTheme.colors.successBg,
    borderColor: nihongoTheme.colors.successBorder,
  },
  folderItemText: {
    flex: 1,
    fontSize: 13,
    fontWeight: '700',
    color: nihongoTheme.colors.textPrimary,
  },
  folderItemTextExisting: {
    color: nihongoTheme.colors.successText,
  },
  folderStatusSavedBadge: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 999,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: nihongoTheme.colors.successBorder,
  },
  folderStatusSavedText: {
    fontSize: 11.5,
    fontWeight: '700',
    color: nihongoTheme.colors.successText,
  },
  folderStatusAddBadge: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 999,
    backgroundColor: nihongoTheme.colors.accentSoft,
    borderWidth: 1,
    borderColor: nihongoTheme.colors.accentBorder,
  },
  folderStatusAddText: {
    fontSize: 11.5,
    fontWeight: '700',
    color: nihongoTheme.colors.accent,
  },
  newFolderRow: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 4,
  },
  newFolderInput: {
    flex: 1,
    backgroundColor: nihongoTheme.colors.surfaceSubtle,
    borderWidth: 1,
    borderColor: nihongoTheme.colors.borderWarm,
    borderRadius: nihongoTheme.radius.button,
    paddingHorizontal: 10,
    paddingVertical: 8,
    fontSize: 13,
    color: nihongoTheme.colors.textPrimary,
  },
  newFolderBtn: {
    backgroundColor: nihongoTheme.colors.accent,
    borderRadius: nihongoTheme.radius.button,
    paddingHorizontal: 14,
    justifyContent: 'center',
  },
  newFolderBtnText: {
    fontSize: 13,
    fontWeight: '800',
    color: '#FFFFFF',
  },
});
