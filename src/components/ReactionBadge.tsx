import React from 'react';
import Svg, { Circle, Ellipse, Path } from 'react-native-svg';

export type ReactionKey = 'like' | 'love' | 'support' | 'laugh' | 'wow' | 'sad' | 'angry' | 'pacman';

export const REACTION_LIST: Array<{ key: ReactionKey; label: string; color: string }> = [
  { key: 'like', label: 'Like', color: '#1877F2' },
  { key: 'love', label: 'Love', color: '#F33E58' },
  { key: 'support', label: 'Care', color: '#F7A928' },
  { key: 'laugh', label: 'Haha', color: '#F7A928' },
  { key: 'wow', label: 'Wow', color: '#F7A928' },
  { key: 'sad', label: 'Sad', color: '#38BDF8' },
  { key: 'angry', label: 'Marah', color: '#E9512A' },
  { key: 'pacman', label: 'Pacman', color: '#FFD21E' },
];

export function ReactionBadge({ type, size = 34 }: { type: ReactionKey; size?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 36 36">
      {type === 'like' && (
        <>
          <Circle cx="18" cy="18" r="17" fill="#1877F2" />
          <Path
            d="M12 16h3.5v9H12zM16.5 16.5l2.7-6.2c.4-.9 1.6-1.1 2.2-.3.4.5.5 1.3.3 2l-.7 3h4.5c1.2 0 2.1 1.1 1.9 2.3l-1.1 6c-.2 1-1.1 1.7-2.1 1.7H16.5v-8.5z"
            fill="#FFFFFF"
          />
        </>
      )}
      {type === 'love' && (
        <>
          <Circle cx="18" cy="18" r="17" fill="#F33E58" />
          <Path
            d="M18 26.2l-1.3-1.2C11.8 20.6 9 18 9 14.7 9 12.1 11 10 13.6 10c1.5 0 2.9.7 3.8 1.9h1.2C19.5 10.7 20.9 10 22.4 10 25 10 27 12.1 27 14.7c0 3.3-2.8 5.9-7.7 10.3L18 26.2z"
            fill="#FFFFFF"
          />
        </>
      )}
      {type === 'support' && (
        <>
          <Circle cx="18" cy="18" r="17" fill="#FFCA3A" />
          <Path d="M12.5 13.5c.8-1 2.2-1 3 0M20.5 13.5c.8-1 2.2-1 3 0" stroke="#4A2E00" strokeWidth="2" strokeLinecap="round" fill="none" />
          <Path
            d="M18 27.5l-1-.9c-3.5-3.1-5.5-5-5.5-7.4 0-1.9 1.4-3.3 3.2-3.3 1.2 0 2.3.6 2.9 1.5h.8c.6-.9 1.7-1.5 2.9-1.5 1.8 0 3.2 1.4 3.2 3.3 0 2.4-2 4.3-5.5 7.4l-1 .9z"
            fill="#F33E58"
          />
        </>
      )}
      {type === 'laugh' && (
        <>
          <Circle cx="18" cy="18" r="17" fill="#FFCA3A" />
          <Path d="M11 14.5c1-1.6 3-1.6 4 0M21 14.5c1-1.6 3-1.6 4 0" stroke="#3B2500" strokeWidth="2.2" strokeLinecap="round" fill="none" />
          <Path d="M10.5 18.5h15c0 4.8-3.4 8.2-7.5 8.2s-7.5-3.4-7.5-8.2z" fill="#4A2000" />
          <Path d="M13.5 23.8c1.3-1.2 3-1.8 4.5-1.8s3.2.6 4.5 1.8c-1.2 1.6-2.8 2.6-4.5 2.6s-3.3-1-4.5-2.6z" fill="#F33E58" />
        </>
      )}
      {type === 'wow' && (
        <>
          <Circle cx="18" cy="18" r="17" fill="#FFCA3A" />
          <Path d="M11 11.2c1.2-.9 2.8-.9 4 0M21 11.2c1.2-.9 2.8-.9 4 0" stroke="#7A4800" strokeWidth="1.9" strokeLinecap="round" fill="none" />
          <Circle cx="13.2" cy="15.2" r="2.1" fill="#2A1D0A" />
          <Circle cx="22.8" cy="15.2" r="2.1" fill="#2A1D0A" />
          <Ellipse cx="18" cy="23.2" rx="3.4" ry="4.6" fill="#4A2000" />
        </>
      )}
      {type === 'sad' && (
        <>
          <Circle cx="18" cy="18" r="17" fill="#FFCA3A" />
          <Path d="M10.5 13c1.4-.3 2.7-.9 3.6-1.8M25.5 13c-1.4-.3-2.7-.9-3.6-1.8" stroke="#7A4800" strokeWidth="1.8" strokeLinecap="round" fill="none" />
          <Circle cx="13.5" cy="16.5" r="2" fill="#2A1D0A" />
          <Circle cx="22.5" cy="16.5" r="2" fill="#2A1D0A" />
          <Path d="M13.5 23.8c1.4-1.5 3-2.1 4.5-2.1s3.1.6 4.5 2.1" stroke="#4A2000" strokeWidth="2" strokeLinecap="round" fill="none" />
          <Path d="M25.2 20.5c0 0 2.6 3.1 2.6 4.7a2.6 2.6 0 1 1-5.2 0c0-1.6 2.6-4.7 2.6-4.7z" fill="#38BDF8" />
        </>
      )}
      {type === 'angry' && (
        <>
          <Circle cx="18" cy="18" r="17" fill="#E9512A" />
          <Circle cx="18" cy="21" r="14" fill="#F97316" opacity={0.55} />
          <Path d="M10 12.2l5.8 2.8M26 12.2l-5.8 2.8" stroke="#3B0D06" strokeWidth="2.3" strokeLinecap="round" fill="none" />
          <Circle cx="13.2" cy="17.2" r="2" fill="#240804" />
          <Circle cx="22.8" cy="17.2" r="2" fill="#240804" />
          <Path d="M12.5 25.2c1.6-2.4 3.5-3.4 5.5-3.4s3.9 1 5.5 3.4" stroke="#3B0D06" strokeWidth="2.3" strokeLinecap="round" fill="none" />
        </>
      )}
      {type === 'pacman' && (
        <>
          <Path d="M18 18L32.7 9.5A17 17 0 1 0 32.7 26.5Z" fill="#FFD21E" />
          <Circle cx="19.2" cy="9.5" r="2.2" fill="#1F1600" />
          <Circle cx="29.8" cy="18" r="2.6" fill="#FFFFFF" />
          <Circle cx="34.4" cy="18" r="1.5" fill="#FDE68A" />
        </>
      )}
    </Svg>
  );
}
