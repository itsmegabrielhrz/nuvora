import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  FlatList,
  Modal,
  Pressable,
  RefreshControl,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { Plus, Users, X } from 'lucide-react-native';
import { apiRequest } from '@/api/client';
import { SwipeTabView } from '@/components/SwipeTabView';
import { useAppStore } from '@/store/useAppStore';
import { Radius, useNuvoraTheme } from '@/theme/tokens';
import { CommunityItem } from '@/types/models';

export default function CommunitiesScreen() {
  const { theme } = useAppStore();
  const palette = useNuvoraTheme(theme);

  const [items, setItems] = useState<CommunityItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [name, setName] = useState('');
  const [desc, setDesc] = useState('');
  const [category, setCategory] = useState('Technology');

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiRequest<{ communities: CommunityItem[] }>('/communities');
      setItems(res.communities || []);
    } catch (err: any) {
      Alert.alert('Error', err?.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const toggleJoin = async (id: string) => {
    try {
      await apiRequest(`/communities/${id}/join`, { method: 'POST' });
      load();
    } catch (err: any) {
      Alert.alert('Error', err?.message);
    }
  };

  const createCommunity = async () => {
    if (name.trim().length < 3) return;
    try {
      await apiRequest('/communities', {
        method: 'POST',
        body: { name: name.trim(), description: desc.trim(), category: category.trim() || 'General', privacy: 'public' },
      });
      setName('');
      setDesc('');
      setModalOpen(false);
      load();
    } catch (err: any) {
      Alert.alert('Error', err?.message);
    }
  };

  return (
    <SwipeTabView currentIndex={2}>
    <View style={{ flex: 1, backgroundColor: palette.bg }}>
      <FlatList
        data={items}
        keyExtractor={(c) => c.id}
        contentContainerStyle={{ padding: 14, paddingBottom: 90 }}
        refreshControl={<RefreshControl refreshing={loading} onRefresh={load} tintColor={palette.violet} />}
        ListEmptyComponent={
          loading ? (
            <ActivityIndicator color={palette.violet} style={{ marginTop: 32 }} />
          ) : (
            <Text style={{ color: palette.muted, textAlign: 'center', marginTop: 32 }}>
              No groups yet. Create the first NUVORA group!
            </Text>
          )
        }
        renderItem={({ item }) => (
          <View style={[styles.card, { backgroundColor: palette.surface, borderColor: palette.border }]}>
            <View style={styles.row}>
              <Text style={[styles.title, { color: palette.text }]}>{item.name}</Text>
              <View style={[styles.badge, { backgroundColor: palette.mintSoft }]}>
                <Text style={{ color: palette.mint, fontSize: 11, fontWeight: '700' }}>{item.privacy.toUpperCase()}</Text>
              </View>
            </View>
            <Text style={{ color: palette.muted, marginVertical: 8 }}>{item.description || 'NUVORA Group'}</Text>
            <View style={styles.row}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
                <Users size={14} color={palette.muted} />
                <Text style={{ color: palette.muted, fontSize: 12 }}>
                  {item.members_count} members · {item.category}
                </Text>
              </View>
              {item.my_role !== 'owner' && (
                <Pressable
                  onPress={() => toggleJoin(item.id)}
                  style={[styles.btn, { backgroundColor: item.my_status === 'active' ? palette.elevated : palette.violet }]}
                >
                  <Text style={{ color: item.my_status === 'active' ? palette.text : '#FFF', fontWeight: '700', fontSize: 12 }}>
                    {item.my_status === 'active' ? 'Joined' : item.my_status === 'pending' ? 'Pending' : 'Join'}
                  </Text>
                </Pressable>
              )}
            </View>
          </View>
        )}
      />

      <Pressable onPress={() => setModalOpen(true)} style={[styles.fab, { backgroundColor: palette.violet }]}>
        <Plus size={24} color="#FFF" />
      </Pressable>

      <Modal visible={modalOpen} animationType="slide" transparent>
        <View style={styles.backdrop}>
          <View style={[styles.sheet, { backgroundColor: palette.surface }]}>
            <View style={styles.row}>
              <Text style={[styles.title, { color: palette.text }]}>Create Group</Text>
              <Pressable onPress={() => setModalOpen(false)}>
                <X size={22} color={palette.muted} />
              </Pressable>
            </View>
            <TextInput
              value={name}
              onChangeText={setName}
              placeholder="Group Name"
              placeholderTextColor={palette.muted}
              style={[styles.input, { backgroundColor: palette.elevated, color: palette.text, marginTop: 14 }]}
            />
            <TextInput
              value={category}
              onChangeText={setCategory}
              placeholder="Category (e.g. Design, Gaming)"
              placeholderTextColor={palette.muted}
              style={[styles.input, { backgroundColor: palette.elevated, color: palette.text, marginTop: 10 }]}
            />
            <TextInput
              value={desc}
              onChangeText={setDesc}
              multiline
              placeholder="Description"
              placeholderTextColor={palette.muted}
              style={[styles.input, { backgroundColor: palette.elevated, color: palette.text, marginTop: 10, minHeight: 80 }]}
            />
            <Pressable onPress={createCommunity} style={[styles.submitBtn, { backgroundColor: palette.violet }]}>
              <Text style={{ color: '#FFF', fontWeight: '700' }}>Create</Text>
            </Pressable>
          </View>
        </View>
      </Modal>
    </View>
    </SwipeTabView>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: Radius.lg, borderWidth: 1, padding: 15, marginBottom: 12 },
  row: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  title: { fontSize: 16, fontWeight: '700' },
  badge: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: Radius.pill },
  btn: { paddingHorizontal: 14, paddingVertical: 7, borderRadius: Radius.pill },
  fab: { position: 'absolute', right: 20, bottom: 20, width: 54, height: 54, borderRadius: 27, alignItems: 'center', justifyContent: 'center' },
  backdrop: { flex: 1, backgroundColor: 'rgba(10,12,20,0.75)', justifyContent: 'flex-end' },
  sheet: { borderTopLeftRadius: 24, borderTopRightRadius: 24, padding: 20 },
  input: { borderRadius: Radius.md, padding: 12, fontSize: 15 },
  submitBtn: { marginTop: 16, borderRadius: Radius.pill, paddingVertical: 13, alignItems: 'center' },
});
