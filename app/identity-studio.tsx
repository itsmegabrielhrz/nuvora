import React, { useState } from 'react';
import { Alert, Image, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useRouter } from 'expo-router';
import * as ImagePicker from 'expo-image-picker';
import { Camera, Crown, Image as ImageIcon, Sparkles } from 'lucide-react-native';
import { resolveMediaUrl, uploadWithProgress } from '@/api/client';
import { Avatar } from '@/components/Avatar';
import { StyledName } from '@/components/StyledName';
import { useAppStore } from '@/store/useAppStore';
import { Radius, useNuvoraTheme } from '@/theme/tokens';

const SWATCHES = ['#8067EB', '#48D9C1', '#EC4899', '#F59E0B', '#3B82F6', '#22C55E'];
const PRESETS = ['classic', 'showcase', 'minimal', 'creator'] as const;

interface PickedImage {
  uri: string;
  name: string;
  type: string;
}

function buildImageMeta(asset: ImagePicker.ImagePickerAsset, fallbackBase: string): PickedImage {
  const uri = asset.uri;
  const rawName = (asset.fileName || uri.split('/').pop() || '').toLowerCase();
  const mime = (asset.mimeType || '').toLowerCase();
  const isGif = mime === 'image/gif' || rawName.endsWith('.gif');
  const isPng = mime === 'image/png' || rawName.endsWith('.png');
  const isWebp = mime === 'image/webp' || rawName.endsWith('.webp');
  if (isGif) return { uri, name: `${fallbackBase}.gif`, type: 'image/gif' };
  if (isPng) return { uri, name: `${fallbackBase}.png`, type: 'image/png' };
  if (isWebp) return { uri, name: `${fallbackBase}.webp`, type: 'image/webp' };
  return { uri, name: `${fallbackBase}.jpg`, type: 'image/jpeg' };
}

