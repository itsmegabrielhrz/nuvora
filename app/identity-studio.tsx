import React, { useState } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { apiRequest } from '@/api/client';
import { useAppStore } from '@/store/useAppStore';
import { Radius, useNuvoraTheme } from '@/theme/tokens';

const SWATCHES = ['#8067EB', '#48D9C1', '#EC4899', '#F59E0B', '#3B82F6', '#22C55E'];
const PRESETS = ['classic', 'showcase', 'minimal', 'creator'] as const;

export default function IdentityStudioScreen() {
  const { user, theme, refreshMe } = useAppStore();
  const palette = useNuvoraTheme(theme);

  const [displayName, setDisplayName] = useState(user?.display_name || '');
  const [bio, setBio] = useState(user?.bio || '');
  const [location, setLocation] = useState(user?.location || '');
  const [accent, setAccent] = useState(user?.accent_color || '#8067EB');
  const [layout, setLayout] = useState<string>(user?.layout_preset || 'classic');
  const [saving, setSaving] = useState(false);

  const save = async () => {
    setSaving(true);
    try {
      await apiRequest('/identity-studio', {
        method: 'POST',
        body: { display_name: displayName, bio, location, accent_color: accent, layout_preset: layout },
      });
      await refreshMe();
      Alert.alert('Saved', 'Your Identity Studio profile has been updated!');
    } catch (err: any) {
      Alert.alert('Error', err?.message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <ScrollView style={{ flex: 1, backgroundColor: palette.bg }} contentContainerStyle={{ padding: 16 }}>
      <View style={[styles.card, { backgroundColor: palette.surface, borderColor: palette.border }]}>
        <Text style={[styles.label, { color: palette.text }]}>Display Name</Text>
        <TextInput value={displayName} onChangeText={setDisplayName} style={[styles.input, { backgroundColor: palette.elevated, color: palette.text }]} />

        <Text style={[styles.label, { color: palette.text, marginTop: 14 }]}>Biography</Text>
        <TextInput value={bio} onChangeText={setBio} multiline style={[styles.input, { backgroundColor: palette.elevated, color: palette.text, minHeight: 80 }]} />

        <Text style={[styles.label, { color: palette.text, marginTop: 14 }]}>Location (Optional)</Text>
        <TextInput value={location} onChangeText={setLocation} style={[styles.input, { backgroundColor: palette.elevated, color: palette.text }]} />

        <Text style={[styles.label, { color: palette.text, marginTop: 16 }]}>Profile Accent Color</Text>
        <View style={{ flexDirection: 'row', gap: 10, marginTop: 6 }}>
          {SWATCHES.map((hex) => (
            <Pressable
              key={hex}
              onPress={() => setAccent(hex)}
              style={{
                width: 36,
                height: 36,
                borderRadius: 18,
                backgroundColor: hex,
                borderWidth: accent === hex ? 3 : 0,
                borderColor: '#FFFFFF',
              }}
            />
          ))}
        </View>

        <Text style={[styles.label, { color: palette.text, marginTop: 16 }]}>Layout Preset</Text>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 6 }}>
          {PRESETS.map((p) => (
            <Pressable
              key={p}
              onPress={() => setLayout(p)}
              style={[
                styles.chip,
                { backgroundColor: layout === p ? palette.violetSoft : palette.elevated, borderColor: layout === p ? palette.violet : palette.border },
              ]}
            >
              <Text style={{ color: layout === p ? palette.violet : palette.text, fontWeight: '700', fontSize: 12 }}>{p.toUpperCase()}</Text>
            </Pressable>
          ))}
        </View>

        <Pressable onPress={save} disabled={saving} style={[styles.btn, { backgroundColor: palette.violet }]}>
          <Text style={{ color: '#FFF', fontWeight: '700' }}>{saving ? 'Saving...' : 'Save Identity Studio'}</Text>
        </Pressable>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: Radius.lg, borderWidth: 1, padding: 18 },
  label: { fontSize: 13, fontWeight: '700', marginBottom: 6 },
  input: { borderRadius: Radius.md, padding: 12, fontSize: 15 },
  chip: { paddingHorizontal: 12, paddingVertical: 8, borderRadius: Radius.pill, borderWidth: 1 },
  btn: { marginTop: 22, borderRadius: Radius.pill, paddingVertical: 14, alignItems: 'center' },
});
