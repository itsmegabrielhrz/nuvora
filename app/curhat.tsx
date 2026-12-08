import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  FlatList,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  Share,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from 'react-native';
import * as FileSystem from 'expo-file-system';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  FileText,
  Heart,
  Lock,
  RefreshCw,
  Send,
  Share2,
  Sparkles,
  Trash2,
} from 'lucide-react-native';
import { apiRequest } from '@/api/client';
import { useAppStore } from '@/store/useAppStore';
import { Radius, useNuvoraTheme } from '@/theme/tokens';

type CurhatMode = 'listen' | 'understand' | 'solution';
type CurhatRequestMode = CurhatMode | 'summary';

interface CrisisContact {
  label: string;
  detail: string;
}

interface CrisisSupport {
  title: string;
  message: string;
  contacts?: CrisisContact[];
}

interface CurhatMessage {
  id: string;
  role: 'user' | 'model';
  text: string;
  isWelcome?: boolean;
  isSummary?: boolean;
  isSummaryReq?: boolean;
  crisis?: CrisisSupport | null;
}

interface CurhatStatusResponse {
  ok: boolean;
  configured: boolean;
  model?: string;
  max_chars?: number;
}

interface CurhatReplyResponse {
  ok: boolean;
  reply?: string;
  mode?: string;
  model?: string;
  error?: string;
  reason?: string;
  crisis_support?: CrisisSupport | null;
}

const MODES: Array<{ key: CurhatMode; label: string }> = [
  { key: 'listen', label: 'Dengarkan aku' },
  { key: 'understand', label: 'Bantu memahami' },
  { key: 'solution', label: 'Cari solusi' },
];

const STARTERS: Array<{ label: string; text: string }> = [
  {
    label: 'Hari ini terasa melelahkan sekali',
    text: 'Hari ini rasanya melelahkan sekali, aku cuma ingin cerita sebentar.',
  },
  {
    label: 'Pikiran penuh & bingung mulai dari mana',
    text: 'Kepalaku lagi penuh banyak pikiran dan bingung harus mulai dari mana.',
  },
  {
    label: 'Butuh sudut pandang keputusan berat',
    text: 'Aku sedang menghadapi keputusan yang cukup berat, boleh bantu lihat sudut pandangnya pelan-pelan?',
  },
];

const MAX_HISTORY_SEND = 10;

function makeWelcomeMessage(displayName?: string): CurhatMessage {
  const name = (displayName || '').trim();
  const greet = name ? `Hai ${name}, selamat datang di ruang cerita NUVORA.` : 'Hai, selamat datang di ruang cerita NUVORA.';
  return {
    id: 'welcome',
    role: 'model',
    isWelcome: true,
    text: `${greet} Kalau hari ini terasa penuh, lelah, bingung, atau kamu sekadar ingin meluapkan isi pikiran, ceritakan saja pelan-pelan di sini.\n\nKamu ingin aku sekadar mendengarkan, membantu merapikan pikiran, atau memikirkan langkah kecil bersama?`,
  };
}

