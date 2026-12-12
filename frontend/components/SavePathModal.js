import { useRef, useState } from 'react';
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { colors, fontSize, radius, spacing } from '../constants/theme';
import StatusMessage from './StatusMessage';
import usePendingMessage from '../hooks/usePendingMessage';
import { useAuth } from '../services/AuthContext';

const DANGER = colors.danger ?? '#E5484D';

export default function SavePathModal({ points, savedPath, onSaved, onClose }) {
  const { paths } = useAuth();
  const [name, setName] = useState(savedPath?.name ?? '');
  const [team, setTeam] = useState(savedPath?.team ?? '');
  const [overwrite, setOverwrite] = useState(null);
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  const submitting = useRef(false);
  const pending = usePendingMessage(busy, 'Saving path…');

  const handleSave = async () => {
    if (submitting.current) return;
    const trimmedName = name.trim();
    const trimmedTeam = team.trim();
    if (!trimmedName || [...trimmedName].length > 100) {
      setError('Path name must be 1–100 characters.');
      return;
    }
    if ([...trimmedTeam].length > 100 || points.length > 200) {
      setError('Use a team number of at most 100 characters and no more than 200 points.');
      return;
    }

    submitting.current = true;
    setError(null);
    setBusy(true);
    try {
      if (!overwrite && trimmedName !== savedPath?.name) {
        const existing = (await paths.listPaths()).find((path) =>
          path.name === trimmedName && path.id !== savedPath?.id);
        if (existing) {
          setOverwrite(existing);
          return;
        }
      }
      const body = { name: trimmedName, team: trimmedTeam, points };
      const id = overwrite?.id ?? savedPath?.id;
      const saved = id ? await paths.updatePath(id, body) : await paths.createPath(body);
      onSaved(saved);
      onClose();
    } catch (err) {
      setError(err.message);
      setOverwrite(null);
    } finally {
      submitting.current = false;
      setBusy(false);
    }
  };

  return (
    <Modal transparent animationType="fade" visible onRequestClose={() => { if (!busy) onClose(); }}>
      <KeyboardAvoidingView
        style={styles.backdrop}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <View style={styles.card}>
          {!overwrite ? (
            <>
              <Text style={styles.title}>Save path</Text>

              <Text style={styles.label}>Path name</Text>
              <TextInput
                accessibilityLabel="Path name"
                value={name}
                onChangeText={(t) => {
                  setName(t);
                  if (error) setError(null);
                }}
                placeholder="e.g. Auto left side"
                placeholderTextColor={colors.textMuted}
                editable={!busy}
                autoFocus
                style={[styles.input, error && styles.inputError]}
              />
              {error && <Text style={styles.errorText}>{error}</Text>}

              <Text style={styles.label}>Team number (optional)</Text>
              <TextInput
                accessibilityLabel="Team number"
                value={team}
                onChangeText={setTeam}
                editable={!busy}
                placeholder="e.g. 12345"
                placeholderTextColor={colors.textMuted}
                style={styles.input}
              />

              <View style={styles.buttons}>
                <Pressable
                  accessibilityRole="button"
                  onPress={onClose}
                  disabled={busy}
                  style={[styles.button, styles.cancelButton]}
                >
                  <Text style={styles.cancelText}>Cancel</Text>
                </Pressable>
                <Pressable
                  accessibilityRole="button"
                  onPress={handleSave}
                  disabled={busy}
                  style={[styles.button, styles.saveButton, busy && styles.disabled]}
                >
                  <Text style={styles.saveText}>Save</Text>
                </Pressable>
              </View>
            </>
          ) : (
            <>
              <Text style={styles.title}>Overwrite path?</Text>
              <Text style={styles.message}>
                A path named "{name.trim()}" already exists. Do you want to overwrite it?
              </Text>
              <View style={styles.buttons}>
                <Pressable
                  accessibilityRole="button"
                  onPress={() => setOverwrite(null)}
                  disabled={busy}
                  style={[styles.button, styles.cancelButton]}
                >
                  <Text style={styles.cancelText}>No</Text>
                </Pressable>
                <Pressable
                  accessibilityRole="button"
                  onPress={handleSave}
                  disabled={busy}
                  style={[styles.button, styles.saveButton, busy && styles.disabled]}
                >
                  <Text style={styles.saveText}>Yes, overwrite</Text>
                </Pressable>
              </View>
            </>
          )}
          {pending && <StatusMessage type="loading" message={pending} />}
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.6)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: spacing.lg,
  },
  card: {
    width: '100%',
    maxWidth: 420,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    padding: spacing.lg,
    gap: spacing.sm,
  },
  title: { color: colors.text, fontSize: fontSize.h2, fontWeight: '700' },
  message: { color: colors.text, fontSize: fontSize.body },
  label: { color: colors.textMuted, fontSize: fontSize.small, fontWeight: '700' },
  input: {
    backgroundColor: colors.surfaceAlt,
    borderRadius: radius.sm,
    borderWidth: 1,
    borderColor: colors.border,
    color: colors.text,
    fontSize: fontSize.body,
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.md,
  },
  inputError: { borderColor: DANGER },
  errorText: { color: DANGER, fontSize: fontSize.small },
  buttons: { flexDirection: 'row', gap: spacing.md, marginTop: spacing.sm },
  button: {
    flex: 1,
    paddingVertical: spacing.sm,
    borderRadius: radius.sm,
    alignItems: 'center',
  },
  cancelButton: { borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surfaceAlt },
  cancelText: { color: colors.text, fontSize: fontSize.body, fontWeight: '700' },
  saveButton: { backgroundColor: colors.primary },
  saveText: { color: colors.text, fontSize: fontSize.body, fontWeight: '700' },
  disabled: { opacity: 0.6 },
});
