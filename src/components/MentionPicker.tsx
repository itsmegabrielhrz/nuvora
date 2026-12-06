import React, { useEffect, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { BadgeCheck, Info, Users } from 'lucide-react-native';
import { apiRequest } from '@/api/client';
import { Avatar } from '@/components/Avatar';
import { Radius, ThemePalette } from '@/theme/tokens';

export interface MentionCandidate {
  user_id?: string;
  username: string;
  display_name: string;
  avatar_url?: string | null;
  is_verified?: number | boolean;
  followers_count?: number;
  is_friend?: number | boolean;
  special?: 'sorotan';
}

const mentionCache = new Map<string, MentionCandidate[]>();

/**
 * Extracts active @query right before the end/cursor of input text.
 */
export function extractActiveMention(text: string): { query: string; startIndex: number } | null {
  const m = text.match(/(^|[\s(\n])@([a-zA-Z0-9_]{0,30})$/);
  if (!m) return null;
  const query = m[2] || '';
  return { query, startIndex: text.length - query.length - 1 };
}

export function applyMentionToText(text: string, username: string): string {
  const active = extractActiveMention(text);
  if (!active) return text;
  return text.slice(0, active.startIndex) + `@${username} `;
}

function formatFollowerShort(n?: number): string {
  const num = Number(n || 0);
  if (num >= 1000000) return `${(num / 1000000).toFixed(1).replace('.', ',')} jt pengikut`;
  if (num >= 1000) return `${(num / 1000).toFixed(1).replace('.', ',')} rb pengikut`;
  return num > 0 ? `Profil · ${num} pengikut` : 'Profil';
}

interface MentionPickerProps {
  text: string;
  palette: ThemePalette;
  allowHighlight?: boolean;
  onSelect: (nextText: string) => void;
}

export const MentionPicker = React.memo(function MentionPicker({
  text,
  palette,
  allowHighlight = false,
  onSelect,
}: MentionPickerProps) {
  const active = extractActiveMention(text);
  const query = active ? active.query : null;
  const [candidates, setCandidates] = useState<MentionCandidate[]>([]);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    if (query === null) {
      setCandidates([]);
      return;
    }
    const key = query.toLowerCase();
    const cached = mentionCache.get(key);
    if (cached) {
      setCandidates(cached);
    }
    let cancelled = false;
    if (timerRef.current) clearTimeout(timerRef.current);
    timerRef.current = setTimeout(async () => {
      try {
        const res = await apiRequest<{ users?: MentionCandidate[] }>(
          `/mentions/search?q=${encodeURIComponent(query)}`
        );
        const list = Array.isArray(res?.users) ? res.users : [];
        mentionCache.set(key, list);
        if (mentionCache.size > 35) {
          const first = mentionCache.keys().next().value;
          if (first !== undefined) mentionCache.delete(first);
        }
        if (!cancelled) setCandidates(list);
      } catch {
        if (!cancelled && !cached) setCandidates([]);
      }
    }, query === '' ? 20 : 120);

    return () => {
      cancelled = true;
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, [query]);

  if (query === null) return null;

  const list: MentionCandidate[] = [];
  if (allowHighlight && (query === '' || 'sorotan'.startsWith(query.toLowerCase()))) {
    list.push({ username: 'sorotan', display_name: '@sorotan', special: 'sorotan' });
  }
  candidates.forEach((c) => list.push(c));

  if (list.length === 0) return null;

  return (
    <View style={[styles.wrap, { backgroundColor: palette.surface, borderColor: palette.border }]}>
      <View style={[styles.hintRow, { backgroundColor: palette.elevated, borderBottomColor: palette.border }]}>
        <Info size={14} color={palette.muted} />
        <Text style={{ color: palette.muted, fontSize: 11, flex: 1 }}>
          {allowHighlight
            ? 'Orang yang Anda sebut dengan @username akan menerima notifikasi.'
            : 'Pilih akun untuk disebut (@username) di komentar.'}
        </Text>
      </View>

      <ScrollView
        keyboardShouldPersistTaps="always"
        nestedScrollEnabled
        style={{ maxHeight: 220 }}
      >
        {list.map((item) => {
          const isSpecial = item.special === 'sorotan';
          const subtitle = isSpecial
            ? 'Beberapa teman mungkin menerima notifikasi'
            : Number(item.is_friend)
              ? `@${item.username} · Teman`
              : `@${item.username} · ${formatFollowerShort(item.followers_count)}`;
          return (
            <Pressable
              key={item.username}
              onPress={() => onSelect(applyMentionToText(text, item.username))}
              style={({ pressed }) => [
                styles.row,
                { backgroundColor: pressed ? palette.elevated : 'transparent' },
              ]}
            >
              {isSpecial ? (
                <View style={[styles.specialAv, { backgroundColor: palette.violetSoft }]}>
                  <Users size={18} color={palette.violet} />
                </View>
              ) : (
                <Avatar uri={item.avatar_url} name={item.display_name} size={36} />
              )}
              <View style={{ flex: 1, minWidth: 0 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                  <Text style={{ color: palette.text, fontWeight: '700', fontSize: 14 }} numberOfLines={1}>
                    {item.display_name}
                  </Text>
                  {Boolean(item.is_verified) && <BadgeCheck size={14} color={palette.mint} />}
                </View>
                <Text style={{ color: palette.muted, fontSize: 12 }} numberOfLines={1}>
                  {subtitle}
                </Text>
              </View>
            </Pressable>
          );
        })}
      </ScrollView>
    </View>
  );
});

const styles = StyleSheet.create({
  wrap: {
    borderRadius: Radius.md,
    borderWidth: 1,
    overflow: 'hidden',
    marginTop: 8,
    marginBottom: 4,
  },
  hintRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderBottomWidth: 1,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 12,
    paddingVertical: 9,
  },
  specialAv: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
