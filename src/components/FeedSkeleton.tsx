import React from 'react';
import { StyleSheet, View } from 'react-native';
import { ThemePalette } from '@/theme/tokens';

interface FeedSkeletonProps {
  palette: ThemePalette;
  count?: number;
}

/**
 * Zero-JS-animation lightweight skeleton placeholders (per expo-data-fetching & expo-animation:
 * never run looping JS timers inside loading placeholders).
 */
export const FeedSkeleton = React.memo(function FeedSkeleton({ palette, count = 3 }: FeedSkeletonProps) {
  const items = Array.from({ length: count });
  return (
    <View style={{ paddingTop: 4 }}>
      {items.map((_, idx: number) => (
        <View
          key={idx}
          style={[styles.card, { backgroundColor: palette.surface, borderColor: palette.border }]}
        >
          <View style={styles.row}>
            <View style={[styles.avatar, { backgroundColor: palette.elevated }]} />
            <View style={{ flex: 1, gap: 6 }}>
              <View style={[styles.lineShort, { backgroundColor: palette.elevated }]} />
              <View style={[styles.lineTiny, { backgroundColor: palette.elevated }]} />
            </View>
          </View>
          <View style={[styles.lineFull, { backgroundColor: palette.elevated }]} />
          <View style={[styles.lineMid, { backgroundColor: palette.elevated }]} />
          {idx === 0 && <View style={[styles.mediaBox, { backgroundColor: palette.elevated }]} />}
          <View style={[styles.footer, { borderTopColor: palette.border }]}>
            <View style={[styles.pill, { backgroundColor: palette.elevated }]} />
            <View style={[styles.pill, { backgroundColor: palette.elevated }]} />
            <View style={[styles.pill, { backgroundColor: palette.elevated }]} />
          </View>
        </View>
      ))}
    </View>
  );
});

const styles = StyleSheet.create({
  card: { borderRadius: 18, borderWidth: 1, padding: 16, marginBottom: 14 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 14 },
  avatar: { width: 42, height: 42, borderRadius: 21 },
  lineShort: { width: '44%', height: 13, borderRadius: 6 },
  lineTiny: { width: '26%', height: 10, borderRadius: 5 },
  lineFull: { width: '96%', height: 13, borderRadius: 6, marginBottom: 8 },
  lineMid: { width: '72%', height: 13, borderRadius: 6, marginBottom: 12 },
  mediaBox: { width: '100%', height: 180, borderRadius: 12, marginBottom: 12 },
  footer: { flexDirection: 'row', justifyContent: 'space-between', paddingTop: 12, borderTopWidth: 1 },
  pill: { width: 68, height: 26, borderRadius: 13 },
});
