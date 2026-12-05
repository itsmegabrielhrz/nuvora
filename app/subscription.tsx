import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Alert, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Crown, Sparkles } from 'lucide-react-native';
import { apiRequest } from '@/api/client';
import { NAME_EFFECTS, NAME_FONTS, NAME_GRADIENTS, NAME_SOLIDS, StyledName } from '@/components/StyledName';
import { useAppStore } from '@/store/useAppStore';
import { Radius, useNuvoraTheme } from '@/theme/tokens';

export default function SubscriptionScreen() {
  const { user, theme, refreshMe } = useAppStore();
  const palette = useNuvoraTheme(theme);
  const [plans, setPlans] = useState<any[]>([]);
  const [activeSub, setActiveSub] = useState<any>(null);
  const [isPremium, setIsPremium] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  // Display Name Customization State
  const [nameColor, setNameColor] = useState<string>(user?.name_color || '');
  const [nameGradient, setNameGradient] = useState<string>(user?.name_gradient || '');
  const [nameFont, setNameFont] = useState<string>(user?.name_font || 'default');
  const [nameEffect, setNameEffect] = useState<string>(user?.name_effect || 'none');

  useEffect(() => {
    apiRequest<{ plans: any[]; active_sub: any; is_premium?: boolean; name_style?: any }>('/subscription')
      .then((res) => {
        setPlans(res.plans || []);
        setActiveSub(res.active_sub || null);
        setIsPremium(Boolean(res.is_premium || user?.admin_role));
        if (res.name_style) {
          setNameColor(res.name_style.name_color || '');
          setNameGradient(res.name_style.name_gradient || '');
          setNameFont(res.name_style.name_font || 'default');
          setNameEffect(res.name_style.name_effect || 'none');
        }
      })
      .finally(() => setLoading(false));
  }, [user?.admin_role]);

  const saveNameStyle = async () => {
    if (!isPremium) {
      Alert.alert('Khusus Plus & Creator Pro', 'Aktifkan paket NUVORA Plus atau Creator Pro untuk menggunakan warna, font, gradient, & animasi nama.');
      return;
    }
    setSaving(true);
    try {
      await apiRequest('/name-style', {
        method: 'POST',
        body: {
          name_color: nameGradient ? '' : nameColor,
          name_gradient: nameGradient,
          name_font: nameFont,
          name_effect: nameEffect,
        },
      });
      await refreshMe().catch(() => {});
    } catch (err: any) {
      Alert.alert('Gagal', err?.message || 'Tidak dapat menyimpan gaya nama.');
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <View style={{ flex: 1, backgroundColor: palette.bg, justifyContent: 'center', alignItems: 'center' }}>
        <ActivityIndicator color={palette.violet} />
      </View>
    );
  }

  return (
    <ScrollView style={{ flex: 1, backgroundColor: palette.bg }} contentContainerStyle={{ padding: 14, paddingBottom: 42 }}>
      <View style={[styles.card, { backgroundColor: palette.surface, borderColor: palette.border }]}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <Crown size={20} color={palette.mint} />
          <Text style={{ color: palette.text, fontWeight: '800', fontSize: 17 }}>NUVORA Plus &amp; Creator Pro</Text>
        </View>
        <Text style={{ color: palette.muted, marginTop: 6 }}>
          Paket Aktif: {activeSub?.name || (isPremium ? 'Creator Pro (Admin)' : 'NUVORA Free')}
        </Text>
      </View>

      {/* Exclusive Display Name Style Studio */}
      <View style={[styles.card, { backgroundColor: palette.surface, borderColor: palette.violet }]}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
            <Sparkles size={17} color={palette.mint} />
            <Text style={{ color: palette.text, fontWeight: '800', fontSize: 15 }}>Display Name Style Studio</Text>
          </View>
          <View style={{ backgroundColor: isPremium ? palette.mintSoft : palette.elevated, paddingHorizontal: 8, paddingVertical: 3, borderRadius: 99 }}>
            <Text style={{ color: isPremium ? palette.mint : palette.muted, fontSize: 10, fontWeight: '800' }}>
              {isPremium ? 'UNLOCKED' : 'PLUS / PRO'}
            </Text>
          </View>
        </View>

        <Text style={{ color: palette.muted, fontSize: 12, marginBottom: 12 }}>
          Ubah warna solid, gradient mewah, &amp; gaya font Display Name Anda — terlihat di Beranda, Komentar, Profil, Reels &amp; Pesan!
        </Text>

        {/* Live Preview Box */}
        <View style={{ padding: 16, borderRadius: 14, backgroundColor: palette.elevated, alignItems: 'center', marginBottom: 14 }}>
          <Text style={{ color: palette.muted, fontSize: 10, fontWeight: '700', marginBottom: 6 }}>LIVE PREVIEW</Text>
          <StyledName
            name={user?.display_name || 'NUVORA Creator'}
            nameColor={nameGradient ? null : nameColor}
            nameGradient={nameGradient || null}
            nameFont={nameFont}
            nameEffect={nameEffect}
            fallbackColor={palette.text}
            fontSize={20}
            fontWeight="800"
            forceAnimate
          />
        </View>

        {/* Gradient Presets */}
        <Text style={[styles.sectionLbl, { color: palette.text }]}>Gradient Terbaik</Text>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 7, marginBottom: 14 }}>
          {NAME_GRADIENTS.map((g) => {
            const active = nameGradient === g.key;
            return (
              <Pressable
                key={g.key || 'none'}
                onPress={() => setNameGradient(g.key)}
                style={[
                  styles.chip,
                  {
                    backgroundColor: g.key ? g.colors[0] : palette.elevated,
                    borderColor: active ? '#FFFFFF' : 'transparent',
                    borderWidth: 2,
                  },
                ]}
              >
                <Text style={{ color: g.key ? '#FFF' : palette.text, fontWeight: '700', fontSize: 11 }}>{g.label}</Text>
              </Pressable>
            );
          })}
        </View>

        {/* Solid Colors */}
        <Text style={[styles.sectionLbl, { color: palette.text }]}>Warna Solid (jika Gradient: Solid)</Text>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 14 }}>
          {NAME_SOLIDS.map((s) => {
            const active = !nameGradient && nameColor === s.hex;
            return (
              <Pressable
                key={s.label}
                onPress={() => {
                  setNameGradient('');
                  setNameColor(s.hex);
                }}
                style={{
                  width: 32,
                  height: 32,
                  borderRadius: 16,
                  backgroundColor: s.hex || palette.elevated,
                  borderWidth: active ? 3 : 1,
                  borderColor: active ? '#FFFFFF' : palette.border,
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                {!s.hex && <Text style={{ color: palette.text, fontSize: 10, fontWeight: '800' }}>A</Text>}
              </Pressable>
            );
          })}
        </View>

        {/* Font Styles */}
        <Text style={[styles.sectionLbl, { color: palette.text }]}>Gaya Font</Text>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 7, marginBottom: 14 }}>
          {NAME_FONTS.map((f) => {
            const active = nameFont === f.key;
            return (
              <Pressable
                key={f.key}
                onPress={() => setNameFont(f.key)}
                style={[
                  styles.chip,
                  {
                    backgroundColor: active ? palette.violetSoft : palette.elevated,
                    borderColor: active ? palette.violet : palette.border,
                    borderWidth: 1,
                  },
                ]}
              >
                <Text style={{ color: active ? palette.violet : palette.text, fontWeight: '700', fontSize: 12 }}>{f.label}</Text>
              </Pressable>
            );
          })}
        </View>

        {/* Display Name Animation Effects */}
        <Text style={[styles.sectionLbl, { color: palette.text }]}>Efek Animasi Display Name</Text>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 7, marginBottom: 16 }}>
          {NAME_EFFECTS.map((ef) => {
            const active = nameEffect === ef.key;
            return (
              <Pressable
                key={ef.key}
                onPress={() => setNameEffect(ef.key)}
                style={[
                  styles.chip,
                  {
                    backgroundColor: active ? palette.mintSoft : palette.elevated,
                    borderColor: active ? palette.mint : palette.border,
                    borderWidth: 1,
                  },
                ]}
              >
                <Text style={{ color: active ? palette.mint : palette.text, fontWeight: '700', fontSize: 12 }}>{ef.label}</Text>
              </Pressable>
            );
          })}
        </View>

        <Pressable
          onPress={saveNameStyle}
          disabled={saving}
          style={[styles.saveBtn, { backgroundColor: isPremium ? palette.violet : palette.elevated, opacity: saving ? 0.6 : 1 }]}
        >
          <Text style={{ color: isPremium ? '#FFF' : palette.muted, fontWeight: '800' }}>
            {saving ? 'Menyimpan...' : isPremium ? 'Simpan Gaya Display Name' : 'Khusus NUVORA Plus & Creator Pro'}
          </Text>
        </Pressable>
      </View>

      {/* Plans */}
      {plans.map((pl) => {
        const feats: string[] = (() => {
          try { return JSON.parse(pl.features_json || '[]'); } catch { return []; }
        })();
        return (
          <View key={pl.id} style={[styles.card, { backgroundColor: palette.surface, borderColor: palette.border }]}>
            <Text style={{ color: palette.text, fontWeight: '800', fontSize: 17 }}>{pl.name}</Text>
            <Text style={{ color: palette.violet, fontWeight: '800', fontSize: 22, marginVertical: 6 }}>
              {Number(pl.price_cents) === 0 ? 'Free' : `$${(Number(pl.price_cents) / 100).toFixed(2)}/mo`}
            </Text>
            {feats.map((f) => (
              <Text key={f} style={{ color: palette.muted, marginTop: 4 }}>- {f}</Text>
            ))}
            {pl.code !== 'free' && (
              <>
                <Text style={{ color: palette.mint, marginTop: 4, fontWeight: '700' }}>- Custom Display Name Color, Font, Gradient &amp; Efek Animasi</Text>
                <Text style={{ color: palette.mint, marginTop: 4, fontWeight: '700' }}>- Tema Shimeji Eksklusif (Kuromi, Cinnamoroll, Pikachu, Miku Teal)</Text>
                <Text style={{ color: palette.mint, marginTop: 4, fontWeight: '700' }}>- Animated GIF Profile Avatar &amp; Cover</Text>
              </>
            )}
          </View>
        );
      })}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: Radius.lg, borderWidth: 1, padding: 16, marginBottom: 12 },
  sectionLbl: { fontSize: 12, fontWeight: '700', marginBottom: 8 },
  chip: { paddingHorizontal: 11, paddingVertical: 6, borderRadius: 99 },
  saveBtn: { borderRadius: Radius.pill, paddingVertical: 13, alignItems: 'center' },
});
