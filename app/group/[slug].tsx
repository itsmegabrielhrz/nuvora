import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Image,
  Modal,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import * as ImagePicker from 'expo-image-picker';
import { Calendar, Image as ImageIcon, Plus, Send, Settings, Shield, Trash2, Users, X } from 'lucide-react-native';
import { apiRequest, resolveMediaUrl, uploadWithProgress } from '@/api/client';
import { Avatar } from '@/components/Avatar';
import { PostCard } from '@/components/PostCard';
import { StyledName } from '@/components/StyledName';
import { useAppStore } from '@/store/useAppStore';
import { Radius, useNuvoraTheme } from '@/theme/tokens';
import { PostItem } from '@/types/models';

export default function GroupDetailScreen() {
  const params = useLocalSearchParams<{ slug?: string | string[]; tab?: string | string[] }>();
  const slug = Array.isArray(params.slug) ? params.slug[0] : params.slug;
  const initTab = Array.isArray(params.tab) ? params.tab[0] : params.tab;
  const { user, theme, setPickerActive } = useAppStore();
  const palette = useNuvoraTheme(theme);
  const router = useRouter();

  const [tab, setTab] = useState<'posts' | 'events' | 'members' | 'manage'>(
    initTab === 'manage' ? 'manage' : 'posts'
  );
  const [loading, setLoading] = useState(true);
  const [comm, setComm] = useState<any>(null);
  const [canView, setCanView] = useState(false);
  const [isStaff, setIsStaff] = useState(false);
  const [staffRole, setStaffRole] = useState<string>('');
  const [posts, setPosts] = useState<PostItem[]>([]);
  const [events, setEvents] = useState<any[]>([]);
  const [members, setMembers] = useState<any[]>([]);
  const [pendingMembers, setPendingMembers] = useState<any[]>([]);
  const [bannedMembers, setBannedMembers] = useState<any[]>([]);

  // Post Composer
  const [postText, setPostText] = useState('');
  const [postMedia, setPostMedia] = useState<{ uri: string; name: string; type: string } | null>(null);
  const [posting, setPosting] = useState(false);

  // Create Event Modal
  const [eventOpen, setEventOpen] = useState(false);
  const [evTitle, setEvTitle] = useState('');
  const [evLoc, setEvLoc] = useState('');
  const [evDesc, setEvDesc] = useState('');

  // Staff Settings Edit State
  const [editName, setEditName] = useState('');
  const [editCat, setEditCat] = useState('');
  const [editDesc, setEditDesc] = useState('');
  const [editPriv, setEditPriv] = useState<'public' | 'private'>('public');
  const [savingSettings, setSavingSettings] = useState(false);

  const load = useCallback(async () => {
    if (!slug) return;
    setLoading(true);
    try {
      const res = await apiRequest<any>(`/communities/${encodeURIComponent(slug)}`);
      setComm(res.community);
      setCanView(Boolean(res.can_view));
      setIsStaff(Boolean(res.is_staff));
      setStaffRole(res.staff_role || '');
      setPosts(res.posts || []);
      setEvents(res.events || []);
      setMembers(res.members || []);
      setPendingMembers(res.pending_members || []);
      setBannedMembers(res.banned_members || []);
      if (res.community) {
        setEditName(res.community.name || '');
        setEditCat(res.community.category || 'Umum');
        setEditDesc(res.community.description || '');
        setEditPriv(res.community.privacy === 'private' ? 'private' : 'public');
      }
    } catch (err: any) {
      Alert.alert('Grup', err?.message || 'Gagal memuat grup.');
    } finally {
      setLoading(false);
    }
  }, [slug]);

  useEffect(() => {
    load();
  }, [load]);

  const toggleJoin = async () => {
    if (!comm) return;
    try {
      await apiRequest(`/communities/${comm.id}/join`, { method: 'POST' });
      load();
    } catch (err: any) {
      Alert.alert('Error', err?.message);
    }
  };

  const pickPostMedia = async () => {
    setPickerActive(true);
    try {
      const res = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images', 'videos'], allowsEditing: false, quality: 0.9 });
      if (!res.canceled && res.assets[0]) {
        const a = res.assets[0];
        const isVid = a.type === 'video';
        setPostMedia({
          uri: a.uri,
          name: a.fileName || (isVid ? 'group.mp4' : 'group.jpg'),
          type: a.mimeType || (isVid ? 'video/mp4' : 'image/jpeg'),
        });
      }
    } finally {
      setTimeout(() => setPickerActive(false), 600);
    }
  };

  const submitGroupPost = async () => {
    if (!comm || (!postText.trim() && !postMedia) || posting) return;
    setPosting(true);
    try {
      if (postMedia) {
        const fd = new FormData();
        fd.append('content', postText.trim());
        fd.append('media', postMedia as any);
        await uploadWithProgress(`/communities/${comm.id}/posts`, fd);
      } else {
        await apiRequest(`/communities/${comm.id}/posts`, {
          method: 'POST',
          body: { content: postText.trim() },
        });
      }
      setPostText('');
      setPostMedia(null);
      load();
    } catch (err: any) {
      Alert.alert('Gagal Posting', err?.message);
    } finally {
      setPosting(false);
    }
  };

  const createEvent = async () => {
    if (!comm || !evTitle.trim()) return;
    try {
      const tomorrow = new Date(Date.now() + 86400000).toISOString().slice(0, 19).replace('T', ' ');
      await apiRequest(`/communities/${comm.id}/events`, {
        method: 'POST',
        body: { title: evTitle.trim(), description: evDesc.trim(), location_text: evLoc.trim() || 'Online', starts_at: tomorrow },
      });
      setEvTitle('');
      setEvLoc('');
      setEvDesc('');
      setEventOpen(false);
      load();
    } catch (err: any) {
      Alert.alert('Error', err?.message);
    }
  };

  const saveGroupSettings = async () => {
    if (!comm || savingSettings) return;
    setSavingSettings(true);
    try {
      await apiRequest(`/communities/${comm.id}/settings`, {
        method: 'POST',
        body: { name: editName.trim(), category: editCat.trim(), description: editDesc.trim(), privacy: editPriv },
      });
      load();
    } catch (err: any) {
      Alert.alert('Gagal', err?.message);
    } finally {
      setSavingSettings(false);
    }
  };

  const uploadGroupPhoto = async (field: 'avatar' | 'cover') => {
    if (!comm) return;
    setPickerActive(true);
    try {
      const res = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], allowsEditing: false, quality: 0.9 });
      if (res.canceled || !res.assets[0]) return;
      const a = res.assets[0];
      const fd = new FormData();
      fd.append('name', editName.trim() || comm.name);
      fd.append(field, {
        uri: a.uri,
        name: a.fileName || `${field}.jpg`,
        type: a.mimeType || 'image/jpeg',
      } as any);
      await apiRequest(`/communities/${comm.id}/settings`, { method: 'POST', body: fd, isMultipart: true });
      load();
    } catch (err: any) {
      Alert.alert('Upload Gagal', err?.message);
    } finally {
      setTimeout(() => setPickerActive(false), 600);
    }
  };

  const approveMember = async (targetId: string, approve: boolean) => {
    if (!comm) return;
    try {
      await apiRequest(`/communities/${comm.id}/members/approve`, { method: 'POST', body: { user_id: targetId, approve: approve ? 1 : 0 } });
      load();
    } catch (err: any) {
      Alert.alert('Error', err?.message);
    }
  };

  const setRole = async (targetId: string, role: 'member' | 'moderator' | 'admin') => {
    if (!comm) return;
    try {
      await apiRequest(`/communities/${comm.id}/members/role`, { method: 'POST', body: { user_id: targetId, role } });
      load();
    } catch (err: any) {
      Alert.alert('Error', err?.message);
    }
  };

  const removeOrBan = (targetId: string, name: string, ban: boolean) => {
    if (!comm) return;
    Alert.alert(ban ? 'Ban Anggota' : 'Keluarkan Anggota', `${ban ? 'Blokir' : 'Keluarkan'} ${name} dari grup?`, [
      { text: 'Batal', style: 'cancel' },
      {
        text: ban ? 'Ban' : 'Keluarkan',
        style: 'destructive',
        onPress: async () => {
          try {
            await apiRequest(`/communities/${comm.id}/members/remove`, { method: 'POST', body: { user_id: targetId, ban: ban ? 1 : 0 } });
            load();
          } catch (err: any) {
            Alert.alert('Error', err?.message);
          }
        },
      },
    ]);
  };

  const unbanMember = async (targetId: string) => {
    if (!comm) return;
    try {
      await apiRequest(`/communities/${comm.id}/members/unban`, { method: 'POST', body: { user_id: targetId } });
      load();
    } catch (err: any) {
      Alert.alert('Error', err?.message);
    }
  };

  const deleteGroup = () => {
    if (!comm) return;
    Alert.alert('Hapus Grup Permanen', `Hapus grup "${comm.name}" secara permanen?`, [
      { text: 'Batal', style: 'cancel' },
      {
        text: 'Hapus Grup',
        style: 'destructive',
        onPress: async () => {
          try {
            await apiRequest(`/communities/${comm.id}/delete`, { method: 'POST' });
            router.replace('/(tabs)/communities');
          } catch (err: any) {
            Alert.alert('Error', err?.message);
          }
        },
      },
    ]);
  };

  if (loading && !comm) {
    return (
      <View style={{ flex: 1, backgroundColor: palette.bg, justifyContent: 'center', alignItems: 'center' }}>
        <ActivityIndicator size="large" color={palette.violet} />
      </View>
    );
  }

  if (!comm) {
    return (
      <View style={{ flex: 1, backgroundColor: palette.bg, justifyContent: 'center', alignItems: 'center', padding: 24 }}>
        <Text style={{ color: palette.text, fontWeight: '700', fontSize: 16 }}>Grup tidak ditemukan.</Text>
      </View>
    );
  }

  const isOwnerOrAdmin = staffRole === 'owner' || staffRole === 'admin';
  const coverUri = resolveMediaUrl(comm.cover_url);
  const avatarUri = resolveMediaUrl(comm.avatar_url);

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: palette.bg }}
      contentContainerStyle={{ paddingBottom: 48 }}
      refreshControl={<RefreshControl refreshing={loading} onRefresh={load} tintColor={palette.violet} />}
    >
      {/* Cover & Group Header */}
      <View style={{ height: 150, backgroundColor: palette.violet, position: 'relative' }}>
        {coverUri ? <Image source={{ uri: coverUri }} style={{ width: '100%', height: '100%' }} resizeMode="cover" /> : null}
      </View>

      <View style={[styles.headerCard, { backgroundColor: palette.surface, borderBottomColor: palette.border }]}>
        <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 12, marginTop: -36 }}>
          <View style={{ borderWidth: 3.5, borderColor: palette.surface, borderRadius: 16, overflow: 'hidden', backgroundColor: palette.surface }}>
            <Avatar uri={avatarUri} name={comm.name} size={66} />
          </View>
          <View style={{ flex: 1, paddingBottom: 4 }}>
            <Text style={{ color: palette.text, fontWeight: '800', fontSize: 19 }}>{comm.name}</Text>
            <Text style={{ color: palette.muted, fontSize: 12 }}>
              {comm.members_count} anggota · {comm.category} · {comm.privacy === 'private' ? 'Privat' : 'Publik'}
            </Text>
          </View>
        </View>

        {comm.description ? <Text style={{ color: palette.text, fontSize: 13, marginTop: 10 }}>{comm.description}</Text> : null}

        <View style={{ flexDirection: 'row', gap: 8, marginTop: 12, flexWrap: 'wrap' }}>
          {comm.my_role !== 'owner' && (
            <Pressable
              onPress={toggleJoin}
              style={[styles.actBtn, { backgroundColor: comm.my_status === 'active' ? palette.elevated : palette.violet }]}
            >
              <Text style={{ color: comm.my_status === 'active' ? palette.text : '#FFF', fontWeight: '700', fontSize: 12 }}>
                {comm.my_status === 'active' ? 'Keluar Grup' : comm.my_status === 'pending' ? 'Menunggu Persetujuan' : 'Gabung Grup'}
              </Text>
            </Pressable>
          )}
          {comm.my_status === 'active' && (
            <Pressable onPress={() => setEventOpen(true)} style={[styles.actBtn, { backgroundColor: palette.elevated, flexDirection: 'row', gap: 5 }]}>
              <Calendar size={14} color={palette.text} />
              <Text style={{ color: palette.text, fontWeight: '700', fontSize: 12 }}>Buat Acara</Text>
            </Pressable>
          )}
          {isStaff && (
            <Pressable
              onPress={() => setTab('manage')}
              style={[styles.actBtn, { backgroundColor: palette.violetSoft, flexDirection: 'row', gap: 5 }]}
            >
              <Shield size={14} color={palette.violet} />
              <Text style={{ color: palette.violet, fontWeight: '800', fontSize: 12 }}>
                Kelola Grup{pendingMembers.length > 0 ? ` (${pendingMembers.length})` : ''}
              </Text>
            </Pressable>
          )}
        </View>

        {/* Tabs */}
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6, marginTop: 14 }}>
          {[
            ['posts', `Diskusi (${posts.length})`],
            ['events', `Acara (${events.length})`],
            ['members', `Anggota (${comm.members_count})`],
            ...(isStaff ? [['manage', `Kelola Staff${pendingMembers.length > 0 ? ` (${pendingMembers.length})` : ''}`]] : []),
          ].map(([k, lbl]) => {
            const active = tab === k;
            return (
              <Pressable
                key={k}
                onPress={() => setTab(k as any)}
                style={[styles.tabPill, { backgroundColor: active ? palette.violet : palette.elevated }]}
              >
                <Text style={{ color: active ? '#FFF' : palette.muted, fontWeight: '700', fontSize: 12 }}>{lbl}</Text>
              </Pressable>
            );
          })}
        </ScrollView>
      </View>

      <View style={{ padding: 14 }}>
        {!canView ? (
          <View style={[styles.card, { backgroundColor: palette.surface, borderColor: palette.border }]}>
            <Text style={{ color: palette.muted, textAlign: 'center' }}>
              Ini adalah grup privat. Gabung dan tunggu persetujuan Staff Grup untuk melihat diskusi.
            </Text>
          </View>
        ) : tab === 'manage' && isStaff ? (
          <>
            {isOwnerOrAdmin && (
              <View style={[styles.card, { backgroundColor: palette.surface, borderColor: palette.border }]}>
                <Text style={{ color: palette.text, fontWeight: '800', fontSize: 15, marginBottom: 10 }}>Pengaturan Profil &amp; Privasi Grup</Text>
                <Text style={{ color: palette.muted, fontSize: 12, marginBottom: 4 }}>Nama Grup</Text>
                <TextInput value={editName} onChangeText={setEditName} style={[styles.input, { backgroundColor: palette.elevated, color: palette.text }]} />
                <Text style={{ color: palette.muted, fontSize: 12, marginTop: 10, marginBottom: 4 }}>Kategori</Text>
                <TextInput value={editCat} onChangeText={setEditCat} style={[styles.input, { backgroundColor: palette.elevated, color: palette.text }]} />
                <Text style={{ color: palette.muted, fontSize: 12, marginTop: 10, marginBottom: 4 }}>Deskripsi &amp; Aturan</Text>
                <TextInput value={editDesc} onChangeText={setEditDesc} multiline blurOnSubmit={false} style={[styles.input, { backgroundColor: palette.elevated, color: palette.text, minHeight: 74, textAlignVertical: 'top' }]} />

                <View style={{ flexDirection: 'row', gap: 8, marginTop: 12 }}>
                  {(['public', 'private'] as const).map((pv) => (
                    <Pressable
                      key={pv}
                      onPress={() => setEditPriv(pv)}
                      style={{
                        flex: 1,
                        paddingVertical: 9,
                        borderRadius: 10,
                        alignItems: 'center',
                        backgroundColor: editPriv === pv ? palette.violetSoft : palette.elevated,
                        borderWidth: 1,
                        borderColor: editPriv === pv ? palette.violet : palette.border,
                      }}
                    >
                      <Text style={{ color: editPriv === pv ? palette.violet : palette.text, fontWeight: '700', fontSize: 12 }}>
                        {pv === 'public' ? 'Publik' : 'Privat'}
                      </Text>
                    </Pressable>
                  ))}
                </View>

                <View style={{ flexDirection: 'row', gap: 8, marginTop: 10 }}>
                  <Pressable onPress={() => uploadGroupPhoto('avatar')} style={[styles.actBtn, { flex: 1, backgroundColor: palette.elevated, alignItems: 'center' }]}>
                    <Text style={{ color: palette.text, fontWeight: '700', fontSize: 12 }}>Ganti Foto Grup</Text>
                  </Pressable>
                  <Pressable onPress={() => uploadGroupPhoto('cover')} style={[styles.actBtn, { flex: 1, backgroundColor: palette.elevated, alignItems: 'center' }]}>
                    <Text style={{ color: palette.text, fontWeight: '700', fontSize: 12 }}>Ganti Sampul</Text>
                  </Pressable>
                </View>

                <Pressable onPress={saveGroupSettings} disabled={savingSettings} style={[styles.saveBtn, { backgroundColor: palette.violet }]}>
                  <Text style={{ color: '#FFF', fontWeight: '800' }}>{savingSettings ? 'Menyimpan...' : 'Simpan Pengaturan Grup'}</Text>
                </Pressable>
              </View>
            )}

            {/* Pending Join Requests */}
            <View style={[styles.card, { backgroundColor: palette.surface, borderColor: palette.border }]}>
              <Text style={{ color: palette.text, fontWeight: '800', fontSize: 15, marginBottom: 8 }}>
                Permintaan Bergabung ({pendingMembers.length})
              </Text>
              {pendingMembers.length === 0 ? (
                <Text style={{ color: palette.muted, fontSize: 13 }}>Tidak ada permintaan menunggu.</Text>
              ) : (
                pendingMembers.map((pm) => (
                  <View key={pm.user_id} style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: 8, borderTopWidth: 1, borderTopColor: palette.border }}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flex: 1 }}>
                      <Avatar uri={pm.avatar_url} name={pm.display_name} size={34} />
                      <Text style={{ color: palette.text, fontWeight: '700' }}>{pm.display_name}</Text>
                    </View>
                    <View style={{ flexDirection: 'row', gap: 6 }}>
                      <Pressable onPress={() => approveMember(pm.user_id, true)} style={[styles.miniBtn, { backgroundColor: palette.violet }]}>
                        <Text style={{ color: '#FFF', fontSize: 11, fontWeight: '700' }}>Setujui</Text>
                      </Pressable>
                      <Pressable onPress={() => approveMember(pm.user_id, false)} style={[styles.miniBtn, { backgroundColor: palette.dangerSoft }]}>
                        <Text style={{ color: palette.danger, fontSize: 11, fontWeight: '700' }}>Tolak</Text>
                      </Pressable>
                    </View>
                  </View>
                ))
              )}
            </View>

            {/* Staff Role & Member Control */}
            <View style={[styles.card, { backgroundColor: palette.surface, borderColor: palette.border }]}>
              <Text style={{ color: palette.text, fontWeight: '800', fontSize: 15, marginBottom: 8 }}>
                Kelola Anggota &amp; Staff ({members.length})
              </Text>
              {members.map((mb) => {
                const canEdit = mb.role !== 'owner' && mb.user_id !== user?.id;
                const rank: Record<string, number> = { member: 1, moderator: 2, admin: 3, owner: 4 };
                const canKick = canEdit && (rank[staffRole] || 0) > (rank[mb.role] || 0);
                return (
                  <View key={mb.user_id} style={{ paddingVertical: 10, borderTopWidth: 1, borderTopColor: palette.border }}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                      <Avatar uri={mb.avatar_url} name={mb.display_name} size={36} />
                      <View style={{ flex: 1 }}>
                        <Text style={{ color: palette.text, fontWeight: '700' }}>{mb.display_name}</Text>
                        <Text style={{ color: palette.muted, fontSize: 12 }}>@{mb.username} · {String(mb.role).toUpperCase()}</Text>
                      </View>
                    </View>
                    {(isOwnerOrAdmin && canEdit) || canKick ? (
                      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 8 }}>
                        {isOwnerOrAdmin && canEdit && (
                          <>
                            {staffRole === 'owner' && mb.role !== 'admin' && (
                              <Pressable onPress={() => setRole(mb.user_id, 'admin')} style={[styles.miniBtn, { backgroundColor: palette.violetSoft }]}>
                                <Text style={{ color: palette.violet, fontSize: 11, fontWeight: '700' }}>Jadikan Admin</Text>
                              </Pressable>
                            )}
                            {mb.role !== 'moderator' && (
                              <Pressable onPress={() => setRole(mb.user_id, 'moderator')} style={[styles.miniBtn, { backgroundColor: palette.mintSoft }]}>
                                <Text style={{ color: palette.mint, fontSize: 11, fontWeight: '700' }}>Jadikan Mod</Text>
                              </Pressable>
                            )}
                            {mb.role !== 'member' && (
                              <Pressable onPress={() => setRole(mb.user_id, 'member')} style={[styles.miniBtn, { backgroundColor: palette.elevated }]}>
                                <Text style={{ color: palette.muted, fontSize: 11, fontWeight: '700' }}>Turunkan Member</Text>
                              </Pressable>
                            )}
                          </>
                        )}
                        {canKick && (
                          <>
                            <Pressable onPress={() => removeOrBan(mb.user_id, mb.display_name, false)} style={[styles.miniBtn, { backgroundColor: palette.elevated }]}>
                              <Text style={{ color: palette.text, fontSize: 11, fontWeight: '700' }}>Keluarkan</Text>
                            </Pressable>
                            <Pressable onPress={() => removeOrBan(mb.user_id, mb.display_name, true)} style={[styles.miniBtn, { backgroundColor: palette.dangerSoft }]}>
                              <Text style={{ color: palette.danger, fontSize: 11, fontWeight: '700' }}>Ban</Text>
                            </Pressable>
                          </>
                        )}
                      </View>
                    ) : null}
                  </View>
                );
              })}
            </View>

            {bannedMembers.length > 0 && isOwnerOrAdmin && (
              <View style={[styles.card, { backgroundColor: palette.surface, borderColor: palette.border }]}>
                <Text style={{ color: palette.text, fontWeight: '800', fontSize: 15, marginBottom: 8 }}>Anggota Diblokir ({bannedMembers.length})</Text>
                {bannedMembers.map((bm) => (
                  <View key={bm.user_id} style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: 8, borderTopWidth: 1, borderTopColor: palette.border }}>
                    <Text style={{ color: palette.text, fontWeight: '700' }}>{bm.display_name} (@{bm.username})</Text>
                    <Pressable onPress={() => unbanMember(bm.user_id)} style={[styles.miniBtn, { backgroundColor: palette.elevated }]}>
                      <Text style={{ color: palette.text, fontSize: 11, fontWeight: '700' }}>Cabut Ban</Text>
                    </Pressable>
                  </View>
                ))}
              </View>
            )}

            {staffRole === 'owner' && (
              <Pressable onPress={deleteGroup} style={[styles.saveBtn, { backgroundColor: palette.dangerSoft, flexDirection: 'row', justifyContent: 'center', gap: 6 }]}>
                <Trash2 size={15} color={palette.danger} />
                <Text style={{ color: palette.danger, fontWeight: '800' }}>Hapus Grup Permanen</Text>
              </Pressable>
            )}
          </>
        ) : tab === 'events' ? (
          events.length === 0 ? (
            <Text style={{ color: palette.muted, textAlign: 'center', marginTop: 24 }}>Belum ada acara grup.</Text>
          ) : (
            events.map((ev) => (
              <View key={ev.id} style={[styles.card, { backgroundColor: palette.surface, borderColor: palette.border }]}>
                <Text style={{ color: palette.text, fontWeight: '800', fontSize: 15 }}>{ev.title}</Text>
                {ev.description ? <Text style={{ color: palette.muted, marginTop: 4 }}>{ev.description}</Text> : null}
                <Text style={{ color: palette.mint, fontSize: 12, fontWeight: '700', marginTop: 6 }}>
                  {ev.location_text || 'Online'} · {String(ev.starts_at).slice(0, 16)}
                </Text>
              </View>
            ))
          )
        ) : tab === 'members' ? (
          members.map((mb) => (
            <Pressable
              key={mb.user_id}
              onPress={() => router.push(`/user/${mb.username}`)}
              style={[styles.card, { backgroundColor: palette.surface, borderColor: palette.border, flexDirection: 'row', alignItems: 'center', gap: 10 }]}
            >
              <Avatar uri={mb.avatar_url} name={mb.display_name} size={42} />
              <View style={{ flex: 1 }}>
                <StyledName
                  name={mb.display_name}
                  nameColor={mb.name_color}
                  nameGradient={mb.name_gradient}
                  nameFont={mb.name_font}
                  nameEffect={mb.name_effect}
                  fallbackColor={palette.text}
                  fontSize={15}
                  fontWeight="700"
                />
                <Text style={{ color: palette.muted, fontSize: 12 }}>@{mb.username} · {String(mb.role).toUpperCase()}</Text>
              </View>
            </Pressable>
          ))
        ) : (
          <>
            {comm.my_status === 'active' && (
              <View style={[styles.card, { backgroundColor: palette.surface, borderColor: palette.border }]}>
                <TextInput
                  value={postText}
                  onChangeText={setPostText}
                  multiline
                  blurOnSubmit={false}
                  placeholder={`Tulis sesuatu di grup ${comm.name}...`}
                  placeholderTextColor={palette.muted}
                  style={[styles.input, { backgroundColor: palette.elevated, color: palette.text, minHeight: 70, textAlignVertical: 'top' }]}
                />
                {postMedia && (
                  <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 8 }}>
                    <Text style={{ color: palette.mint, fontSize: 12, fontWeight: '700' }} numberOfLines={1}>{postMedia.name}</Text>
                    <Pressable onPress={() => setPostMedia(null)}><X size={16} color={palette.muted} /></Pressable>
                  </View>
                )}
                <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginTop: 10 }}>
                  <Pressable onPress={pickPostMedia} style={[styles.actBtn, { backgroundColor: palette.elevated, flexDirection: 'row', gap: 5 }]}>
                    <ImageIcon size={15} color={palette.mint} />
                    <Text style={{ color: palette.text, fontWeight: '700', fontSize: 12 }}>Foto/Video</Text>
                  </Pressable>
                  <Pressable
                    onPress={submitGroupPost}
                    disabled={posting || (!postText.trim() && !postMedia)}
                    style={[styles.actBtn, { backgroundColor: palette.violet, flexDirection: 'row', gap: 5, opacity: posting || (!postText.trim() && !postMedia) ? 0.5 : 1 }]}
                  >
                    <Send size={14} color="#FFF" />
                    <Text style={{ color: '#FFF', fontWeight: '700', fontSize: 12 }}>{posting ? 'Mengirim...' : 'Posting'}</Text>
                  </Pressable>
                </View>
              </View>
            )}

            {posts.length === 0 ? (
              <Text style={{ color: palette.muted, textAlign: 'center', marginTop: 20 }}>Belum ada postingan di grup ini.</Text>
            ) : (
              posts.map((post) => (
                <PostCard
                  key={post.id}
                  post={post}
                  palette={palette}
                  onReact={async (pid, type) => {
                    const res = await apiRequest(`/posts/${pid}/react`, { method: 'POST', body: { type } });
                    setPosts((prev) => prev.map((x) => (x.id === pid ? { ...x, user_reaction: res.reaction.active, reactions_count: res.reaction.count } : x)));
                  }}
                  onBookmark={async (pid) => {
                    const res = await apiRequest(`/posts/${pid}/bookmark`, { method: 'POST' });
                    setPosts((prev) => prev.map((x) => (x.id === pid ? { ...x, is_bookmarked: res.bookmarked ? 1 : 0 } : x)));
                  }}
                  onOpen={(pid) => router.push(`/post/${pid}`)}
                  onOpenProfile={(uname) => router.push(`/user/${uname}`)}
                  onRemoved={(pid) => setPosts((prev) => prev.filter((x) => x.id !== pid))}
                />
              ))
            )}
          </>
        )}
      </View>

      {/* Create Event Modal */}
      <Modal visible={eventOpen} animationType="slide" transparent onRequestClose={() => setEventOpen(false)}>
        <View style={styles.backdrop}>
          <View style={[styles.sheet, { backgroundColor: palette.surface }]}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
              <Text style={{ color: palette.text, fontWeight: '800', fontSize: 16 }}>Buat Acara Grup</Text>
              <Pressable onPress={() => setEventOpen(false)}><X size={20} color={palette.muted} /></Pressable>
            </View>
            <TextInput value={evTitle} onChangeText={setEvTitle} placeholder="Judul Acara" placeholderTextColor={palette.muted} style={[styles.input, { backgroundColor: palette.elevated, color: palette.text }]} />
            <TextInput value={evLoc} onChangeText={setEvLoc} placeholder="Lokasi / Tautan (mis. Live Room)" placeholderTextColor={palette.muted} style={[styles.input, { backgroundColor: palette.elevated, color: palette.text, marginTop: 10 }]} />
            <TextInput value={evDesc} onChangeText={setEvDesc} multiline placeholder="Deskripsi acara..." placeholderTextColor={palette.muted} style={[styles.input, { backgroundColor: palette.elevated, color: palette.text, marginTop: 10, minHeight: 70, textAlignVertical: 'top' }]} />
            <Pressable onPress={createEvent} style={[styles.saveBtn, { backgroundColor: palette.violet }]}>
              <Text style={{ color: '#FFF', fontWeight: '800' }}>Simpan Acara</Text>
            </Pressable>
          </View>
        </View>
      </Modal>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  headerCard: { padding: 14, borderBottomWidth: 1 },
  actBtn: { paddingHorizontal: 13, paddingVertical: 8, borderRadius: 99, alignItems: 'center', justifyContent: 'center' },
  tabPill: { paddingHorizontal: 14, paddingVertical: 7, borderRadius: 99 },
  card: { borderRadius: Radius.lg, borderWidth: 1, padding: 14, marginBottom: 12 },
  input: { borderRadius: Radius.md, padding: 11, fontSize: 14 },
  saveBtn: { marginTop: 14, borderRadius: Radius.pill, paddingVertical: 13, alignItems: 'center' },
  miniBtn: { paddingHorizontal: 10, paddingVertical: 6, borderRadius: 99 },
  backdrop: { flex: 1, backgroundColor: 'rgba(10,12,20,0.75)', justifyContent: 'flex-end' },
  sheet: { borderTopLeftRadius: 24, borderTopRightRadius: 24, padding: 20, paddingBottom: 32 },
});
