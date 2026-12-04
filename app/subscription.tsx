import React, { useEffect, useState } from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Crown } from 'lucide-react-native';
import { apiRequest } from '@/api/client';
import { useAppStore } from '@/store/useAppStore';
import { Radius, useNuvoraTheme } from '@/theme/tokens';

export default function SubscriptionScreen() {
  const { theme } = useAppStore();
  const palette = useNuvoraTheme(theme);
  const [plans, setPlans] = useState<any[]>([]);
  const [activeSub, setActiveSub] = useState<any>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    apiRequest<{ plans: any[]; active_sub: any }>('/subscription')
      .then((res) => {
        setPlans(res.plans || []);
        setActiveSub(res.active_sub || null);
      })
      .finally(() => setLoading(false));
  }, []);

  if (loading) {
    return (
      <View style={{ flex: 1, backgroundColor: palette.bg, justifyContent: 'center', alignItems: 'center' }}>
        <ActivityIndicator color={palette.violet} />
      </View>
    );
  }

  return (
    <ScrollView style={{ flex: 1, backgroundColor: palette.bg }} contentContainerStyle={{ padding: 14 }}>
      <View style={[styles.card, { backgroundColor: palette.surface, borderColor: palette.border }]}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <Crown size={20} color={palette.mint} />
          <Text style={{ color: palette.text, fontWeight: '800', fontSize: 17 }}>NUVORA Plus</Text>
        </View>
        <Text style={{ color: palette.muted, marginTop: 6 }}>
          Current Plan: {activeSub?.name || 'NUVORA Free'}
        </Text>
      </View>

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
          </View>
        );
      })}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: Radius.lg, borderWidth: 1, padding: 16, marginBottom: 12 },
});
