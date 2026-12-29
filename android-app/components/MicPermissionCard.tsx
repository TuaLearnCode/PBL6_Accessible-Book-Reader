import { StyleSheet, Text, View } from 'react-native';
import { MSG } from '../lib/voice/messages';
import AudioButton from './AudioButton';

type Props = { micNeeded: 'ask' | 'blocked'; onRequest: () => void; onDismiss: () => void };

export default function MicPermissionCard({ micNeeded, onRequest, onDismiss }: Props) {
  const blocked = micNeeded === 'blocked';
  return (
    <View style={styles.card}>
      <Text style={styles.text}>{blocked ? MSG.micBlocked : MSG.micDenied}</Text>
      <AudioButton primary label={blocked ? 'Mở cài đặt' : 'Cấp quyền micro'} onPress={onRequest} />
      <AudioButton label="Bỏ qua, dùng nút bấm" onPress={onDismiss} />
    </View>
  );
}

const styles = StyleSheet.create({
  card: { backgroundColor: '#fff', borderColor: '#d5dee8', borderWidth: 1, borderRadius: 10, padding: 14, gap: 8 },
  text: { color: '#17232e', fontSize: 17, lineHeight: 24 },
});
