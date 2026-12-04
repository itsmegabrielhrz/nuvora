import React, { useCallback, useEffect, useState } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { apiRequest } from '@/api/client';
import { useAppStore } from '@/store/useAppStore';
import { Radius, useNuvoraTheme } from '@/theme/tokens';
import { MemoryItem } from '@/types/models';

export default function MemoryLaneScreen() {
  const { theme } = useAppStore();
  const palette = useNuvoraTheme(theme);

  const [title, setTitle] = useState('');
  const [note, setNote] = useState('');
  const [memories, setMemories] = useState<MemoryItem[]>([]);

  const load = useCallback(async () => {
    const res = await apiRequest<{ memories: MemoryItem[] }>('/memory-lane');
    setMemories(res.memories || []);
  }, []);

  useEffect(() => {
    load().catch(() => {});
  }, [load]);

  const save = async () => {
    if (!title.trim()) return;
    try {
      await apiRequest('/memory-lane', { method: 'POST', body: { title: title.trim(), note: note.trim() } });
      setTitle('');
      setNote('');
      load();
    } catch (err: any) {
      Alert.alert('Error', err?.message);
    }
  };

  return (
    <ScrollView style={{ flex: 1, backgroundColor: palette.bg }} contentContainerStyle={{ padding: 14 }}>
      <View style={[styles.card, { backgroundColor: palette.surface, borderColor: palette.border }]}>
        <Text style={{ color: palette.text, fontWeight: '800', fontSize: 16 }}>Save a Private Memory</Text>
        <TextInput
          value={title}
          onChangeText={setTitle}
          placeholder="Memory title"
          placeholderTextColor={palette.muted}
          style={[styles.input, { backgroundColor: palette.elevated, color: palette.text, marginTop: 10 }]}
        />
        <TextInput
          value={note}
          onChangeText={setNote}
          multiline
          placeholder="Personal reflection..."
          placeholderTextColor={palette.muted}
          style={[styles.input, { backgroundColor: palette.elevated, color: palette.text, marginTop: 8, minHeight: 68 }]}
        />
        <Pressable onPress={save} style={[styles.btn, { backgroundColor: palette.violet }]}>
          <Text style={{ color: '#FFF', fontWeight: '700' }}>Save to Memory Lane</Text>
        </Pressable>
      </View>

      {memories.map((m) => (
        <View key={m.id} style={[styles.card, { backgroundColor: palette.surface, borderColor: palette.border }]}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
            <Text style={{ color: palette.text, fontWeight: '700' }}>{m.title}</Text>
            <Text style={{ color: palette.mint, fontSize: 12 }}>{m.memory_date}</Text>
          </View>
          {m.note ? <Text style={{ color: palette.muted, marginTop: 6 }}>{m.note}</Text> : null}
        </View>
      ))}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: Radius.lg, borderWidth: 1, padding: 15, marginBottom: 12 },
  input: { borderRadius: Radius.md, padding: 12, fontSize: 14 },
  btn: { marginTop: 12, borderRadius: Radius.pill, paddingVertical: 12, alignItems: 'center' },
});
