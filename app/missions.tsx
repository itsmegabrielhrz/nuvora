import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Pressable,
  RefreshControl,
  ScrollView,
  Share,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { CheckCircle2, Crown, Gift, Share2, Users } from 'lucide-react-native';
import { apiRequest } from '@/api/client';
import { Avatar } from '@/components/Avatar';
import { useAppStore } from '@/store/useAppStore';
import { Radius, useNuvoraTheme } from '@/theme/tokens';

interface ReferralMission {
  id: string;
  title: string;
  description?: string;
  reward_tier: 'plus' | 'creator';
  reward_label: string;
  duration_months: number;
  invite_target: number;
  invites_current: number;
  progress_pct: number;
  claims_used: number;
  claim_limit: number;
  can_claim: boolean;
  is_completed: boolean;
  last_claim?: { expires_at?: string } | null;
}

interface MissionsPayload {
  referral_code: string;
  referral_link: string;
  total_invites: number;
  missions: ReferralMission[];
  invited_friends: Array<{ username: string; display_name: string; avatar_url?: string | null; joined_at: string }>;
  claims_history: Array<{ id: string; event_title?: string; reward_tier: string; claimed_at: string; expires_at: string }>;
}

export default function MissionsScreen() {
  const theme = useAppStore((s) => s.theme);
  const refreshMe = useAppStore((s) => s.refreshMe);
  const palette = useNuvoraTheme(theme);

  const [data, setData] = useState<MissionsPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [claimingId, setClaimingId] = useState<string | null>(null);

  const load = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    try {
      const res = await apiRequest<MissionsPayload>('/referrals/missions', { fresh: true });
      setData(res);
    } catch (err: any) {
      if (!silent) Alert.alert('Misi Free Trial', err?.message || 'Gagal memuat data misi.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    load(false);
  }, [load]);

  const handleShare = async () => {
    if (!data) return;
    await Share.share({
      message: `Gabung ke NUVORA yuk! Gunakan kode undangan saya: ${data.referral_code}\n${data.referral_link}`,
    }).catch(() => {});
  };

  const handleClaim = async (m: ReferralMission) => {
    if (claimingId || !m.can_claim) return;
    setClaimingId(m.id);
    try {
      const res = await apiRequest<{ claim: { message: string }; missions?: MissionsPayload }>('/referrals/claim', {
        method: 'POST',
        body: { event_id: m.id },
      });
      if (res.missions) setData(res.missions);
      await refreshMe().catch(() => {});
      Alert.alert('Free Trial Aktif!', res.claim?.message || `Paket ${m.reward_label} berhasil diklaim!`);
    } catch (err: any) {
      Alert.alert('Belum Bisa Klaim', err?.message || 'Gagal mengklaim Free Trial.');
    } finally {
      setClaimingId(null);
    }
  };

  if (loading && !data) {
    return (
      <View style={{ flex: 1, backgroundColor: palette.bg, justifyContent: 'center', alignItems: 'center' }}>
        <ActivityIndicator color={palette.violet} />
      </View>
    );
  }

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: palette.bg }}
      contentContainerStyle={{ padding: 16, paddingBottom: 44 }}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); load(true); }} tintColor={palette.violet} />}
    >
      {/* Referral Code & Share Card */}
      <View style={[styles.card, { backgroundColor: palette.surface, borderColor: palette.violet }]}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 6 }}>
          <Gift size={18} color={palette.mint} />
          <Text style={{ color: palette.text, fontWeight: '800', fontSize: 16 }}>Misi Undang Teman — Free Trial</Text>
        </View>
        <Text style={{ color: palette.muted, fontSize: 13, marginBottom: 14 }}>
          Undang teman mendaftar ke NUVORA dengan kode Anda dan klaim gratis NUVORA Plus atau Creator Pro.
        </Text>

        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', padding: 12, borderRadius: 14, backgroundColor: palette.elevated, marginBottom: 12 }}>
          <View>
            <Text style={{ color: palette.muted, fontSize: 11 }}>Kode Undangan Anda</Text>
            <Text style={{ color: palette.violet, fontWeight: '900', fontSize: 20, letterSpacing: 1.5 }}>{data?.referral_code || '-'}</Text>
          </View>
          <View style={{ alignItems: 'flex-end' }}>
            <Text style={{ color: palette.muted, fontSize: 11 }}>Teman Diundang</Text>
            <Text style={{ color: palette.mint, fontWeight: '900', fontSize: 20 }}>{data?.total_invites || 0}</Text>
          </View>
        </View>

        <Pressable onPress={handleShare} style={[styles.btn, { backgroundColor: palette.violet, flexDirection: 'row', gap: 8 }]}>
          <Share2 size={16} color="#FFF" />
          <Text style={{ color: '#FFF', fontWeight: '800', fontSize: 14 }}>Bagikan Tautan &amp; Kode Undangan</Text>
        </Pressable>
      </View>

      {/* Active Missions */}
      {(data?.missions || []).length === 0 ? (
        <View style={[styles.card, { backgroundColor: palette.surface, borderColor: palette.border }]}>
          <Text style={{ color: palette.muted, fontSize: 13 }}>Belum ada event Free Trial yang aktif saat ini.</Text>
        </View>
      ) : (
        (data?.missions || []).map((m) => (
          <View key={m.id} style={[styles.card, { backgroundColor: palette.surface, borderColor: m.is_completed ? palette.mint : palette.border }]}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8, marginBottom: 6 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flex: 1 }}>
                <Crown size={16} color={m.reward_tier === 'creator' ? '#F59E0B' : palette.violet} />
                <Text style={{ color: palette.text, fontWeight: '800', fontSize: 15, flexShrink: 1 }}>{m.title}</Text>
              </View>
              <View style={{ paddingHorizontal: 8, paddingVertical: 3, borderRadius: 99, backgroundColor: m.is_completed ? palette.mintSoft : palette.violetSoft }}>
                <Text style={{ color: m.is_completed ? palette.mint : palette.violet, fontSize: 10, fontWeight: '800' }}>
                  {m.is_completed ? 'SELESAI' : `${m.duration_months} BULAN`}
                </Text>
              </View>
            </View>

            {m.description ? <Text style={{ color: palette.muted, fontSize: 12, marginBottom: 10 }}>{m.description}</Text> : null}

            <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginBottom: 6 }}>
              <Text style={{ color: palette.text, fontSize: 12, fontWeight: '700' }}>
                Progres: {m.invites_current} / {m.invite_target} teman
              </Text>
              <Text style={{ color: palette.muted, fontSize: 12 }}>{m.progress_pct}%</Text>
            </View>
            <View style={{ height: 9, borderRadius: 99, backgroundColor: palette.elevated, overflow: 'hidden', marginBottom: 12 }}>
              <View style={{ height: '100%', width: `${m.progress_pct}%`, backgroundColor: m.is_completed ? palette.mint : palette.violet }} />
            </View>

            {m.is_completed ? (
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                <CheckCircle2 size={15} color={palette.mint} />
                <Text style={{ color: palette.mint, fontSize: 12, fontWeight: '700' }}>
                  Sudah Diklaim ({m.claims_used}/{m.claim_limit}x)
                </Text>
              </View>
            ) : (
              <Pressable
                onPress={() => handleClaim(m)}
                disabled={!m.can_claim || claimingId === m.id}
                style={[
                  styles.btn,
                  {
                    backgroundColor: m.can_claim ? palette.violet : palette.elevated,
                    opacity: claimingId === m.id ? 0.6 : 1,
                  },
                ]}
              >
                <Text style={{ color: m.can_claim ? '#FFF' : palette.muted, fontWeight: '800', fontSize: 13 }}>
                  {claimingId === m.id
                    ? 'Mengaktifkan...'
                    : m.can_claim
                      ? `Claim ${m.reward_label} (${m.duration_months} Bulan)`
                      : `Undang ${Math.max(0, m.invite_target - m.invites_current)} Teman Lagi`}
                </Text>
              </Pressable>
            )}
          </View>
        ))
      )}

      {/* Invited Friends */}
      <View style={[styles.card, { backgroundColor: palette.surface, borderColor: palette.border }]}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 10 }}>
          <Users size={15} color={palette.violet} />
          <Text style={{ color: palette.text, fontWeight: '800', fontSize: 14 }}>
            Teman yang Bergabung ({data?.invited_friends?.length || 0})
          </Text>
        </View>
        {(data?.invited_friends || []).length === 0 ? (
          <Text style={{ color: palette.muted, fontSize: 12 }}>Belum ada teman yang mendaftar lewat kode Anda.</Text>
        ) : (
          (data?.invited_friends || []).map((f) => (
            <View key={f.username} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 8, borderTopWidth: 1, borderTopColor: palette.border }}>
              <Avatar uri={f.avatar_url} name={f.display_name} size={32} />
              <View style={{ flex: 1 }}>
                <Text style={{ color: palette.text, fontWeight: '700', fontSize: 13 }}>{f.display_name}</Text>
                <Text style={{ color: palette.muted, fontSize: 11 }}>@{f.username}</Text>
              </View>
            </View>
          ))
        )}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: Radius.lg, borderWidth: 1, padding: 16, marginBottom: 14 },
  btn: { paddingVertical: 12, borderRadius: Radius.pill, alignItems: 'center', justifyContent: 'center' },
});
