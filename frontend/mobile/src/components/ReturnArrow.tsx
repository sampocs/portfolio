import React from 'react';
import { View } from 'react-native';

interface ReturnArrowProps {
  isUp: boolean;
  color: string;
  size: number; // Width of the triangle; its height is a little less, like the ▲ glyph
  style?: object;
}

/**
 * ReturnArrow - A solid up or down triangle drawn as a shape, so it can be sized to the text beside it and centred
 * on it exactly (the ▲ text glyph sits on the baseline and stays small).
 */
export default function ReturnArrow({ isUp, color, size, style }: ReturnArrowProps) {
  const half = size / 2;
  const height = Math.round(size * 0.82 * 10) / 10;

  return (
    <View
      accessible={false}
      importantForAccessibility="no"
      style={[
        {
          width: 0,
          height: 0,
          borderLeftWidth: half,
          borderRightWidth: half,
          borderLeftColor: 'transparent',
          borderRightColor: 'transparent',
        },
        isUp
          ? { borderBottomWidth: height, borderBottomColor: color }
          : { borderTopWidth: height, borderTopColor: color },
        style,
      ]}
    />
  );
}
