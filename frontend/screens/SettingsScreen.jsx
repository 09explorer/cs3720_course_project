import { useState } from 'react';
import AppButton from '../components/AppButton';
import StatusMessage from '../components/StatusMessage';
import { useAuth } from '../services/AuthContext';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import ScreenContainer from '../components/ScreenContainer';
import TopNavBar from '../components/TopNavBar';
import { colors, fontSize, radius, spacing } from '../constants/theme';

export default function SettingsScreen() {
  const { user, logout } = useAuth();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);

  const handleLogout = async () => {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      await logout();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <ScreenContainer>
      <ScrollView contentContainerStyle={styles.content}>
        <TopNavBar />
        <Text style={styles.title}>Settings</Text>
        <View style={styles.card}>
          <Text style={styles.value}>{user.name}</Text>
          <Text style={styles.label}>@{user.username}</Text>
        </View>
        {error && <StatusMessage type="error" message={error} />}
        <AppButton title="Log out" variant="ghost" loading={busy} onPress={handleLogout} />
      </ScrollView>
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  content: { padding: spacing.lg, gap: spacing.lg },
  title: { color: colors.text, fontSize: fontSize.h1, fontWeight: '800' },
  card: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    padding: spacing.lg,
    gap: spacing.xs,
  },
  label: { color: colors.textMuted, fontSize: fontSize.small, marginTop: spacing.sm },
  value: { color: colors.text, fontSize: fontSize.body, fontWeight: '600' },
});