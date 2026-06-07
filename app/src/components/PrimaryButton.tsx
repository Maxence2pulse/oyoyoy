// PrimaryButton.tsx — Bouton or principal (dégradé, relief, ressort au tap).

import React, { useRef } from 'react';
import { Animated, Pressable, StyleSheet, Text } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { FONTS } from '../theme';

export function PrimaryButton({
  label,
  disabled = false,
  onPress,
}: {
  label: string;
  disabled?: boolean;
  onPress: () => void;
}): React.JSX.Element {
  const scale = useRef(new Animated.Value(1)).current;
  const press = (to: number): void => {
    Animated.spring(scale, { toValue: to, useNativeDriver: true, speed: 50, bounciness: 6 }).start();
  };
  return (
    <Animated.View style={[styles.wrap, { transform: [{ scale }] }, disabled && styles.disabled]}>
      <Pressable
        onPress={onPress}
        onPressIn={() => !disabled && press(0.96)}
        onPressOut={() => press(1)}
        disabled={disabled}
        accessibilityRole="button"
        accessibilityLabel={label}
        style={styles.btn}
      >
        <LinearGradient
          colors={['#d8b258', '#a87f2e']}
          start={{ x: 0, y: 0 }}
          end={{ x: 0, y: 1 }}
          style={StyleSheet.absoluteFill}
          pointerEvents="none"
        />
        <Text style={styles.text}>{label}</Text>
      </Pressable>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    borderRadius: 14,
    shadowColor: '#a87f2e',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.4,
    shadowRadius: 18,
    elevation: 8,
  },
  disabled: { opacity: 0.45 },
  btn: {
    borderRadius: 14,
    overflow: 'hidden',
    paddingVertical: 15,
    paddingHorizontal: 12,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: '#e7cd86',
    minHeight: 54,
  },
  text: {
    color: '#1a1206',
    fontFamily: FONTS.title,
    fontSize: 15,
    letterSpacing: 0.5,
  },
});
