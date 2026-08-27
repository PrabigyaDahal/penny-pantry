import { useState, useEffect } from 'react';
import { View, Text, TextInput, FlatList, TouchableOpacity, StyleSheet } from 'react-native';
import { supabase } from '../supabaseClient';
import Button from '../components/Button';
import Avatar from '../components/Avatar';
import { colors, radius, spacing } from '../theme';

export default function ListsScreen({ session, onSelectList }) {
  const [lists, setLists] = useState([]);
  const [newListName, setNewListName] = useState('');
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState('owned'); // 'owned' | 'shared'

  useEffect(() => { 
    fetchLists(); 
    const channel = supabase
    .channel(`my-lists-${session.user.id}`)
    .on(
      'postgres_changes',
      { event: '*', schema: 'public', table: 'list_members', filter: `user_id=eq.${session.user.id}` },
      () => fetchLists()
    )
    .subscribe();

  return () => supabase.removeChannel(channel);
}, []);

  async function fetchLists() {
    setLoading(true);
    const { data, error } = await supabase
      .from('list_members')
      .select('role, lists (id, name, type, owner_id, list_members (user_id, profiles (email)))')
      .eq('user_id', session.user.id);

    if (error) console.log('Error fetching lists:', error.message);
    else setLists(data.map((row) => ({ ...row.lists, role: row.role })));
    setLoading(false);
  }

  async function createList() {
    if (!newListName.trim()) return;
    const { error } = await supabase
      .from('lists')
      .insert({ name: newListName.trim(), owner_id: session.user.id });
    if (error) console.log('Error creating list:', error.message);
    setNewListName('');
    fetchLists();
  }

  const visibleLists = lists.filter((l) => (tab === 'owned' ? l.role === 'owner' : l.role !== 'owner'));

  return (
    <View style={styles.container}>
      <Text style={styles.title}>Your Lists</Text>

      <View style={styles.tabs}>
        {['owned', 'shared'].map((t) => (
          <TouchableOpacity
            key={t}
            style={[styles.tab, tab === t && styles.tabActive]}
            onPress={() => setTab(t)}
          >
            <Text style={[styles.tabText, tab === t && styles.tabTextActive]}>
              {t === 'owned' ? 'Owned' : 'Shared'}
            </Text>
          </TouchableOpacity>
        ))}
      </View>

      <View style={styles.row}>
        <TextInput
          style={styles.input}
          placeholder="New list name"
          placeholderTextColor={colors.textMuted}
          value={newListName}
          onChangeText={setNewListName}
        />
        <Button title="Add" onPress={createList} />
      </View>

      {loading ? (
        <Text style={styles.muted}>Loading...</Text>
      ) : (
        <FlatList
          data={visibleLists}
          keyExtractor={(item) => item.id}
          ListEmptyComponent={<Text style={styles.muted}>No lists here yet.</Text>}
          renderItem={({ item }) => {
            const members = item.list_members || [];
            return (
              <TouchableOpacity style={styles.card} onPress={() => onSelectList(item)}>
                <View style={styles.cardTop}>
                  <Text style={styles.listName}>{item.name}</Text>
                  {item.type === 'shared' && <Text style={styles.badge}>Shared</Text>}
                </View>
                <View style={styles.avatarStack}>
                  {members.slice(0, 4).map((m, i) => (
                    <Avatar
                      key={m.user_id}
                      userId={m.user_id}
                      label={m.profiles?.email}
                      size={28}
                      overlap={i > 0}
                    />
                  ))}
                </View>
              </TouchableOpacity>
            );
          }}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, paddingTop: 60, paddingHorizontal: spacing.lg, backgroundColor: colors.background },
  title: { fontSize: 26, fontWeight: '800', color: colors.text, marginBottom: spacing.md },
  tabs: { flexDirection: 'row', backgroundColor: colors.surface, borderRadius: radius.pill, padding: 4, marginBottom: spacing.md },
  tab: { flex: 1, paddingVertical: 8, borderRadius: radius.pill, alignItems: 'center' },
  tabActive: { backgroundColor: colors.primary },
  tabText: { color: colors.textMuted, fontWeight: '600', fontSize: 13 },
  tabTextActive: { color: colors.primaryText },
  row: { flexDirection: 'row', gap: spacing.sm, marginBottom: spacing.md, alignItems: 'center' },
  input: {
    flex: 1, borderWidth: 1, borderColor: colors.border, borderRadius: radius.pill,
    paddingVertical: 12, paddingHorizontal: spacing.md, fontSize: 14,
  },
  muted: { color: colors.textMuted, textAlign: 'center', marginTop: spacing.lg },
  card: {
    backgroundColor: colors.surface, borderRadius: radius.md, padding: spacing.md,
    marginBottom: spacing.sm,
  },
  cardTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: spacing.sm },
  listName: { fontSize: 17, fontWeight: '700', color: colors.text },
  badge: {
    fontSize: 11, color: colors.textMuted, backgroundColor: colors.background,
    paddingHorizontal: 8, paddingVertical: 3, borderRadius: radius.pill, borderWidth: 1, borderColor: colors.border,
  },
  avatarStack: { flexDirection: 'row' },
});