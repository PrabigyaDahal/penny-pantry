import { View, Text, StyleSheet } from 'react-native';
import { colorForId } from '../theme';

export default function Avatar({ userId, label, size = 32, overlap = false }) {
  const initial = (label || '?').trim().charAt(0).toUpperCase();
  return (
    <View
      style={[
        styles.circle,
        {
          width: size,
          height: size,
          borderRadius: size / 2,
          backgroundColor: colorForId(userId),
          marginLeft: overlap ? -10 : 0,
        },
      ]}
    >
      <Text style={[styles.text, { fontSize: size * 0.4 }]}>{initial}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  circle: {
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: '#fff',
  },
  text: { color: '#fff', fontWeight: '700' },
});