export default function IdentityStudioScreen() {
  const { user, theme, refreshMe, setPickerActive } = useAppStore();
  const palette = useNuvoraTheme(theme);
  const router = useRouter();

  const [displayName, setDisplayName] = useState(user?.display_name || '');
  const [bio, setBio] = useState(user?.bio || '');
  const [location, setLocation] = useState(user?.location || '');
  const [instagramHandle, setInstagramHandle] = useState(user?.instagram_handle || '');
  const [dateOfBirth, setDateOfBirth] = useState(user?.date_of_birth || '');
  const [birthdayVis, setBirthdayVis] = useState<'public' | 'friends' | 'private'>(user?.birthday_visibility || 'private');
  const [accent, setAccent] = useState(user?.accent_color || '#8067EB');
  const [layout, setLayout] = useState<string>(user?.layout_preset || 'classic');
  const [newAvatar, setNewAvatar] = useState<PickedImage | null>(null);
  const [newCover, setNewCover] = useState<PickedImage | null>(null);
  const [saving, setSaving] = useState(false);
  const [progress, setProgress] = useState(0);

  const pickAvatar = async (asGif: boolean) => {
    setPickerActive(true);
    try {
      const res = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        // Must disable cropper for GIF so animated frames are preserved intact
        allowsEditing: !asGif,
        aspect: [1, 1],
        quality: asGif ? 1 : 0.85,
      });
      if (!res.canceled && res.assets[0]) {
        setNewAvatar(buildImageMeta(res.assets[0], 'avatar'));
      }
    } finally {
      setTimeout(() => setPickerActive(false), 600);
    }
  };

  const pickCover = async (asGif: boolean) => {
    setPickerActive(true);
    try {
      const res = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        allowsEditing: !asGif,
        aspect: [16, 9],
        quality: asGif ? 1 : 0.85,
      });
      if (!res.canceled && res.assets[0]) {
        setNewCover(buildImageMeta(res.assets[0], 'cover'));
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
      fd.append('instagram_handle', instagramHandle.trim().replace(/^@+/, ''));
      if (/^\d{4}-\d{2}-\d{2}$/.test(dateOfBirth.trim())) {
        fd.append('date_of_birth', dateOfBirth.trim());
      }
      fd.append('birthday_visibility', birthdayVis);
      fd.append('accent_color', accent);
      fd.append('layout_preset', layout);
      if (newAvatar) {
        fd.append('avatar', newAvatar as any);
      }
      if (newCover) {
        fd.append('cover', newCover as any);
      }
      await uploadWithProgress('/identity-studio', fd, setProgress);
      await refreshMe();
      setNewAvatar(null);
      setNewCover(null);
    } catch (err: any) {
      Alert.alert('Error', err?.message || 'Unable to save profile.');
    } finally {
      setSaving(false);
    }
  };

  const coverPreview = newCover?.uri || resolveMediaUrl(user?.cover_url);
  const avatarPreview = newAvatar?.uri || resolveMediaUrl(user?.avatar_url);

  return (
    <ScrollView style={{ flex: 1, backgroundColor: palette.bg }} contentContainerStyle={{ padding: 16, paddingBottom: 40 }}>
      {/* Live Cover + Avatar (Photo & Animated GIF) Preview & Pickers */}
      <View style={[styles.previewCard, { backgroundColor: palette.surface, borderColor: palette.border }]}>
        <Pressable onPress={() => pickCover(false)} style={styles.coverBox}>
          {coverPreview ? (
            <Image source={{ uri: coverPreview }} style={{ width: '100%', height: '100%' }} resizeMode="cover" />
          ) : (
            <View style={{ width: '100%', height: '100%', backgroundColor: accent }} />
          )}
          <View style={styles.coverActions}>
            <Pressable onPress={() => pickCover(false)} style={styles.coverBadge}>
              <ImageIcon size={14} color="#FFF" />
              <Text style={{ color: '#FFF', fontSize: 11, fontWeight: '700' }}>Foto Cover</Text>
            </Pressable>
            <Pressable onPress={() => pickCover(true)} style={[styles.coverBadge, { backgroundColor: 'rgba(128,103,235,0.92)' }]}>
              <Sparkles size={13} color="#FFF" />
              <Text style={{ color: '#FFF', fontSize: 11, fontWeight: '800' }}>Cover GIF</Text>
            </Pressable>
          </View>
        </Pressable>

        <View style={{ padding: 14, paddingTop: 0 }}>
          <View style={{ flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 }}>
            <Pressable onPress={() => pickAvatar(false)} style={{ marginTop: -36 }}>
              <Avatar uri={avatarPreview} name={displayName || user?.display_name || 'N'} size={78} />
            </Pressable>
            <View style={{ flexDirection: 'row', gap: 6 }}>
              <Pressable onPress={() => pickAvatar(false)} style={[styles.chip, { backgroundColor: palette.elevated, borderColor: palette.border, flexDirection: 'row', alignItems: 'center', gap: 5 }]}>
                <Camera size={14} color={palette.text} />
                <Text style={{ color: palette.text, fontWeight: '700', fontSize: 12 }}>Foto</Text>
              </Pressable>
              <Pressable onPress={() => pickAvatar(true)} style={[styles.chip, { backgroundColor: palette.violetSoft, borderColor: palette.violet, flexDirection: 'row', alignItems: 'center', gap: 5 }]}>
                <Sparkles size={14} color={palette.violet} />
                <Text style={{ color: palette.violet, fontWeight: '800', fontSize: 12 }}>Profil GIF</Text>
              </Pressable>
            </View>
          </View>
          <Text style={{ color: palette.muted, fontSize: 11, marginTop: 8 }}>
            Gunakan tombol &quot;Profil GIF&quot; / &quot;Cover GIF&quot; agar animasi .gif tetap bergerak penuh tanpa ter-crop!
          </Text>
        </View>
      </View>

      {/* Display Name Style Studio Shortcut (NUVORA Plus & Creator Pro) */}
      <Pressable
        onPress={() => router.push('/subscription')}
        style={[styles.styleCard, { backgroundColor: palette.surface, borderColor: palette.violet }]}
      >
        <View style={{ flex: 1 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
            <Crown size={15} color="#F59E0B" />
            <Text style={{ color: palette.text, fontWeight: '800', fontSize: 13 }}>Display Name Style Studio (Plus / Pro)</Text>
          </View>
          <View style={{ marginTop: 6 }}>
            <StyledName
              name={displayName || user?.display_name || 'NUVORA User'}
              nameColor={user?.name_color}
              nameGradient={user?.name_gradient}
              nameFont={user?.name_font}
              fallbackColor={palette.text}
              fontSize={16}
              fontWeight="800"
            />
          </View>
          <Text style={{ color: palette.muted, fontSize: 11, marginTop: 3 }}>
            Ubah warna, style font &amp; gradient nama agar tampil beda di semua komentar, feed, reels, dan chat.
          </Text>
        </View>
      </Pressable>

      <View style={[styles.card, { backgroundColor: palette.surface, borderColor: palette.border }]}>
        <Text style={[styles.label, { color: palette.text }]}>Display Name</Text>
        <TextInput value={displayName} onChangeText={setDisplayName} style={[styles.input, { backgroundColor: palette.elevated, color: palette.text }]} />

        <Text style={[styles.label, { color: palette.text, marginTop: 14 }]}>Biography</Text>
        <TextInput value={bio} onChangeText={setBio} multiline blurOnSubmit={false} style={[styles.input, { backgroundColor: palette.elevated, color: palette.text, minHeight: 80, textAlignVertical: 'top' }]} />

        <Text style={[styles.label, { color: palette.text, marginTop: 14 }]}>Location (Optional)</Text>
        <TextInput value={location} onChangeText={setLocation} style={[styles.input, { backgroundColor: palette.elevated, color: palette.text }]} />

        <Text style={[styles.label, { color: palette.text, marginTop: 14 }]}>Instagram Handle (Opsional)</Text>
        <TextInput
          value={instagramHandle}
          onChangeText={setInstagramHandle}
          placeholder="username_ig"
          placeholderTextColor={palette.muted}
          autoCapitalize="none"
          style={[styles.input, { backgroundColor: palette.elevated, color: palette.text }]}
        />

        <Text style={[styles.label, { color: palette.text, marginTop: 14 }]}>Tanggal Lahir (YYYY-MM-DD)</Text>
        <TextInput
          value={dateOfBirth}
          onChangeText={setDateOfBirth}
          placeholder="2002-11-10"
          placeholderTextColor={palette.muted}
          style={[styles.input, { backgroundColor: palette.elevated, color: palette.text }]}
        />

        <Text style={[styles.label, { color: palette.text, marginTop: 12 }]}>Visibilitas Tanggal Lahir (Sekilas)</Text>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          {([
            ['public', 'Publik'],
            ['friends', 'Teman'],
            ['private', 'Hanya Saya'],
          ] as const).map(([v, lbl]) => (
            <Pressable
              key={v}
              onPress={() => setBirthdayVis(v)}
              style={[
                styles.chip,
                { backgroundColor: birthdayVis === v ? `${accent}26` : palette.elevated, borderColor: birthdayVis === v ? accent : palette.border },
              ]}
            >
              <Text style={{ color: birthdayVis === v ? accent : palette.text, fontWeight: '700', fontSize: 12 }}>{lbl}</Text>
            </Pressable>
          ))}
        </View>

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
          <Text style={{ color: '#FFF', fontWeight: '700' }}>{saving ? `Menyimpan ${progress}%...` : 'Simpan Profil & Foto/GIF'}</Text>
        </Pressable>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  previewCard: { borderRadius: Radius.lg, borderWidth: 1, overflow: 'hidden', marginBottom: 14 },
  coverBox: { height: 136, width: '100%', position: 'relative' },
  coverActions: { position: 'absolute', right: 10, bottom: 10, flexDirection: 'row', gap: 6 },
  coverBadge: {
    backgroundColor: 'rgba(17,19,27,0.82)',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: Radius.pill,
  },
  styleCard: { borderRadius: Radius.lg, borderWidth: 1, padding: 14, marginBottom: 14, flexDirection: 'row', alignItems: 'center' },
  card: { borderRadius: Radius.lg, borderWidth: 1, padding: 18 },
  label: { fontSize: 13, fontWeight: '700', marginBottom: 6 },
  input: { borderRadius: Radius.md, padding: 12, fontSize: 15 },
  chip: { paddingHorizontal: 12, paddingVertical: 8, borderRadius: Radius.pill, borderWidth: 1 },
  btn: { marginTop: 22, borderRadius: Radius.pill, paddingVertical: 14, alignItems: 'center' },
});
