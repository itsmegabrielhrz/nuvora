import React, { useEffect, useState } from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Award } from 'lucide-react-native';
import { apiRequest } from '@/api/client';
import { useAppStore } from '@/store/useAppStore';
import { Radius, useNuvoraTheme } from '@/theme/tokens';

export default function CreatorSpaceScreen() {
  const { theme } = useAppStore();
  const palette = useNuvoraTheme(theme);
  const [data, setData] = useState<any>(null);

  useEffect(() => {
    apiRequest('/creator-space').then(setData).catch(() => {});
  }, []);

  if (!data) {
    return (
      <View style={{ flex: 1, backgroundColor: palette.bg, justifyContent: 'center', alignItems: 'center' }}>
        <ActivityIndicator color={palette.violet} />
      </View>
    );
  }

  const sum = data.analytics?.summary || {};
  const journey = data.journey || {};

  return (
    <ScrollView style={{ flex: 1, backgroundColor: palette.bg }} contentContainerStyle={{ padding: 14 }}>
      <View style={styles.grid}>
        {[
          ['Posts', sum.total_posts || 0],
          ['Reactions', sum.total_reactions || 0],
          ['Views', sum.total_views || 0],
        ].map(([lbl, val]) => (
          <View key={String(lbl)} style={[styles.statCard, { backgroundColor: palette.surface, borderColor: palette.border }]}>
            <Text style={{ color: palette.muted, fontSize: 12 }}>{lbl}</Text>
            <Text style={{ color: palette.text, fontWeight: '800', fontSize: 22, marginTop: 4 }}>{val}</Text>
          </View>
        ))}
      </View>

      <View style={[styles.card, { backgroundColor: palette.surface, borderColor: palette.border }]}>
        <Text style={{ color: palette.text, fontWeight: '800', fontSize: 16 }}>
          Social Journey — Level {journey.xp?.level || 1}
        </Text>
        <Text style={{ color: palette.muted, marginTop: 4 }}>
          {journey.xp?.total_xp || 0} / {journey.next_level_xp || 150} XP
        </Text>

        <View style={{ marginTop: 14, gap: 10 }}>
          {(journey.achievements || []).map((a: any) => {
            const unlocked = Boolean(a.unlocked_at);
            return (
              <View
                key={a.id}
                style={[styles.achRow, { backgroundColor: palette.elevated, opacity: unlocked ? 1 : 0.5 }]}
              >
                <Award size={20} color={unlocked ? palette.mint : palette.muted} />
                <View style={{ flex: 1 }}>
                  <Text style={{ color: palette.text, fontWeight: '700' }}>{a.title}</Text>
                  <Text style={{ color: palette.muted, fontSize: 12 }}>{a.description}</Text>
                </View>
                <Text style={{ color: palette.violet, fontWeight: '700', fontSize: 12 }}>+{a.xp_reward} XP</Text>
              </View>
            );
          })}
        </View>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  grid: { flexDirection: 'row', gap: 10, marginBottom: 14 },
  statCard: { flex: 1, padding: 14, borderRadius: Radius.md, borderWidth: 1 },
  card: { borderRadius: Radius.lg, borderWidth: 1, padding: 16 },
  achRow: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 12, borderRadius: Radius.md },
});
