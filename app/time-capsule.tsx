import React, { useCallback, useEffect, useState } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { Lock, Unlock } from 'lucide-react-native';
import { apiRequest } from '@/api/client';
import { useAppStore } from '@/store/useAppStore';
import { Radius, useNuvoraTheme } from '@/theme/tokens';

export default function TimeCapsuleScreen() {
  const { theme } = useAppStore();
  const palette = useNuvoraTheme(theme);

  const [title, setTitle] = useState('');
  const [message, setMessage] = useState('');
  const [unlockDate, setUnlockDate] = useState(() => {
    const d = new Date(Date.now() + 30 * 86400000);
    return d.toISOString().slice(0, 10);
  });
  const [capsules, setCapsules] = useState<any[]>([]);

  const load = useCallback(async () => {
    try {
      const res = await apiRequest<{ capsules: any[] }>('/time-capsules');
      setCapsules(res.capsules || []);
    } catch {}
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const create = async () => {
    if (!title.trim() || !message.trim()) {
      Alert.alert('Missing fields', 'Enter a title and message for your Time Capsule.');
      return;
    }
    try {
      await apiRequest('/time-capsules', {
        method: 'POST',
        body: { title: title.trim(), message: message.trim(), unlock_date: unlockDate },
      });
      setTitle('');
      setMessage('');
      load();
      Alert.alert('Time Capsule Sealed', 'Your capsule is locked until ' + unlockDate + ' (+20 XP)!');
    } catch (err: any) {
      Alert.alert('Error', err?.message);
    }
  };

  return (
    <ScrollView style={{ flex: 1, backgroundColor: palette.bg }} contentContainerStyle={{ padding: 14, paddingBottom: 40 }}>
      <View style={[styles.card, { backgroundColor: palette.surface, borderColor: palette.border }]}>
        <Text style={{ color: palette.text, fontWeight: '800', fontSize: 16 }}>Seal a Digital Time Capsule</Text>
        <Text style={{ color: palette.muted, fontSize: 12, marginTop: 4, marginBottom: 12 }}>
          Write a message to your future self — stays encrypted &amp; locked until the unlock date.
        </Text>
        <TextInput
          value={title}
          onChangeText={setTitle}
          placeholder="Capsule title"
          placeholderTextColor={palette.muted}
          style={[styles.input, { backgroundColor: palette.elevated, color: palette.text }]}
        />
        <TextInput
          value={unlockDate}
          onChangeText={setUnlockDate}
          placeholder="Unlock Date (YYYY-MM-DD)"
          placeholderTextColor={palette.muted}
          style={[styles.input, { backgroundColor: palette.elevated, color: palette.text, marginTop: 8 }]}
        />
        <TextInput
          value={message}
          onChangeText={setMessage}
          multiline
          placeholder="Message for the future..."
          placeholderTextColor={palette.muted}
          style={[styles.input, { backgroundColor: palette.elevated, color: palette.text, marginTop: 8, minHeight: 74 }]}
        />
        <Pressable onPress={create} style={[styles.btn, { backgroundColor: palette.violet }]}>
          <Lock size={15} color="#FFF" />
          <Text style={{ color: '#FFF', fontWeight: '700' }}>Seal Time Capsule (+20 XP)</Text>
        </Pressable>
      </View>

      {capsules.map((cp) => (
        <View
          key={cp.id}
          style={[
            styles.card,
            {
              backgroundColor: palette.surface,
              borderColor: palette.border,
              borderLeftWidth: 4,
              borderLeftColor: cp.is_locked ? palette.violet : palette.mint,
            },
          ]}
        >
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
              {cp.is_locked ? <Lock size={16} color={palette.violet} /> : <Unlock size={16} color={palette.mint} />}
              <Text style={{ color: palette.text, fontWeight: '700' }}>{cp.title}</Text>
            </View>
            <Text style={{ color: cp.is_locked ? palette.violet : palette.mint, fontSize: 12, fontWeight: '700' }}>
              {cp.is_locked ? `${cp.days_remaining}d left` : 'Unlocked'}
            </Text>
          </View>
          <Text style={{ color: palette.muted, marginTop: 6 }}>{cp.message}</Text>
        </View>
      ))}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: Radius.lg, borderWidth: 1, padding: 15, marginBottom: 12 },
  input: { borderRadius: Radius.md, padding: 12, fontSize: 14 },
  btn: { marginTop: 12, paddingVertical: 12, borderRadius: Radius.pill, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6 },
});
