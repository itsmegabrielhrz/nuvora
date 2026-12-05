import React, { useEffect, useMemo, useState } from 'react';
import { Image, StyleSheet, Text, View } from 'react-native';
import { resolveMediaUrl } from '@/api/client';
import { BrandColors } from '@/theme/tokens';

interface AvatarProps {
  uri?: string | null;
  name: string;
  size?: number;
}

export const Avatar = React.memo(function Avatar({ uri, name, size = 40 }: AvatarProps) {
  const resolved = resolveMediaUrl(uri);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [resolved]);

  const initials = useMemo(
    () =>
      (name || 'N')
        .replace(/[^a-zA-Z0-9 ]/g, '')
        .trim()
        .slice(0, 2)
        .toUpperCase() || 'N',
    [name]
  );

  const imgStyle = useMemo(
    () => ({
      width: size,
      height: size,
      borderRadius: size / 2,
      backgroundColor: BrandColors.surfaceDarkElevated,
    }),
    [size]
  );

  if (resolved && !failed) {
    return (
      <Image
        source={{ uri: resolved }}
        fadeDuration={0}
        onError={() => setFailed(true)}
        style={imgStyle}
      />
    );
  }

  return (
    <View style={[styles.fallback, { width: size, height: size, borderRadius: size / 2 }]}>
      <Text style={[styles.initials, { fontSize: Math.max(12, Math.round(size * 0.36)) }]}>{initials}</Text>
    </View>
  );
});

const styles = StyleSheet.create({
  fallback: {
    backgroundColor: BrandColors.violet,
    alignItems: 'center',
    justifyContent: 'center',
  },
  initials: {
    color: '#FFFFFF',
    fontWeight: '700',
  },
});
