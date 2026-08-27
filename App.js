import { useState, useEffect } from "react";
import { View, Text, TextInput, StyleSheet } from "react-native";
import { supabase } from "./supabaseClient";
import ListDetailScreen from "./screens/ListDetailScreen";
import ListsScreen from "./screens/ListsScreen";
import Button from "./components/Button";
import { colors, radius, spacing } from "./theme";
export default function App() {
  // Form input state
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");

  // Auth state — null means "not logged in"
  const [session, setSession] = useState(null);
  const [profile, setProfile] = useState(null);
  const [message, setMessage] = useState("");

  const [selectedList, setSelectedList] = useState(null);

  // Runs once when the app starts: check if we're already logged in,
  // and keep listening for login/logout events after that.
  useEffect(() => {
    supabase.auth.getSession().then(({ data: { session } }) => {
      setSession(session);
    });

    const { data: listener } = supabase.auth.onAuthStateChange(
      (_event, session) => {
        setSession(session);
      },
    );

    return () => listener.subscription.unsubscribe();
  }, []);

  // Whenever we become logged in, fetch that user's row from `profiles`
  // — this is the proof that our database trigger actually worked.
  useEffect(() => {
    if (!session) {
      setProfile(null);
      return;
    }
    supabase
      .from("profiles")
      .select("*")
      .eq("id", session.user.id)
      .single()
      .then(({ data, error }) => {
        if (error) setMessage("Could not load profile: " + error.message);
        else setProfile(data);
      });
  }, [session]);

  async function handleSignUp() {
    setMessage("");
    const { error } = await supabase.auth.signUp({ email, password });
    if (error) setMessage(error.message);
    else
      setMessage(
        "Account created! Check your email if confirmation is required.",
      );
  }

  async function handleSignIn() {
    setMessage("");
    const { error } = await supabase.auth.signInWithPassword({
      email,
      password,
    });
    if (error) setMessage(error.message);
  }

  async function handleSignOut() {
    await supabase.auth.signOut();
  }

  // Logged-in view
  if (session) {
    if (selectedList) {
      return (
        <ListDetailScreen
          list={selectedList}
          session={session}
          onBack={() => setSelectedList(null)}
        />
      );
    }
    return (
      <View style={{ flex: 1 }}>
        <ListsScreen session={session} onSelectList={setSelectedList} />
        <View style={{ padding: 20 }}>
          <Button
            title="Sign Out"
            onPress={handleSignOut}
            variant="secondary"
          />
        </View>
      </View>
    );
  }

  // Logged-out view
  return (
    <View style={styles.container}>
      <View style={styles.hero}>
        <Text style={styles.title}>Penny Pantry</Text>
        <Text style={styles.subtitle}>
          Create lists, share with your household, and compare prices across
          stores.
        </Text>
      </View>

      <View style={styles.card}>
        <TextInput
          style={styles.input}
          placeholder="Email address"
          placeholderTextColor={colors.textMuted}
          autoCapitalize="none"
          keyboardType="email-address"
          value={email}
          onChangeText={setEmail}
        />
        <TextInput
          style={styles.input}
          placeholder="Password"
          placeholderTextColor={colors.textMuted}
          secureTextEntry
          value={password}
          onChangeText={setPassword}
        />

        <Button title="Log In" onPress={handleSignIn} />
        <View style={{ height: 10 }} />
        <Button title="Sign Up" onPress={handleSignUp} variant="secondary" />

        {message ? <Text style={styles.message}>{message}</Text> : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.background,
    justifyContent: "center",
    padding: spacing.lg,
  },
  hero: { marginBottom: spacing.xl, alignItems: "center" },
  title: {
    fontSize: 30,
    fontWeight: "800",
    color: colors.text,
    marginBottom: spacing.sm,
  },
  subtitle: {
    fontSize: 14,
    color: colors.textMuted,
    textAlign: "center",
    paddingHorizontal: spacing.md,
  },
  card: {
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    padding: spacing.lg,
    gap: spacing.sm,
  },
  input: {
    backgroundColor: colors.background,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.pill,
    paddingVertical: 14,
    paddingHorizontal: spacing.md,
    fontSize: 15,
    marginBottom: spacing.sm,
  },
  message: {
    marginTop: spacing.sm,
    textAlign: "center",
    color: colors.textMuted,
    fontSize: 13,
  },
});