export default function CurhatBotScreen() {
  const user = useAppStore((s) => s.user);
  const theme = useAppStore((s) => s.theme);
  const palette = useNuvoraTheme(theme);
  const insets = useSafeAreaInsets();

  const storagePath = useMemo(() => {
    const baseDir = FileSystem.documentDirectory || FileSystem.cacheDirectory || '';
    const uid = (user?.id || 'guest').replace(/[^a-zA-Z0-9_-]/g, '');
    return baseDir ? `${baseDir}nuvora_curhat_local_${uid}.json` : '';
  }, [user?.id]);

  const [configured, setConfigured] = useState<boolean | null>(null);
  const [maxChars, setMaxChars] = useState(1200);
  const [mode, setMode] = useState<CurhatMode>('listen');
  const [persistLocal, setPersistLocal] = useState(false);
  const [messages, setMessages] = useState<CurhatMessage[]>(() => [makeWelcomeMessage(user?.display_name)]);
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [lastFailed, setLastFailed] = useState<{ text: string; mode: CurhatRequestMode } | null>(null);

  const listRef = useRef<FlatList<CurhatMessage>>(null);
  const inFlightRef = useRef(false);

  // Fetch non-sensitive Gemini readiness status
  useEffect(() => {
    let active = true;
    apiRequest<CurhatStatusResponse>('/curhat/status', { fresh: true })
      .then((res) => {
        if (!active) return;
        setConfigured(Boolean(res.configured));
        if (typeof res.max_chars === 'number' && res.max_chars >= 200) {
          setMaxChars(res.max_chars);
        }
      })
      .catch(() => {
        if (active) setConfigured(false);
      });
    return () => {
      active = false;
    };
  }, []);

  // Load opted-in device-only history if present
  useEffect(() => {
    let active = true;
    if (!storagePath) return;
    FileSystem.getInfoAsync(storagePath)
      .then(async (info) => {
        if (!active || !info.exists) return;
        const raw = await FileSystem.readAsStringAsync(storagePath);
        const parsed = JSON.parse(raw) as CurhatMessage[];
        if (active && Array.isArray(parsed) && parsed.length > 0) {
          const valid = parsed.filter(
            (m) => m && (m.role === 'user' || m.role === 'model') && typeof m.text === 'string' && m.text.trim() !== ''
          );
          if (valid.length > 0) {
            setPersistLocal(true);
            setMessages([makeWelcomeMessage(user?.display_name), ...valid.slice(-20)]);
          }
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [storagePath, user?.display_name]);

  const saveLocalHistory = useCallback(
    async (list: CurhatMessage[], shouldPersist: boolean) => {
      if (!storagePath) return;
      try {
        if (!shouldPersist) {
          await FileSystem.deleteAsync(storagePath, { idempotent: true });
          return;
        }
        const turns = list.filter((m) => !m.isWelcome).slice(-20);
        if (turns.length === 0) {
          await FileSystem.deleteAsync(storagePath, { idempotent: true });
        } else {
          await FileSystem.writeAsStringAsync(storagePath, JSON.stringify(turns));
        }
      } catch {
        // Non-fatal storage issue
      }
    },
    [storagePath]
  );

  const togglePersist = useCallback(
    (next: boolean) => {
      setPersistLocal(next);
      saveLocalHistory(messages, next).catch(() => {});
    },
    [messages, saveLocalHistory]
  );

  const scrollToEnd = useCallback(() => {
    setTimeout(() => {
      listRef.current?.scrollToEnd({ animated: true });
    }, 80);
  }, []);

  const hasTurns = useMemo(() => messages.some((m) => !m.isWelcome), [messages]);
  const hasExchange = useMemo(() => messages.some((m) => !m.isWelcome && m.role === 'model'), [messages]);

  const sendTurn = useCallback(
    async (rawText: string, targetMode: CurhatRequestMode, skipUserAppend = false) => {
      if (inFlightRef.current) return;

      const isSummary = targetMode === 'summary';
      const trimmed = rawText.trim();
      if (!isSummary && trimmed === '') {
        setErrorMsg('Tuliskan sedikit cerita atau perasaanmu terlebih dahulu.');
        setLastFailed(null);
        return;
      }
      if (trimmed.length > maxChars) {
        setErrorMsg(`Pesan melebihi batas ${maxChars} karakter.`);
        setLastFailed(null);
        return;
      }

      setErrorMsg(null);
      setLastFailed(null);

      const priorHistory = messages
        .filter((m) => !m.isWelcome && !m.isSummary && !m.isSummaryReq)
        .slice(-MAX_HISTORY_SEND)
        .map((m) => ({ role: m.role, text: m.text }));

      let nextList = messages;
      if (!skipUserAppend) {
        const userBubble: CurhatMessage = {
          id: `u_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          role: 'user',
          text: isSummary ? 'Boleh bantu ringkas percakapan kita sejauh ini?' : trimmed,
          isSummaryReq: isSummary,
        };
        nextList = [...messages, userBubble];
        setMessages(nextList);
        if (!isSummary) {
          setInput('');
        }
      }

      inFlightRef.current = true;
      setSending(true);
      scrollToEnd();

      try {
        const res = await apiRequest<CurhatReplyResponse>('/curhat', {
          method: 'POST',
          timeoutMs: 28000,
          body: {
            message: isSummary ? '' : trimmed,
            mode: targetMode,
            history: priorHistory,
          },
        });

        const replyText = String(res.reply || '').trim();
        if (!replyText) {
          throw new Error('AI belum menghasilkan balasan. Coba kirim ulang sebentar lagi.');
        }

        const botBubble: CurhatMessage = {
          id: `b_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          role: 'model',
          text: replyText,
          isSummary,
          crisis: res.crisis_support || null,
        };
        const updated = [...nextList, botBubble];
        setMessages(updated);
        saveLocalHistory(updated, persistLocal).catch(() => {});
        scrollToEnd();
      } catch (err: any) {
        const status = Number(err?.status || 0);
        const msg = err?.message || 'Layanan AI sedang mengalami kendala sementara. Coba lagi sebentar.';
        setErrorMsg(msg);
        if (status !== 503 && status !== 401) {
          setLastFailed({ text: trimmed, mode: targetMode });
        }
      } finally {
        inFlightRef.current = false;
        setSending(false);
      }
    },
    [maxChars, messages, persistLocal, saveLocalHistory, scrollToEnd]
  );

  const handleReset = useCallback(() => {
    if (inFlightRef.current) return;
    const resetList = [makeWelcomeMessage(user?.display_name)];
    setMessages(resetList);
    setErrorMsg(null);
    setLastFailed(null);
    saveLocalHistory([], false).catch(() => {});
  }, [saveLocalHistory, user?.display_name]);

  const handleClearHistory = useCallback(() => {
    if (inFlightRef.current) return;
    setPersistLocal(false);
    setMessages([makeWelcomeMessage(user?.display_name)]);
    setErrorMsg(null);
    setLastFailed(null);
    saveLocalHistory([], false).catch(() => {});
  }, [saveLocalHistory, user?.display_name]);

  const handleShareText = useCallback((text: string, isSummary?: boolean) => {
    Share.share({
      title: isSummary ? 'Ringkasan Teman Cerita NUVORA' : 'Catatan Teman Cerita NUVORA',
      message: text,
    }).catch(() => {
      Alert.alert('Gagal', 'Tidak dapat membagikan atau menyalin teks saat ini.');
    });
  }, []);

  const renderMessage = useCallback(
    ({ item }: { item: CurhatMessage }) => {
      const isUser = item.role === 'user';
      return (
        <View style={[styles.msgWrap, isUser ? styles.msgWrapUser : styles.msgWrapBot]}>
          <Text style={[styles.msgLabel, { color: palette.muted }]}>
            {isUser
              ? item.isSummaryReq
                ? 'Kamu · Minta ringkasan'
                : 'Kamu'
              : item.isWelcome
                ? 'Teman Cerita · Pembuka'
                : item.isSummary
                  ? 'Teman Cerita · Ringkasan'
                  : 'Teman Cerita · Gemini'}
          </Text>
          <View
            style={[
              styles.bubble,
              isUser
                ? { backgroundColor: palette.violet, borderTopRightRadius: 6 }
                : {
                    backgroundColor: palette.surface,
                    borderColor: palette.border,
                    borderWidth: 1,
                    borderTopLeftRadius: 6,
                  },
            ]}
          >
            <Text selectable style={[styles.bubbleText, { color: isUser ? '#FFFFFF' : palette.text }]}>
              {item.text}
            </Text>
          </View>

          {!isUser && !item.isWelcome && (
            <Pressable
              onPress={() => handleShareText(item.text, item.isSummary)}
              style={[styles.copyBtn, { backgroundColor: palette.surface, borderColor: palette.border }]}
              accessibilityLabel={item.isSummary ? 'Salin atau bagikan ringkasan' : 'Salin atau bagikan jawaban'}
            >
              <Share2 size={12} color={palette.muted} />
              <Text style={{ color: palette.muted, fontSize: 11, fontWeight: '600' }}>
                {item.isSummary ? 'Salin / Bagikan ringkasan' : 'Salin / Bagikan'}
              </Text>
            </Pressable>
          )}

          {item.crisis && (
            <View style={[styles.crisisCard, { backgroundColor: palette.dangerSoft, borderColor: palette.danger }]}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 4 }}>
                <Heart size={14} color={palette.danger} />
                <Text style={{ color: palette.danger, fontWeight: '800', fontSize: 13, flex: 1 }}>
                  {item.crisis.title}
                </Text>
              </View>
              <Text style={{ color: palette.text, fontSize: 12.5, lineHeight: 18, marginBottom: 6 }}>
                {item.crisis.message}
              </Text>
              {(item.crisis.contacts || []).map((c, idx) => (
                <Text key={idx} style={{ color: palette.text, fontSize: 12.5, lineHeight: 18 }}>
                  • <Text style={{ fontWeight: '700' }}>{c.label}:</Text> {c.detail}
                </Text>
              ))}
            </View>
          )}
        </View>
      );
    },
    [handleShareText, palette]
  );

  return (
    <KeyboardAvoidingView
      style={{ flex: 1, backgroundColor: palette.bg }}
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      keyboardVerticalOffset={Platform.OS === 'ios' ? 88 : 74}
    >
      {/* Top Status & Toolbar */}
      <View style={[styles.topBar, { backgroundColor: palette.surface, borderBottomColor: palette.border }]}>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, flex: 1 }}>
            <View style={[styles.botAvatar, { backgroundColor: palette.violetSoft, borderColor: palette.violet }]}>
              <Sparkles size={17} color={palette.violet} />
            </View>
            <View style={{ flex: 1 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                <Text style={{ color: palette.text, fontWeight: '800', fontSize: 14.5 }}>Teman Cerita</Text>
                <View
                  style={[
                    styles.statusBadge,
                    { backgroundColor: configured === false ? palette.dangerSoft : palette.mintSoft },
                  ]}
                >
                  <Text
                    style={{
                      color: configured === false ? palette.danger : palette.mint,
                      fontSize: 10.5,
                      fontWeight: '700',
                    }}
                  >
                    {configured === null
                      ? 'Memeriksa...'
                      : configured
                        ? 'Gemini Siap'
                        : 'Menunggu API Key'}
                  </Text>
                </View>
              </View>
              <Text style={{ color: palette.muted, fontSize: 11.5 }} numberOfLines={1}>
                Asisten AI NUVORA · Bukan psikolog/tenaga medis
              </Text>
            </View>
          </View>

          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
            <Pressable
              onPress={() => sendTurn('', 'summary', false)}
              disabled={sending || !hasExchange}
              hitSlop={8}
              style={[
                styles.toolBtn,
                {
                  backgroundColor: palette.elevated,
                  borderColor: palette.border,
                  opacity: sending || !hasExchange ? 0.45 : 1,
                },
              ]}
              accessibilityLabel="Ringkas percakapan"
            >
              <FileText size={14} color={palette.text} />
            </Pressable>
            <Pressable
              onPress={handleReset}
              disabled={sending}
              hitSlop={8}
              style={[styles.toolBtn, { backgroundColor: palette.elevated, borderColor: palette.border }]}
              accessibilityLabel="Percakapan baru"
            >
              <RefreshCw size={14} color={palette.text} />
            </Pressable>
            {hasTurns && (
              <Pressable
                onPress={handleClearHistory}
                disabled={sending}
                hitSlop={8}
                style={[styles.toolBtn, { backgroundColor: palette.dangerSoft, borderColor: palette.border }]}
                accessibilityLabel="Hapus riwayat"
              >
                <Trash2 size={14} color={palette.danger} />
              </Pressable>
            )}
          </View>
        </View>

        {/* Mode Selector */}
        <View style={styles.modeRow}>
          {MODES.map((m) => {
            const active = mode === m.key;
            return (
              <Pressable
                key={m.key}
                onPress={() => setMode(m.key)}
                style={[
                  styles.modePill,
                  {
                    backgroundColor: active ? palette.violet : palette.elevated,
                    borderColor: active ? palette.violet : palette.border,
                  },
                ]}
              >
                <Text style={{ color: active ? '#FFFFFF' : palette.muted, fontSize: 12, fontWeight: '700' }}>
                  {m.label}
                </Text>
              </Pressable>
            );
          })}
        </View>

        {/* Privacy Notice */}
        <View style={[styles.privacyStrip, { backgroundColor: palette.elevated, borderColor: palette.border }]}>
          <Lock size={12} color={palette.mint} />
          <Text style={{ color: palette.muted, fontSize: 11.5, flex: 1, lineHeight: 16 }}>
            Isi curhat tidak disimpan di database server NUVORA. Hindari membagikan data pribadi sensitif.
          </Text>
        </View>
      </View>

      {/* Message List */}
      <FlatList<CurhatMessage>
        ref={listRef}
        data={messages}
        keyExtractor={(m) => m.id}
        renderItem={renderMessage}
        contentContainerStyle={{ padding: 14, paddingBottom: 20, gap: 12 }}
        keyboardShouldPersistTaps="handled"
        onContentSizeChange={scrollToEnd}
        ListFooterComponent={
          sending ? (
            <View style={[styles.msgWrap, styles.msgWrapBot, { marginTop: 4 }]}>
              <Text style={[styles.msgLabel, { color: palette.muted }]}>Teman Cerita sedang menyimak...</Text>
              <View
                style={[
                  styles.bubble,
                  {
                    backgroundColor: palette.surface,
                    borderColor: palette.border,
                    borderWidth: 1,
                    flexDirection: 'row',
                    alignItems: 'center',
                    gap: 8,
                  },
                ]}
              >
                <ActivityIndicator size="small" color={palette.violet} />
                <Text style={{ color: palette.muted, fontSize: 13 }}>Menulis balasan...</Text>
              </View>
            </View>
          ) : null
        }
      />

      {/* Reflection Starter Chips (when conversation hasn't started yet) */}
      {!hasTurns && (
        <View style={[styles.startersWrap, { backgroundColor: palette.surface, borderTopColor: palette.border }]}>
          {STARTERS.map((s) => (
            <Pressable
              key={s.label}
              onPress={() => setInput(s.text)}
              style={[styles.starterChip, { backgroundColor: palette.elevated, borderColor: palette.border }]}
            >
              <Text style={{ color: palette.muted, fontSize: 12, fontWeight: '600' }}>{s.label}</Text>
            </Pressable>
          ))}
        </View>
      )}

      {/* Error Banner */}
      {Boolean(errorMsg) && (
        <View style={[styles.errorBanner, { backgroundColor: palette.dangerSoft, borderColor: palette.danger }]}>
          <Text style={{ color: palette.text, fontSize: 12.5, flex: 1 }}>{errorMsg}</Text>
          {lastFailed && (
            <Pressable
              onPress={() => sendTurn(lastFailed.text, lastFailed.mode, true)}
              style={[styles.retryBtn, { backgroundColor: palette.surface, borderColor: palette.danger }]}
            >
              <Text style={{ color: palette.danger, fontSize: 12, fontWeight: '800' }}>Coba lagi</Text>
            </Pressable>
          )}
        </View>
      )}

      {/* Composer */}
      <View
        style={[
          styles.composerWrap,
          {
            backgroundColor: palette.surface,
            borderTopColor: palette.border,
            paddingBottom: Math.max(12, insets.bottom + 8),
          },
        ]}
      >
        <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 8 }}>
          <TextInput
            value={input}
            onChangeText={setInput}
            placeholder="Tulis ceritamu di sini..."
            placeholderTextColor={palette.muted}
            multiline
            maxLength={maxChars}
            editable={!sending}
            style={[
              styles.input,
              {
                backgroundColor: palette.elevated,
                borderColor: palette.border,
                color: palette.text,
              },
            ]}
          />
          <Pressable
            onPress={() => sendTurn(input, mode, false)}
            disabled={sending || !input.trim()}
            style={[
              styles.sendBtn,
              {
                backgroundColor: palette.violet,
                opacity: sending || !input.trim() ? 0.5 : 1,
              },
            ]}
            accessibilityLabel="Kirim pesan"
          >
            {sending ? <ActivityIndicator size="small" color="#FFFFFF" /> : <Send size={17} color="#FFFFFF" />}
          </Pressable>
        </View>

        <View style={styles.composerFoot}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <Switch
              value={persistLocal}
              onValueChange={togglePersist}
              trackColor={{ true: palette.violet }}
              style={{ transform: [{ scaleX: 0.82 }, { scaleY: 0.82 }] }}
            />
            <Text style={{ color: palette.muted, fontSize: 11.5 }}>Simpan riwayat di HP ini</Text>
          </View>
          <Text style={{ color: input.length > maxChars * 0.85 ? palette.danger : palette.muted, fontSize: 11.5 }}>
            {input.length} / {maxChars}
          </Text>
        </View>
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  topBar: {
    paddingHorizontal: 14,
    paddingTop: 10,
    paddingBottom: 10,
    borderBottomWidth: 1,
    gap: 8,
  },
  botAvatar: {
    width: 38,
    height: 38,
    borderRadius: 19,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  statusBadge: {
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 99,
  },
  toolBtn: {
    width: 38,
    height: 38,
    borderRadius: 11,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  modeRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  modePill: {
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: 99,
    borderWidth: 1,
  },
  privacyStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: Radius.md,
    borderWidth: 1,
  },
  msgWrap: {
    maxWidth: '88%',
  },
  msgWrapUser: {
    alignSelf: 'flex-end',
    alignItems: 'flex-end',
  },
  msgWrapBot: {
    alignSelf: 'flex-start',
    alignItems: 'flex-start',
  },
  msgLabel: {
    fontSize: 11,
    fontWeight: '600',
    marginBottom: 4,
    marginHorizontal: 4,
  },
  bubble: {
    paddingHorizontal: 13,
    paddingVertical: 10,
    borderRadius: 16,
  },
  bubbleText: {
    fontSize: 14.5,
    lineHeight: 21,
  },
  copyBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    marginTop: 5,
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 8,
    borderWidth: 1,
  },
  crisisCard: {
    marginTop: 8,
    padding: 12,
    borderRadius: 12,
    borderWidth: 1,
    width: '100%',
  },
  startersWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderTopWidth: 1,
  },
  starterChip: {
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: 99,
    borderWidth: 1,
  },
  errorBanner: {
    marginHorizontal: 14,
    marginTop: 6,
    paddingHorizontal: 12,
    paddingVertical: 9,
    borderRadius: 10,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  retryBtn: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 8,
    borderWidth: 1,
  },
  composerWrap: {
    paddingHorizontal: 14,
    paddingTop: 10,
    borderTopWidth: 1,
    gap: 6,
  },
  input: {
    flex: 1,
    minHeight: 44,
    maxHeight: 120,
    borderRadius: 14,
    borderWidth: 1,
    paddingHorizontal: 13,
    paddingVertical: 10,
    fontSize: 14.5,
    textAlignVertical: 'top',
  },
  sendBtn: {
    width: 44,
    height: 44,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  composerFoot: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
});
