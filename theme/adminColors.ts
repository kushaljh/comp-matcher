// Live colours for the legacy admin screens.
//
// The admin tree still speaks the old token names (textPrimary, creamDark,
// brassDark …). theme/tokens.ts resolves those ONCE, at import time, to the
// dark palette, so in light mode the admin text came out cream-on-cream.
// This maps the same old names onto the palette the app is actually showing,
// so admin screens follow the light/dark switch like every other screen.
//
// Keep the mapping in step with the remapping table at the top of tokens.ts.

import { useMemo } from 'react';
import type { ThemeColors } from './palette';
import { useTheme } from './ThemeProvider';

export function mapAdminColors(c: ThemeColors) {
  return {
    // Surfaces
    navy: c.bg,
    cream: c.bg,
    creamDark: c.surface,
    white: c.surface,
    // Accents
    brass: c.brass,
    brassDark: c.brassLight,
    red: c.red,
    // Text
    textPrimary: c.ink,
    textSecondary: c.ink2,
    textInverse: c.ink,
    // Utility
    border: c.cardLine,
    disabled: c.ink2,
  } as const;
}

export type AdminColors = ReturnType<typeof mapAdminColors>;

export function useAdminColors(): AdminColors {
  const { colors } = useTheme();
  return useMemo(() => mapAdminColors(colors), [colors]);
}
