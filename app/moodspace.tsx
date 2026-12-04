import React, { useCallback, useEffect, useState } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { apiRequest } from '@/api/client';
import { useAppStore } from '@/store/useAppStore';
import { Radius, useNuvoraTheme } from '@/theme/tokens';
import { MoodItem } from '@/types/models';

const MOODS = [
  { label: 'Inspired', hex: '#8067EB' },
  { label: 'Calm & Focused', hex: '#48D9C1' },
  { label: 'Energized', hex: '#F59E0B' },
  { label: 'Grateful', hex: '#22C55E' },
  { label: 'In Creative Flow', hex: '#EC4899' },
];

export default function MoodSpaceScreen() {
  const { theme } = useAppStore();
  const palette = useNuvoraTheme(theme);

  const [selected, setSelected] = useState(MOODS[0]);
  const [note, setNote] = useState('');
  const [moods, setMoods] = useState<MoodItem[]>([]);

  const load = useCallback(async () => {
    const res = await apiRequest<{ moods: MoodItem[] }>('/moodspace');
    setMoods(res.moods || []);
  }, []);

  useEffect(() => {
    load().catch(() => {});
  }, [load]);

  const shareMood = async () => {
    try {
      await apiRequest('/moodspace', {
        method: 'POST',
        body: { mood_label: selected.label, accent_hex: selected.hex, note: note.trim(), visibility: 'friends' },
      });
      setNote('');
      load();
      Alert.alert('MoodSpace', 'Shared your wavelength for 24 hours.');
    } catch (err: any) {
      Alert.alert('Error', err?.message);
    }
  };

  return (
    <ScrollView style={{ flex: 1, backgroundColor: palette.bg }} contentContainerStyle={{ padding: 14 }}>
      <View style={[styles.card, { backgroundColor: palette.surface, borderColor: palette.border }]}>
        <Text style={{ color: palette.text, fontWeight: '800', fontSize: 16, marginBottom: 10 }}>Share Your 24h Mood</Text>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 12 }}>
          {MOODS.map((m) => (
            <Pressable
              key={m.label}
              onPress={() => setSelected(m)}
              style={[
                styles.chip,
                { borderColor: selected.label === m.label ? m.hex : palette.border, backgroundColor: selected.label === m.label ? `${m.hex}22` : palette.elevated },
              ]}
            >
              <Text style={{ color: selected.label === m.label ? m.hex : palette.text, fontWeight: '700', fontSize: 12 }}>{m.label}</Text>
            </Pressable>
          ))}
        </View>
        <TextInput
          value={note}
          onChangeText={setNote}
          multiline
          blurOnSubmit={false}
          placeholder="Optional note..."
          placeholderTextColor={palette.muted}
          style={[styles.input, { backgroundColor: palette.elevated, color: palette.text, minHeight: 72, textAlignVertical: 'top' }]}
        />
        <Pressable onPress={shareMood} style={[styles.btn, { backgroundColor: palette.violet }]}>
          <Text style={{ color: '#FFF', fontWeight: '700' }}>Share Mood</Text>
        </Pressable>
      </View>

      {moods.map((md) => (
        <View key={md.id} style={[styles.card, { backgroundColor: palette.surface, borderColor: palette.border, borderLeftWidth: 4, borderLeftColor: md.accent_hex }]}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
            <Text style={{ color: palette.text, fontWeight: '700' }}>{md.display_name}</Text>
            <Text style={{ color: md.accent_hex, fontWeight: '700', fontSize: 12 }}>{md.mood_label}</Text>
          </View>
          {md.note ? <Text style={{ color: palette.muted, marginTop: 6 }}>{md.note}</Text> : null}
        </View>
      ))}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: Radius.lg, borderWidth: 1, padding: 15, marginBottom: 12 },
  chip: { paddingHorizontal: 12, paddingVertical: 8, borderRadius: Radius.pill, borderWidth: 1.5 },
  input: { borderRadius: Radius.md, padding: 12, fontSize: 14 },
  btn: { marginTop: 12, borderRadius: Radius.pill, paddingVertical: 12, alignItems: 'center' },
});
