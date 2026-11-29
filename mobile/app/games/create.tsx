import React, { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Switch, Text, TextInput, View } from 'react-native';
import { useRouter } from 'expo-router';
import { AppShell } from '../../src/components/AppShell';
import { TopHeader } from '../../src/components/TopHeader';
import { nihongoTheme } from '../../src/theme/nihongo-theme';
import { libraryEndpoint } from '../../src/library-source';
import { readAuthSession } from '../../src/features/auth/auth-store';

interface DeckInfo {
  id: string;
  name: string;
  count: number;
  category: 'personal' | 'public';
  jlptLevel?: string;
}

export default function CreateKotobaRoomScreen() {
  const router = useRouter();
  const [name, setName] = useState('');
  const [isPrivate, setIsPrivate] = useState(false);
  const [mode, setMode] = useState<'reading' | 'meaning' | 'mixed'>('reading');
  const [scoreLimit, setScoreLimit] = useState(15);
  const [answerTimeSec, setAnswerTimeSec] = useState(15);
  const [delaySec, setDelaySec] = useState(3);
  const [decks, setDecks] = useState<DeckInfo[]>([]);
  const [selectedDecks, setSelectedDecks] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);

  const apiBase = (libraryEndpoint || 'http://localhost:3000/api').replace(/\/+$/, '');

  useEffect(() => {
    void (async () => {
      try {
        const session = await readAuthSession();
        const headers: Record<string, string> = {};
        if (session?.accessToken) headers.Authorization = `Bearer ${session.accessToken}`;
        const r = await fetch(`${apiBase}/games/decks`, { headers });
        const d = (await r.json()) as { decks?: DeckInfo[] };
        const fetched = d.decks ?? [];
        setDecks(fetched);
        if (fetched.length > 0) {
          setSelectedDecks([fetched[0].id]);
        }
      } catch {
        // ignore
      }
    })();
  }, [apiBase]);

  const toggleDeck = (id: string) => {
    setSelectedDecks((prev) => {
      if (prev.includes(id)) {
        const next = prev.filter((x) => x !== id);
        return next.length > 0 ? next : [id];
      }
      return [...prev, id];
    });
  };

  const handleCreate = async () => {
    setBusy(true);
    try {
      const session = await readAuthSession();
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (session?.accessToken) headers.Authorization = `Bearer ${session.accessToken}`;
      const resp = await fetch(`${apiBase}/games/rooms`, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          name: name.trim() || undefined,
          isPrivate,
          mode,
          deckIds: selectedDecks,
          scoreLimit,
          answerTimeSec,
          delaySec,
        }),
      });
      const data = (await resp.json()) as { room?: { code: string } };
      if (data.room?.code) {
        router.replace(`/games/${data.room.code}`);
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <AppShell>
      <TopHeader mode="subpage" title="Tạo phòng Kotoba" subtitle="Cấu hình bộ từ & luật thi đấu" />

      <View style={styles.card}>
        <Text style={styles.label}>Tên phòng</Text>
        <TextInput
          value={name}
          onChangeText={setName}
          placeholder="Ví dụ: Đấu tốc độ N3..."
          placeholderTextColor={nihongoTheme.colors.textMuted}
          style={styles.input}
        />

        <View style={styles.rowBetween}>
          <Text style={styles.label}>Phòng riêng tư (chỉ vào bằng mã)</Text>
          <Switch
            value={isPrivate}
            onValueChange={setIsPrivate}
            trackColor={{ false: nihongoTheme.colors.trackNeutral, true: nihongoTheme.colors.accent }}
          />
        </View>

        <Text style={styles.label}>Chế độ câu hỏi</Text>
        <View style={styles.chipsRow}>
          {(
            [
              ['reading', 'Đọc (Kanji → Kana/Romaji)'],
              ['meaning', 'Nghĩa (Nhật → Việt)'],
              ['mixed', 'Trộn cả 2'],
            ] as const
          ).map(([k, lbl]) => (
            <Pressable key={k} style={[styles.chip, mode === k && styles.chipActive]} onPress={() => setMode(k)}>
              <Text style={[styles.chipText, mode === k && styles.chipTextActive]}>{lbl}</Text>
            </Pressable>
          ))}
        </View>

        <Text style={styles.label}>Điểm thắng (Score limit)</Text>
        <View style={styles.chipsRow}>
          {[10, 15, 20, 30, 50].map((v) => (
            <Pressable
              key={v}
              style={[styles.chip, scoreLimit === v && styles.chipActive]}
              onPress={() => setScoreLimit(v)}
            >
              <Text style={[styles.chipText, scoreLimit === v && styles.chipTextActive]}>{v} điểm</Text>
            </Pressable>
          ))}
        </View>

        <Text style={styles.label}>Thời gian mỗi câu</Text>
        <View style={styles.chipsRow}>
          {[10, 15, 20, 30].map((v) => (
            <Pressable
              key={v}
              style={[styles.chip, answerTimeSec === v && styles.chipActive]}
              onPress={() => setAnswerTimeSec(v)}
            >
              <Text style={[styles.chipText, answerTimeSec === v && styles.chipTextActive]}>{v} giây</Text>
            </Pressable>
          ))}
        </View>

        <Text style={styles.label}>Nghỉ giữa 2 câu</Text>
        <View style={styles.chipsRow}>
          {[2, 3, 5].map((v) => (
            <Pressable
              key={v}
              style={[styles.chip, delaySec === v && styles.chipActive]}
              onPress={() => setDelaySec(v)}
            >
              <Text style={[styles.chipText, delaySec === v && styles.chipTextActive]}>{v} giây</Text>
            </Pressable>
          ))}
        </View>

        <Text style={styles.label}>Chọn bộ từ ({selectedDecks.length} bộ đang chọn)</Text>

        {decks.some((d) => d.category === 'personal') ? (
          <>
            <Text style={styles.subLabel}>Bộ từ của bản thân</Text>
            <View style={styles.chipsRow}>
              {decks
                .filter((d) => d.category === 'personal')
                .map((d) => {
                  const active = selectedDecks.includes(d.id);
                  return (
                    <Pressable key={d.id} style={[styles.chip, active && styles.chipActive]} onPress={() => toggleDeck(d.id)}>
                      <Text style={[styles.chipText, active && styles.chipTextActive]}>
                        {d.name} ({d.count})
                      </Text>
                    </Pressable>
                  );
                })}
            </View>
          </>
        ) : null}

        {decks.some((d) => d.category === 'public') ? (
          <>
            <Text style={styles.subLabel}>Bộ từ Public</Text>
            <View style={styles.chipsRow}>
              {decks
                .filter((d) => d.category === 'public')
                .map((d) => {
                  const active = selectedDecks.includes(d.id);
                  return (
                    <Pressable key={d.id} style={[styles.chip, active && styles.chipActive]} onPress={() => toggleDeck(d.id)}>
                      <Text style={[styles.chipText, active && styles.chipTextActive]}>
                        {d.jlptLevel ? `[${d.jlptLevel}] ` : ''}{d.name} ({d.count})
                      </Text>
                    </Pressable>
                  );
                })}
            </View>
          </>
        ) : null}

        {decks.length === 0 ? (
          <Text style={styles.subLabel}>Chưa có bộ từ cá nhân hoặc bộ từ Public nào.</Text>
        ) : null}

        <Pressable style={styles.primaryBtn} onPress={() => void handleCreate()} disabled={busy}>
          <Text style={styles.primaryBtnText}>{busy ? 'Đang tạo phòng…' : 'Tạo phòng & Vào sảnh →'}</Text>
        </Pressable>
      </View>
    </AppShell>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: nihongoTheme.colors.surface,
    borderRadius: nihongoTheme.radius.card,
    borderWidth: 1,
    borderColor: nihongoTheme.colors.borderWarm,
    padding: 20,
    gap: 12,
    ...nihongoTheme.shadow.card,
  },
  label: {
    fontSize: 13,
    fontWeight: '800',
    color: nihongoTheme.colors.textPrimary,
    marginTop: 4,
  },
  subLabel: {
    fontSize: 12,
    fontWeight: '700',
    color: nihongoTheme.colors.textSecondary,
  },
  rowBetween: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  input: {
    backgroundColor: nihongoTheme.colors.surfaceSubtle,
    borderWidth: 1,
    borderColor: nihongoTheme.colors.borderWarm,
    borderRadius: nihongoTheme.radius.button,
    paddingHorizontal: 14,
    paddingVertical: 11,
    color: nihongoTheme.colors.textPrimary,
  },
  chipsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  chip: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: nihongoTheme.radius.pill,
    backgroundColor: nihongoTheme.colors.chipNeutralBg,
  },
  chipActive: {
    backgroundColor: nihongoTheme.colors.accent,
  },
  chipText: {
    fontSize: 12,
    fontWeight: '700',
    color: nihongoTheme.colors.textSecondary,
  },
  chipTextActive: {
    color: '#FFFFFF',
  },
  primaryBtn: {
    marginTop: 8,
    backgroundColor: nihongoTheme.colors.accent,
    borderRadius: nihongoTheme.radius.button,
    paddingVertical: 14,
    alignItems: 'center',
  },
  primaryBtnText: {
    color: '#FFFFFF',
    fontWeight: '800',
    fontSize: 15,
  },
});
