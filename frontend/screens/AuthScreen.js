import { useRef, useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useRouter } from 'expo-router';
import AppButton from '../components/AppButton';
import FieldBackdrop from '../components/FieldBackdrop';
import ScreenContainer from '../components/ScreenContainer';
import { colors, fontSize, radius, spacing } from '../constants/theme';
import usePendingMessage from '../hooks/usePendingMessage';
import { useAuth } from '../services/AuthContext';

export default function AuthScreen({ creating = false }) {
  const router = useRouter();
  const { login, register } = useAuth();
  const [name, setName] = useState('');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const submitting = useRef(false);
  const pending = usePendingMessage(busy, 'Contacting the server…');

  const submit = async () => {
    if (submitting.current) return;
    const userName = username.trim();
    const displayName = name.trim();
    if (!userName || !password) return setError('Enter your username and password.');
    if (creating) {
      if (!displayName || [...displayName].length > 64) return setError('Name must be 1–64 characters.');
      if (!/^[a-zA-Z0-9_]{3,32}$/.test(userName)) {
        return setError('Username must be 3–32 characters using letters, numbers, or underscores.');
      }
      if ([...password].length < 8 || [...password].length > 128) {
        return setError('Password must be 8–128 characters.');
      }
      if (password !== confirm) return setError('Passwords must match.');
    }

    submitting.current = true;
    setBusy(true);
    setError(null);
    try {
      if (creating) await register(displayName, userName, password);
      else await login(userName, password);
    } catch (err) {
      setError(err.status === 409 ? 'That username is taken.' : err.message);
    } finally {
      submitting.current = false;
      setBusy(false);
    }
  };

  const field = (label, value, onChangeText, props = {}) => (
    <View style={styles.field}>
      <Text style={styles.label}>{label}</Text>
      <TextInput accessibilityLabel={label} value={value} onChangeText={onChangeText}
        editable={!busy} style={styles.input} {...props} />
    </View>
  );

  return (
    <ScreenContainer>
      <FieldBackdrop />
      <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
          <View style={styles.card}>
            <Text style={styles.title}>{creating ? 'Create an account' : 'Log in'}</Text>
            {creating && field('Name', name, setName, { autoComplete: 'name' })}
            {field('Username', username, setUsername, {
              autoComplete: 'username', autoCapitalize: 'none', autoCorrect: false,
            })}
            {field('Password', password, setPassword, {
              secureTextEntry: true, autoComplete: creating ? 'new-password' : 'current-password',
            })}
            {creating && field('Confirm password', confirm, setConfirm, {
              secureTextEntry: true, autoComplete: 'new-password',
            })}
            {error && <Text style={styles.error} accessibilityLiveRegion="polite">{error}</Text>}
            {pending && <Text style={styles.label} accessibilityLiveRegion="polite">{pending}</Text>}
            <AppButton title={creating ? 'Create account' : 'Log in'} onPress={submit} loading={busy} />
            <AppButton title={creating ? 'Back to login' : 'Create an account'} variant="ghost" disabled={busy}
              onPress={() => router.replace(creating ? '/login' : '/register')} />
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  content: { flexGrow: 1, justifyContent: 'center', padding: spacing.xl },
  card: {
    alignSelf: 'center', width: '100%', maxWidth: 480, gap: spacing.md,
    padding: spacing.xl, borderWidth: 1, borderColor: colors.border,
    borderRadius: radius.lg, backgroundColor: colors.surface,
  },
  title: { color: colors.text, fontSize: fontSize.h1, fontWeight: '800' },
  field: { gap: spacing.xs },
  label: { color: colors.textMuted, fontSize: fontSize.small, fontWeight: '700' },
  input: {
    color: colors.text, backgroundColor: colors.surfaceAlt, borderColor: colors.border,
    borderWidth: 1, borderRadius: radius.sm, fontSize: fontSize.body, padding: spacing.md,
  },
  error: { color: colors.error, fontSize: fontSize.small },
});
