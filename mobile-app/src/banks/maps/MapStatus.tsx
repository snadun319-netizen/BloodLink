import React from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';

export default function MapStatus({ loading = false, message, onRetry }: { loading?: boolean; message: string; onRetry?: () => void }) {
  return <View style={styles.status} accessibilityLiveRegion="polite">
    {loading && <ActivityIndicator color="#D7193F" />}
    <Text style={styles.message}>{message}</Text>
    {onRetry && <Pressable accessibilityRole="button" onPress={onRetry} style={styles.retry}><Text style={styles.retryText}>Retry map</Text></Pressable>}
  </View>;
}
const styles = StyleSheet.create({
  status: { position: 'absolute', top: 0, bottom: 0, left: 0, right: 0, backgroundColor: '#F3F5F9', alignItems: 'center', justifyContent: 'center', padding: 24, gap: 12 },
  message: { color: '#475569', fontSize: 14, textAlign: 'center', lineHeight: 21 },
  retry: { minHeight: 44, paddingHorizontal: 20, justifyContent: 'center', borderRadius: 10, backgroundColor: '#D7193F' },
  retryText: { color: '#FFFFFF', fontWeight: '700' },
});
