import { useCallback, useRef, useState } from "react";
import {
  FlatList,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useFocusEffect, useRouter } from "expo-router";
import RouteCard from "../components/RouteCard";
import ScreenContainer from "../components/ScreenContainer";
import StatusMessage from "../components/StatusMessage";
import TopNavBar from "../components/TopNavBar";
import { colors, fontSize, radius, spacing } from "../constants/theme";
import { useAuth } from "../services/AuthContext";
import usePendingMessage from "../hooks/usePendingMessage";

const DANGER = colors.danger ?? "#E5484D";

export default function ImportScreen() {
  const router = useRouter();
  const [routes, setRoutes] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [search, setSearch] = useState("");
  const [deleting, setDeleting] = useState(false);
  const deleteInFlight = useRef(false);
  const { paths } = useAuth();
  const pending = usePendingMessage(loading || deleting, deleting ? "Deleting route…" : "Loading routes…");

  const loadRoutes = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      setRoutes(await paths.listPaths());
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, [paths]);

  useFocusEffect(useCallback(() => {
    loadRoutes();
  }, [loadRoutes]));

  // Filter by route name or team number.
  const query = search.trim().toLowerCase();
  const visible = routes.filter(
    (r) =>
      r.name.toLowerCase().includes(query) ||
      String(r.team).toLowerCase().includes(query),
  );

  const openRoute = (route) =>
    router.push({
      pathname: "/planner",
      params: { routeId: String(route.id) },
    });

  const handleDelete = async (route) => {
    if (deleteInFlight.current) return;
    deleteInFlight.current = true;
    setDeleting(true);
    try {
      await paths.deletePath(route.id);
      setRoutes((prev) => prev.filter((r) => r.id !== route.id));
    } catch (err) {
      setError(err.message);
    } finally {
      deleteInFlight.current = false;
      setDeleting(false);
    }
  };

  return (
    <ScreenContainer>
      <View style={styles.header}>
        <TopNavBar />
        <Text style={styles.title}>Import a route</Text>
        <TextInput
          accessibilityLabel="Search routes"
          value={search}
          onChangeText={setSearch}
          placeholder="Search by name or team"
          placeholderTextColor={colors.textMuted}
          autoCapitalize="none"
          autoCorrect={false}
          style={styles.search}
        />
      </View>

      {pending ? (
        <View style={styles.padded}>
          <StatusMessage type="loading" message={pending} />
        </View>
      ) : error ? (
        <View style={styles.padded}>
          <StatusMessage
            type="error"
            message={error}
            actionLabel="Try again"
            onAction={loadRoutes}
          />
        </View>
      ) : (
        <FlatList
          data={visible}
          keyExtractor={(item) => String(item.id)}
          renderItem={({ item }) => (
            <View style={styles.row}>
              <View style={styles.cardWrap}>
                <RouteCard route={item} onPress={openRoute} />
              </View>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`Delete route ${item.name}`}
                onPress={() => handleDelete(item)}
                style={({ pressed }) => [
                  styles.deleteButton,
                  pressed && styles.deletePressed,
                ]}
              >
                <Ionicons name="trash-outline" size={24} color={DANGER} />
              </Pressable>
            </View>
          )}
          contentContainerStyle={styles.list}
          keyboardShouldPersistTaps="handled"
          ListEmptyComponent={
            <StatusMessage type="empty" message="No routes found." />
          }
        />
      )}
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  header: { padding: spacing.lg, gap: spacing.md },
  title: { color: colors.text, fontSize: fontSize.h1, fontWeight: "800" },
  search: {
    backgroundColor: colors.surfaceAlt,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    color: colors.text,
    fontSize: fontSize.body,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.md,
  },
  list: {
    paddingHorizontal: spacing.lg,
    paddingBottom: spacing.xl,
    gap: spacing.md,
  },
  padded: { paddingHorizontal: spacing.lg },
  row: { flexDirection: "row", alignItems: "stretch", gap: spacing.sm },
  cardWrap: { flex: 1 },
  deleteButton: {
    paddingHorizontal: spacing.md,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: DANGER,
    borderRadius: radius.md,
  },
  deletePressed: { opacity: 0.6 },
});
