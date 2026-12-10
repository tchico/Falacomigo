// Shared bits for the drawings that replace emoji (play-testing: the children didn't recognise them). Every drawing is
// flat colour with the same ink outline as Gui, on a 100 × 100 canvas, so they sit together on screen.
import type { ReactNode } from 'react';
import Svg from 'react-native-svg';
import { colors } from '../theme';

export const INK = colors.ink;
/** Outline width on the 100 × 100 canvas. */
export const LINE = 2.6;
export const outline = { stroke: INK, strokeWidth: LINE, strokeLinejoin: 'round' as const, strokeLinecap: 'round' as const };

export function Art({ size, children, label }: { size: number; children: ReactNode; label?: string }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 100 100" accessibilityLabel={label}>
      {children}
    </Svg>
  );
}
