import React from 'react';
import { Platform, Text, TextStyle, View } from 'react-native';
import Svg, { Defs, LinearGradient, Stop, Text as SvgText } from 'react-native-svg';

export const NAME_GRADIENTS: Array<{ key: string; label: string; colors: [string, string, ...string[]] }> = [
  { key: '', label: 'Solid / Default', colors: ['#8067EB', '#8067EB'] },
  { key: 'aurora', label: 'Aurora', colors: ['#8067EB', '#48D9C1'] },
  { key: 'sunset', label: 'Sunset Blaze', colors: ['#FF512F', '#F09819', '#DD2476'] },
  { key: 'gold', label: 'Royal Gold', colors: ['#F59E0B', '#FDE047', '#F97316'] },
  { key: 'cyber', label: 'Cyber Neon', colors: ['#06B6D4', '#3B82F6', '#A855F7'] },
  { key: 'crimson', label: 'Crimson Fire', colors: ['#F43F5E', '#FB7185', '#FBBF24'] },
  { key: 'emerald', label: 'Emerald Wave', colors: ['#10B981', '#34D399', '#2DD4BF'] },
  { key: 'royal', label: 'Royal Pink', colors: ['#6366F1', '#EC4899', '#F43F5E'] },
  { key: 'neon_mint', label: 'Neon Mint', colors: ['#00F5A0', '#00D9F5'] },
];

export const NAME_SOLIDS: Array<{ hex: string; label: string }> = [
  { hex: '', label: 'Default' },
  { hex: '#8067EB', label: 'Violet' },
  { hex: '#48D9C1', label: 'Mint' },
  { hex: '#F59E0B', label: 'Gold' },
  { hex: '#EC4899', label: 'Pink' },
  { hex: '#38BDF8', label: 'Sky' },
  { hex: '#22C55E', label: 'Emerald' },
  { hex: '#F43F5E', label: 'Crimson' },
  { hex: '#A855F7', label: 'Royal' },
  { hex: '#FB923C', label: 'Sunset' },
];

export const NAME_FONTS: Array<{ key: string; label: string }> = [
  { key: 'default', label: 'Default' },
  { key: 'serif', label: 'Royal Serif' },
  { key: 'mono', label: 'Cyber Mono' },
  { key: 'bold_italic', label: 'Bold Italic' },
  { key: 'wide', label: 'Luxury Wide' },
  { key: 'elegant', label: 'Elegant' },
];

interface StyledNameProps {
  name: string;
  nameColor?: string | null;
  nameGradient?: string | null;
  nameFont?: string | null;
  fallbackColor: string;
  fontSize?: number;
  fontWeight?: TextStyle['fontWeight'];
  style?: TextStyle;
}

export function StyledName({
  name,
  nameColor,
  nameGradient,
  nameFont,
  fallbackColor,
  fontSize = 15,
  fontWeight = '700',
  style,
}: StyledNameProps) {
  const fontKey = nameFont || 'default';
  const displayText = fontKey === 'wide' ? name.toUpperCase() : name;

  const fontFamily =
    fontKey === 'serif' || fontKey === 'elegant'
      ? Platform.select({ ios: 'Georgia', android: 'serif', default: 'serif' })
      : fontKey === 'mono'
        ? Platform.select({ ios: 'Menlo', android: 'monospace', default: 'monospace' })
        : undefined;

  const fontStyle: 'normal' | 'italic' = fontKey === 'bold_italic' || fontKey === 'elegant' ? 'italic' : 'normal';
  const letterSpacing = fontKey === 'wide' ? 1.1 : fontKey === 'elegant' ? 0.4 : 0;

  const grad = nameGradient ? NAME_GRADIENTS.find((g) => g.key === nameGradient && g.key !== '') : null;

  if (grad) {
    const gradId = `ng_${grad.key}_${fontSize}_${displayText.length}`;
    const charW = fontSize * (fontKey === 'wide' ? 0.72 : fontKey === 'mono' ? 0.65 : 0.62);
    const svgW = Math.max(40, Math.min(280, Math.ceil(displayText.length * charW) + 12));
    const svgH = Math.ceil(fontSize * 1.38);

    return (
      <View style={{ height: svgH, justifyContent: 'center' }}>
        <Svg width={svgW} height={svgH}>
          <Defs>
            <LinearGradient id={gradId} x1="0%" y1="0%" x2="100%" y2="0%">
              {grad.colors.map((hex, i) => (
                <Stop
                  key={i}
                  offset={`${Math.round((i / Math.max(1, grad.colors.length - 1)) * 100)}%`}
                  stopColor={hex}
                />
              ))}
            </LinearGradient>
          </Defs>
          <SvgText
            fill={`url(#${gradId})`}
            fontSize={fontSize}
            fontWeight={String(fontWeight || '700')}
            fontStyle={fontStyle}
            fontFamily={fontFamily}
            letterSpacing={letterSpacing}
            x={0}
            y={Math.round(fontSize * 1.05)}
          >
            {displayText}
          </SvgText>
        </Svg>
      </View>
    );
  }

  return (
    <Text
      numberOfLines={1}
      style={[
        {
          color: nameColor && /^#[0-9a-fA-F]{6}$/.test(nameColor) ? nameColor : fallbackColor,
          fontSize,
          fontWeight,
          fontFamily,
          fontStyle,
          letterSpacing,
        },
        style,
      ]}
    >
      {displayText}
    </Text>
  );
}
