import React, { useState } from 'react';
import { Alert, Image, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { Camera, Image as ImageIcon } from 'lucide-react-native';
import { resolveMediaUrl, uploadWithProgress } from '@/api/client';
import { Avatar } from '@/components/Avatar';
import { useAppStore } from '@/store/useAppStore';
import { Radius, useNuvoraTheme } from '@/theme/tokens';

const SWATCHES = ['#8067EB', '#48D9C1', '#EC4899', '#F59E0B', '#3B82F6', '#22C55E'];
const PRESETS = ['classic', 'showcase', 'minimal', 'creator'] as const;

export default function IdentityStudioScreen() {
  const { user, theme, refreshMe, setPickerActive } = useAppStore();
  const palette = useNuvoraTheme(theme);

  const [displayName, setDisplayName] = useState(user?.display_name || '');
  const [bio, setBio] = useState(user?.bio || '');
  const [location, setLocation] = useState(user?.location || '');
  const [accent, setAccent] = useState(user?.accent_color || '#8067EB');
  const [layout, setLayout] = useState<string>(user?.layout_preset || 'classic');
  const [newAvatarUri, setNewAvatarUri] = useState<string | null>(null);
  const [newCoverUri, setNewCoverUri] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [progress, setProgress] = useState(0);

  const pickAvatar = async () => {
    setPickerActive(true);
    try {
      const res = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        allowsEditing: true,
        aspect: [1, 1],
        quality: 0.85,
      });
      if (!res.canceled && res.assets[0]) {
        setNewAvatarUri(res.assets[0].uri);
      }
    } finally {
      setTimeout(() => setPickerActive(false), 600);
    }
  };

  const pickCover = async () => {
    setPickerActive(true);
    try {
      const res = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        allowsEditing: true,
        aspect: [16, 9],
        quality: 0.85,
      });
      if (!res.canceled && res.assets[0]) {
        setNewCoverUri(res.assets[0].uri);
      }
    } finally {
      setTimeout(() => setPickerActive(false), 600);
    }
  };

  const save = async () => {
    setSaving(true);
    setProgress(0);
    try {
      const fd = new FormData();
      fd.append('display_name', displayName.trim());
      fd.append('bio', bio.trim());
      fd.append('location', location.trim());
      fd.append('accent_color', accent);
      fd.append('layout_preset', layout);
      if (newAvatarUri) {
        fd.append('avatar', { uri: newAvatarUri, name: 'avatar.jpg', type: 'image/jpeg' } as any);
      }
      if (newCoverUri) {
        fd.append('cover', { uri: newCoverUri, name: 'cover.jpg', type: 'image/jpeg' } as any);
      }
      await uploadWithProgress('/identity-studio', fd, setProgress);
      await refreshMe();
      setNewAvatarUri(null);
      setNewCoverUri(null);
      Alert.alert('Saved', 'Your profile photo, cover, and Identity Studio settings have been updated!');
    } catch (err: any) {
      Alert.alert('Error', err?.message || 'Unable to save profile.');
    } finally {
      setSaving(false);
    }
  };

  const coverPreview = newCoverUri || resolveMediaUrl(user?.cover_url);
  const avatarPreview = newAvatarUri || resolveMediaUrl(user?.avatar_url);

  return (
    <ScrollView style={{ flex: 1, backgroundColor: palette.bg }} contentContainerStyle={{ padding: 16, paddingBottom: 40 }}>
      {/* Live Cover + Avatar Preview & Pickers */}
      <View style={[styles.previewCard, { backgroundColor: palette.surface, borderColor: palette.border }]}>
        <Pressable onPress={pickCover} style={styles.coverBox}>
          {coverPreview ? (
            <Image source={{ uri: coverPreview }} style={{ width: '100%', height: '100%' }} resizeMode="cover" />
          ) : (
            <View style={{ width: '100%', height: '100%', backgroundColor: accent }} />
          )}
          <View style={styles.coverBadge}>
            <ImageIcon size={15} color="#FFF" />
            <Text style={{ color: '#FFF', fontSize: 12, fontWeight: '700' }}>Ganti Cover</Text>
          </View>
        </Pressable>

        <View style={{ padding: 14, paddingTop: 0, flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between' }}>
          <Pressable onPress={pickAvatar} style={{ marginTop: -36 }}>
            <Avatar uri={avatarPreview} name={displayName || user?.display_name || 'N'} size={78} />
          </Pressable>
          <Pressable onPress={pickAvatar} style={[styles.chip, { backgroundColor: palette.violetSoft, borderColor: palette.violet, flexDirection: 'row', alignItems: 'center', gap: 6 }]}>
            <Camera size={15} color={palette.violet} />
            <Text style={{ color: palette.violet, fontWeight: '700', fontSize: 12 }}>Ganti Foto Profil</Text>
          </Pressable>
        </View>
      </View>

      <View style={[styles.card, { backgroundColor: palette.surface, borderColor: palette.border }]}>
        <Text style={[styles.label, { color: palette.text }]}>Display Name</Text>
        <TextInput value={displayName} onChangeText={setDisplayName} style={[styles.input, { backgroundColor: palette.elevated, color: palette.text }]} />

        <Text style={[styles.label, { color: palette.text, marginTop: 14 }]}>Biography</Text>
        <TextInput value={bio} onChangeText={setBio} multiline style={[styles.input, { backgroundColor: palette.elevated, color: palette.text, minHeight: 80 }]} />

        <Text style={[styles.label, { color: palette.text, marginTop: 14 }]}>Location (Optional)</Text>
        <TextInput value={location} onChangeText={setLocation} style={[styles.input, { backgroundColor: palette.elevated, color: palette.text }]} />

        <Text style={[styles.label, { color: palette.text, marginTop: 16 }]}>Profile Accent Color</Text>
        <Text style={{ color: palette.muted, fontSize: 12, marginBottom: 6 }}>
          Mengubah warna ring avatar, tombol utama, tab aktif, &amp; aksen di halaman Profil Anda.
        </Text>
        <View style={{ flexDirection: 'row', gap: 10, marginTop: 4 }}>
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
        <Text style={{ color: palette.muted, fontSize: 12, marginBottom: 6 }}>
          CLASSIC (standar) · SHOWCASE (cover besar + galeri) · MINIMAL (tanpa cover) · CREATOR (kartu XP &amp; statistik).
        </Text>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 4 }}>
          {PRESETS.map((p) => (
            <Pressable
              key={p}
              onPress={() => setLayout(p)}
              style={[
                styles.chip,
                { backgroundColor: layout === p ? `${accent}26` : palette.elevated, borderColor: layout === p ? accent : palette.border },
              ]}
            >
              <Text style={{ color: layout === p ? accent : palette.text, fontWeight: '700', fontSize: 12 }}>{p.toUpperCase()}</Text>
            </Pressable>
          ))}
        </View>

        <Pressable onPress={save} disabled={saving} style={[styles.btn, { backgroundColor: accent, opacity: saving ? 0.7 : 1 }]}>
          <Text style={{ color: '#FFF', fontWeight: '700' }}>{saving ? `Saving ${progress}%...` : 'Save Profile & Photos'}</Text>
        </Pressable>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  previewCard: { borderRadius: Radius.lg, borderWidth: 1, overflow: 'hidden', marginBottom: 14 },
  coverBox: { height: 130, width: '100%', position: 'relative' },
  coverBadge: {
    position: 'absolute',
    right: 10,
    bottom: 10,
    backgroundColor: 'rgba(17,19,27,0.78)',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: Radius.pill,
  },
  card: { borderRadius: Radius.lg, borderWidth: 1, padding: 18 },
  label: { fontSize: 13, fontWeight: '700', marginBottom: 6 },
  input: { borderRadius: Radius.md, padding: 12, fontSize: 15 },
  chip: { paddingHorizontal: 12, paddingVertical: 8, borderRadius: Radius.pill, borderWidth: 1 },
  btn: { marginTop: 22, borderRadius: Radius.pill, paddingVertical: 14, alignItems: 'center' },
});
