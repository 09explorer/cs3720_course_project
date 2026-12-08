import { Stack } from 'expo-router';
import { StyleSheet, View } from 'react-native';
import StatusMessage from '../components/StatusMessage';
import { colors, spacing } from '../constants/theme';
import usePendingMessage from '../hooks/usePendingMessage';
import { AuthProvider, useAuth } from '../services/AuthContext';

function RootNavigator() {
  const { user, isLoading, restoreError, restoreSession } = useAuth();
  const pending = usePendingMessage(isLoading, 'Checking your session…');

  if (pending || restoreError) {
    return (
      <View style={styles.session}>
        {pending ? (
          <StatusMessage type="loading" message={pending} />
        ) : (
          <StatusMessage type="error" message={restoreError} actionLabel="Try again" onAction={restoreSession} />
        )}
      </View>
    );
  }

  return (
    <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.bg } }}>
      <Stack.Protected guard={!!user}>
        <Stack.Screen name="index" />
        <Stack.Screen name="planner" options={{ gestureEnabled: false }} />
        <Stack.Screen name="import" />
        <Stack.Screen name="settings" />
      </Stack.Protected>
      <Stack.Protected guard={!user}>
        <Stack.Screen name="login" />
        <Stack.Screen name="register" />
      </Stack.Protected>
    </Stack>
  );
}

export default function RootLayout() {
  return <AuthProvider><RootNavigator /></AuthProvider>;
}

const styles = StyleSheet.create({
  session: { flex: 1, justifyContent: 'center', padding: spacing.xl, backgroundColor: colors.bg },
});
