import { Pressable, StyleSheet, Text } from 'react-native';

type Props = { label: string; hint?: string; onPress: () => void; primary?: boolean; disabled?: boolean };

/** Nút to, tương phản cao dùng ở các màn Audio. */
export default function AudioButton({ label, hint, onPress, primary, disabled }: Props) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityHint={hint}
      accessibilityState={{ disabled: Boolean(disabled) }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [styles.button, primary && styles.primary, pressed && styles.pressed, disabled && styles.disabled]}
    >
      <Text style={[styles.text, primary && styles.textPrimary]}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: { alignItems: 'center', backgroundColor: '#fff', borderColor: '#175ba6', borderWidth: 2, borderRadius: 8, justifyContent: 'center', minHeight: 52, paddingHorizontal: 12 },
  primary: { backgroundColor: '#175ba6' },
  pressed: { opacity: 0.8 },
  disabled: { opacity: 0.4 },
  text: { color: '#175ba6', fontSize: 18, fontWeight: '700', textAlign: 'center' },
  textPrimary: { color: '#fff' },
});
