import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Image,
  Linking,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { Crown, ExternalLink, QrCode, RefreshCw, Sparkles, Wallet, X } from 'lucide-react-native';
import { apiRequest } from '@/api/client';
import { NAME_EFFECTS, NAME_FONTS, NAME_GRADIENTS, NAME_SOLIDS, StyledName } from '@/components/StyledName';
import { useAppStore } from '@/store/useAppStore';
import { Radius, useNuvoraTheme } from '@/theme/tokens';
import { PaymentCheckout, WalletSummary } from '@/types/models';

function formatIdr(n: number): string {
  return 'Rp ' + Math.max(0, Math.round(n)).toString().replace(/\B(?=(\d{3})+(?!\d))/g, '.');
}

export default function SubscriptionScreen() {
  const { user, theme, refreshMe } = useAppStore();
  const palette = useNuvoraTheme(theme);
  const [plans, setPlans] = useState<any[]>([]);
  const [activeSub, setActiveSub] = useState<any>(null);
  const [isPremium, setIsPremium] = useState(false);
  const [xoftwareReady, setXoftwareReady] = useState(false);
  const [roxyrReady, setRoxyReady] = useState(false);
  const [gateways, setGateways] = useState<Array<{ id: string; label: string; desc?: string }>>([]);
  const [selectedGateway, setSelectedGateway] = useState<string>('');
  const [wallet, setWallet] = useState<WalletSummary>({ user_id: '', balance_idr: 0, total_earned_idr: 0 });
  const [history, setHistory] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  // Pay Xoftware QRIS Checkout Modal state
  const [checkout, setCheckout] = useState<PaymentCheckout | null>(null);
  const [creatingQris, setCreatingQris] = useState(false);
  const pollTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  // Display Name Customization State
  const [nameColor, setNameColor] = useState<string>(user?.name_color || '');
  const [nameGradient, setNameGradient] = useState<string>(user?.name_gradient || '');
  const [nameFont, setNameFont] = useState<string>(user?.name_font || 'default');
  const [nameEffect, setNameEffect] = useState<string>(user?.name_effect || 'none');

  const loadData = useCallback(async () => {
    try {
      const res = await apiRequest<{
        plans: any[];
        active_sub: any;
        is_premium?: boolean;
        xoftware_ready?: boolean;
        roxyr_ready?: boolean;
        gateways?: Array<{ id: string; label: string; desc?: string }>;
        wallet?: WalletSummary;
        payment_history?: any[];
        name_style?: any;
      }>('/subscription', { fresh: true });
      setPlans(res.plans || []);
      setActiveSub(res.active_sub || null);
      setIsPremium(Boolean(res.is_premium || user?.admin_role));
      setXoftwareReady(Boolean(res.xoftware_ready));
      setRoxyReady(Boolean(res.roxyr_ready));
      const gwList = Array.isArray(res.gateways) ? res.gateways : [];
      setGateways(gwList);
      if (gwList.length > 0) {
        setSelectedGateway((prev) => (prev && gwList.some((g) => g.id === prev) ? prev : gwList[0].id));
      }
      if (res.wallet) setWallet(res.wallet);
      setHistory(res.payment_history || []);
      if (res.name_style) {
        setNameColor(res.name_style.name_color || '');
        setNameGradient(res.name_style.name_gradient || '');
        setNameFont(res.name_style.name_font || 'default');
        setNameEffect(res.name_style.name_effect || 'none');
      }
    } finally {
      setLoading(false);
    }
  }, [user?.admin_role]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  // Poll QRIS status every 4 seconds while modal is open and pending
  useEffect(() => {
    if (!checkout || checkout.status !== 'pending') {
      if (pollTimerRef.current) {
        clearInterval(pollTimerRef.current);
        pollTimerRef.current = null;
      }
      return;
    }
    const refId = checkout.ref_id;
    pollTimerRef.current = setInterval(async () => {
      try {
        const res = await apiRequest<{ status: string; payment?: PaymentCheckout }>(
          `/payments/status?ref_id=${encodeURIComponent(refId)}`,
          { fresh: true }
        );
        if (res.status === 'approved') {
          if (pollTimerRef.current) clearInterval(pollTimerRef.current);
          setCheckout((prev) => (prev ? { ...prev, status: 'approved' } : prev));
          await refreshMe().catch(() => {});
          await loadData();
          Alert.alert('Pembayaran Berhasil', 'Status paket / saldo NUVORA Anda otomatis aktif!');
        } else if (res.status === 'rejected' || res.status === 'expired') {
          if (pollTimerRef.current) clearInterval(pollTimerRef.current);
          setCheckout((prev) => (prev ? { ...prev, status: res.status as PaymentCheckout['status'] } : prev));
        }
      } catch {}
    }, 4000);
    return () => {
      if (pollTimerRef.current) clearInterval(pollTimerRef.current);
    };
  }, [checkout, loadData, refreshMe]);

  const anyGatewayReady = xoftwareReady || roxyrReady || gateways.length > 0;

  const startQrisCheckout = async (
    targetType: 'subscription' | 'wallet_topup',
    targetId?: string,
    amountIdr?: number
  ) => {
    if (!anyGatewayReady) {
      Alert.alert('QRIS Belum Aktif', 'Admin belum mengaktifkan gateway pembayaran (Roxyr Pay / Pay Xoftware) di Admin Panel.');
      return;
    }
    setCreatingQris(true);
    try {
      const res = await apiRequest<{ checkout: PaymentCheckout }>('/payments/create', {
        method: 'POST',
        body: {
          gateway: selectedGateway || gateways[0]?.id || undefined,
          target_type: targetType,
          target_id: targetId || undefined,
          amount_idr: amountIdr || undefined,
        },
      });
      if (res.checkout) {
        setCheckout(res.checkout);
      }
    } catch (err: any) {
      Alert.alert('Gagal Membuat QRIS', err?.message || 'Tidak dapat menghubungi gateway pembayaran.');
    } finally {
      setCreatingQris(false);
    }
  };

  const saveNameStyle = async () => {
    if (!isPremium) {
      Alert.alert('Khusus Plus & Creator Pro', 'Aktifkan paket NUVORA Plus atau Creator Pro untuk menggunakan warna, font, gradient, & animasi nama.');
      return;
    }
    setSaving(true);
    try {
      await apiRequest('/name-style', {
        method: 'POST',
        body: {
          name_color: nameGradient ? '' : nameColor,
          name_gradient: nameGradient,
          name_font: nameFont,
          name_effect: nameEffect,
        },
      });
      await refreshMe().catch(() => {});
      Alert.alert('Tersimpan', 'Gaya Display Name Anda telah diperbarui.');
    } catch (err: any) {
      Alert.alert('Gagal', err?.message || 'Tidak dapat menyimpan gaya nama.');
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <View style={{ flex: 1, backgroundColor: palette.bg, justifyContent: 'center', alignItems: 'center' }}>
        <ActivityIndicator color={palette.violet} />
      </View>
    );
  }

  return (
    <ScrollView style={{ flex: 1, backgroundColor: palette.bg }} contentContainerStyle={{ padding: 14, paddingBottom: 42 }}>
      {/* Active Status & Wallet Card */}
      <View style={[styles.card, { backgroundColor: palette.surface, borderColor: palette.border }]}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <Crown size={20} color={palette.mint} />
          <Text style={{ color: palette.text, fontWeight: '800', fontSize: 17 }}>NUVORA Plus &amp; Monetisasi</Text>
        </View>
        <Text style={{ color: palette.muted, marginTop: 6 }}>
          Paket Aktif: {activeSub?.plan_name || activeSub?.name || (isPremium ? 'Creator Pro (Admin)' : 'NUVORA Free')}
        </Text>

        <View style={[styles.walletBox, { backgroundColor: palette.elevated, borderColor: palette.border }]}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <Wallet size={18} color={palette.violet} />
            <View style={{ flex: 1 }}>
              <Text style={{ color: palette.muted, fontSize: 11, fontWeight: '700' }}>SALDO DOMPET NUVORA</Text>
              <Text style={{ color: palette.text, fontSize: 20, fontWeight: '800' }}>{formatIdr(wallet.balance_idr)}</Text>
            </View>
          </View>
          <View style={{ flexDirection: 'row', gap: 8, marginTop: 10 }}>
            {[15000, 50000, 100000].map((amt: number) => (
              <Pressable
                key={amt}
                disabled={creatingQris}
                onPress={() => startQrisCheckout('wallet_topup', undefined, amt)}
                style={[styles.topupPill, { backgroundColor: palette.violetSoft, borderColor: palette.violet }]}
              >
                <QrCode size={12} color={palette.violet} />
                <Text style={{ color: palette.violet, fontSize: 11.5, fontWeight: '800' }}>+{amt / 1000}K</Text>
              </Pressable>
            ))}
          </View>
        </View>
      </View>

      {/* Gateway selector when multiple payment gateways are active */}
      {gateways.length > 1 && (
        <View style={[styles.card, { backgroundColor: palette.surface, borderColor: palette.border }]}>
          <Text style={{ color: palette.text, fontWeight: '800', fontSize: 13.5, marginBottom: 8 }}>Pilih Payment Gateway QRIS</Text>
          <View style={{ flexDirection: 'row', gap: 8 }}>
            {gateways.map((gw) => {
              const active = (selectedGateway || gateways[0]?.id) === gw.id;
              return (
                <Pressable
                  key={gw.id}
                  onPress={() => setSelectedGateway(gw.id)}
                  style={{
                    flex: 1,
                    paddingVertical: 10,
                    paddingHorizontal: 10,
                    borderRadius: Radius.md,
                    borderWidth: 1.5,
                    borderColor: active ? palette.violet : palette.border,
                    backgroundColor: active ? palette.violetSoft : palette.elevated,
                    alignItems: 'center',
                  }}
                >
                  <Text style={{ color: active ? palette.violet : palette.text, fontWeight: '800', fontSize: 12.5 }}>{gw.label}</Text>
                </Pressable>
              );
            })}
          </View>
        </View>
      )}

      {/* Plans with Automatic QRIS Instant Buy */}
      {plans.map((pl: any) => {
        const feats: string[] = Array.isArray(pl.features)
          ? pl.features
          : (() => {
              try {
                return JSON.parse(pl.features_json || '[]');
              } catch {
                return [];
              }
            })();
        const priceIdr = Number(pl.price_idr || 0);
        const durDays = Number(pl.duration_days ?? 30);
        const isCurrent = (activeSub?.plan_code || activeSub?.code || 'free') === pl.code;

        return (
          <View key={pl.id} style={[styles.card, { backgroundColor: palette.surface, borderColor: isCurrent ? palette.mint : palette.border }]}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
              <Text style={{ color: palette.text, fontWeight: '800', fontSize: 17 }}>{pl.name}</Text>
              {isCurrent && (
                <View style={{ backgroundColor: palette.mintSoft, paddingHorizontal: 10, paddingVertical: 3, borderRadius: 99 }}>
                  <Text style={{ color: palette.mint, fontSize: 10.5, fontWeight: '800' }}>AKTIF</Text>
                </View>
              )}
            </View>
            <Text style={{ color: palette.violet, fontWeight: '800', fontSize: 22, marginTop: 6 }}>
              {priceIdr <= 0 ? 'Gratis' : formatIdr(priceIdr)}
            </Text>
            <Text style={{ color: palette.muted, fontSize: 12, marginBottom: 8 }}>
              {priceIdr <= 0 ? 'Selamanya' : durDays <= 0 ? 'Akses Permanen' : `Masa aktif ${durDays} hari`}
            </Text>
            {feats.map((f: string) => (
              <Text key={f} style={{ color: palette.muted, marginTop: 4 }}>
                - {f}
              </Text>
            ))}
            {pl.code !== 'free' && (
              <>
                <Text style={{ color: palette.mint, marginTop: 4, fontWeight: '700' }}>
                  - Custom Display Name Color, Font, Gradient &amp; Efek Animasi
                </Text>
                <Text style={{ color: palette.mint, marginTop: 4, fontWeight: '700' }}>
                  - Tema Shimeji Eksklusif (Kuromi, Cinnamoroll, Pikachu, Miku Teal)
                </Text>
              </>
            )}
            {!isCurrent && priceIdr > 0 && (
              <Pressable
                onPress={() => startQrisCheckout('subscription', pl.id)}
                disabled={creatingQris}
                style={[styles.qrisBtn, { backgroundColor: anyGatewayReady ? palette.violet : palette.elevated, opacity: creatingQris ? 0.65 : 1 }]}
              >
                <QrCode size={16} color={anyGatewayReady ? '#FFF' : palette.muted} />
                <Text style={{ color: anyGatewayReady ? '#FFF' : palette.muted, fontWeight: '800', fontSize: 14 }}>
                  {creatingQris ? 'Membuat QRIS...' : anyGatewayReady ? 'Bayar Instan QRIS (Otomatis)' : 'QRIS Belum Aktif'}
                </Text>
              </Pressable>
            )}
          </View>
        );
      })}

      {/* Exclusive Display Name Style Studio */}
      <View style={[styles.card, { backgroundColor: palette.surface, borderColor: palette.violet }]}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
            <Sparkles size={17} color={palette.mint} />
            <Text style={{ color: palette.text, fontWeight: '800', fontSize: 15 }}>Display Name Style Studio</Text>
          </View>
          <View style={{ backgroundColor: isPremium ? palette.mintSoft : palette.elevated, paddingHorizontal: 8, paddingVertical: 3, borderRadius: 99 }}>
            <Text style={{ color: isPremium ? palette.mint : palette.muted, fontSize: 10, fontWeight: '800' }}>
              {isPremium ? 'UNLOCKED' : 'PLUS / PRO'}
            </Text>
          </View>
        </View>

        <View style={{ padding: 16, borderRadius: 14, backgroundColor: palette.elevated, alignItems: 'center', marginBottom: 14 }}>
          <Text style={{ color: palette.muted, fontSize: 10, fontWeight: '700', marginBottom: 6 }}>LIVE PREVIEW</Text>
          <StyledName
            name={user?.display_name || 'NUVORA Creator'}
            nameColor={nameGradient ? null : nameColor}
            nameGradient={nameGradient || null}
            nameFont={nameFont}
            nameEffect={nameEffect}
            fallbackColor={palette.text}
            fontSize={20}
            fontWeight="800"
            forceAnimate
          />
        </View>

        <Text style={[styles.sectionLbl, { color: palette.text }]}>Gradient Terbaik</Text>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 7, marginBottom: 14 }}>
          {NAME_GRADIENTS.map((g) => {
            const active = nameGradient === g.key;
            return (
              <Pressable
                key={g.key || 'none'}
                onPress={() => setNameGradient(g.key)}
                style={[styles.chip, { backgroundColor: g.key ? g.colors[0] : palette.elevated, borderColor: active ? '#FFFFFF' : 'transparent', borderWidth: 2 }]}
              >
                <Text style={{ color: g.key ? '#FFF' : palette.text, fontWeight: '700', fontSize: 11 }}>{g.label}</Text>
              </Pressable>
            );
          })}
        </View>

        <Text style={[styles.sectionLbl, { color: palette.text }]}>Warna Solid</Text>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 14 }}>
          {NAME_SOLIDS.map((s) => {
            const active = !nameGradient && nameColor === s.hex;
            return (
              <Pressable
                key={s.label}
                onPress={() => {
                  setNameGradient('');
                  setNameColor(s.hex);
                }}
                style={{
                  width: 32,
                  height: 32,
                  borderRadius: 16,
                  backgroundColor: s.hex || palette.elevated,
                  borderWidth: active ? 3 : 1,
                  borderColor: active ? '#FFFFFF' : palette.border,
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                {!s.hex && <Text style={{ color: palette.text, fontSize: 10, fontWeight: '800' }}>A</Text>}
              </Pressable>
            );
          })}
        </View>

        <Text style={[styles.sectionLbl, { color: palette.text }]}>Gaya Font</Text>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 7, marginBottom: 14 }}>
          {NAME_FONTS.map((f) => {
            const active = nameFont === f.key;
            return (
              <Pressable
                key={f.key}
                onPress={() => setNameFont(f.key)}
                style={[styles.chip, { backgroundColor: active ? palette.violetSoft : palette.elevated, borderColor: active ? palette.violet : palette.border, borderWidth: 1 }]}
              >
                <Text style={{ color: active ? palette.violet : palette.text, fontWeight: '700', fontSize: 12 }}>{f.label}</Text>
              </Pressable>
            );
          })}
        </View>

        <Text style={[styles.sectionLbl, { color: palette.text }]}>Efek Animasi Display Name</Text>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 7, marginBottom: 16 }}>
          {NAME_EFFECTS.map((ef) => {
            const active = nameEffect === ef.key;
            return (
              <Pressable
                key={ef.key}
                onPress={() => setNameEffect(ef.key)}
                style={[styles.chip, { backgroundColor: active ? palette.mintSoft : palette.elevated, borderColor: active ? palette.mint : palette.border, borderWidth: 1 }]}
              >
                <Text style={{ color: active ? palette.mint : palette.text, fontWeight: '700', fontSize: 12 }}>{ef.label}</Text>
              </Pressable>
            );
          })}
        </View>

        <Pressable
          onPress={saveNameStyle}
          disabled={saving}
          style={[styles.saveBtn, { backgroundColor: isPremium ? palette.violet : palette.elevated, opacity: saving ? 0.6 : 1 }]}
        >
          <Text style={{ color: isPremium ? '#FFF' : palette.muted, fontWeight: '800' }}>
            {saving ? 'Menyimpan...' : isPremium ? 'Simpan Gaya Display Name' : 'Khusus NUVORA Plus & Creator Pro'}
          </Text>
        </Pressable>
      </View>

      {/* Recent QRIS History */}
      {history.length > 0 && (
        <View style={[styles.card, { backgroundColor: palette.surface, borderColor: palette.border }]}>
          <Text style={{ color: palette.text, fontWeight: '800', fontSize: 15, marginBottom: 8 }}>Riwayat Transaksi QRIS</Text>
          {history.slice(0, 8).map((item: any) => (
            <View
              key={item.id}
              style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: 8, borderTopWidth: 1, borderTopColor: palette.border }}
            >
              <View style={{ flex: 1 }}>
                <Text style={{ color: palette.text, fontWeight: '700', fontSize: 13 }}>{item.package_name}</Text>
                <Text style={{ color: palette.muted, fontSize: 11 }}>{item.ref_id}</Text>
              </View>
              <View style={{ alignItems: 'flex-end' }}>
                <Text style={{ color: palette.text, fontWeight: '800', fontSize: 13 }}>{formatIdr(Number(item.amount_idr || 0))}</Text>
                <Text style={{ color: item.status === 'approved' ? palette.mint : palette.muted, fontSize: 11, fontWeight: '700' }}>
                  {String(item.status || '').toUpperCase()}
                </Text>
              </View>
            </View>
          ))}
        </View>
      )}

      {/* Pay Xoftware Dynamic QRIS Modal */}
      <Modal visible={Boolean(checkout)} animationType="slide" transparent onRequestClose={() => setCheckout(null)}>
        <View style={styles.modalBackdrop}>
          <View style={[styles.modalCard, { backgroundColor: palette.surface, borderColor: palette.border }]}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
              <Text style={{ color: palette.mint, fontWeight: '800', fontSize: 13 }}>
                {(checkout?.gateway_label || 'QRIS DINAMIS OTOMATIS').toUpperCase()}
              </Text>
              <Pressable onPress={() => setCheckout(null)} hitSlop={8}>
                <X size={20} color={palette.muted} />
              </Pressable>
            </View>
            {checkout && (
              <View style={{ alignItems: 'center' }}>
                <Text style={{ color: palette.text, fontWeight: '800', fontSize: 17 }}>{checkout.package_name}</Text>
                <Text style={{ color: palette.violet, fontWeight: '800', fontSize: 24, marginVertical: 6 }}>
                  {formatIdr(checkout.amount_idr)}
                </Text>
                {Number(checkout.unique_offset || 0) > 0 && (
                  <Text style={{ color: palette.mint, fontSize: 11.5, fontWeight: '700', marginBottom: 4 }}>
                    Termasuk kode unik +{checkout.unique_offset} (transfer nominal tepat)
                  </Text>
                )}
                <Text style={{ color: palette.muted, fontSize: 12, textAlign: 'center', marginBottom: 12 }}>
                  Scan dengan BCA, Mandiri, Dana, GoPay, OVO, atau ShopeePay. Aktivasi otomatis setelah lunas.
                </Text>

                {Boolean(checkout.qr_image_url) && (
                  <View style={{ padding: 12, backgroundColor: '#FFF', borderRadius: 16, marginBottom: 12 }}>
                    <Image source={{ uri: checkout.qr_image_url as string }} style={{ width: 220, height: 220 }} />
                  </View>
                )}

                {Boolean(checkout.payment_url) && (
                  <Pressable
                    onPress={() => checkout.payment_url && Linking.openURL(checkout.payment_url).catch(() => {})}
                    style={[styles.qrisBtn, { backgroundColor: palette.violet, width: '100%', marginTop: 0, marginBottom: 10 }]}
                  >
                    <ExternalLink size={16} color="#FFF" />
                    <Text style={{ color: '#FFF', fontWeight: '800' }}>
                      Buka Halaman Pembayaran {checkout.gateway === 'roxyr' ? 'Roxyr Pay' : 'Xoftware'}
                    </Text>
                  </Pressable>
                )}

                <Text style={{ color: palette.muted, fontSize: 11.5, marginBottom: 8 }}>Ref ID: {checkout.ref_id}</Text>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 14, paddingVertical: 8, borderRadius: 99, backgroundColor: palette.elevated }}>
                  <RefreshCw size={14} color={checkout.status === 'approved' ? palette.mint : palette.violet} />
                  <Text style={{ color: checkout.status === 'approved' ? palette.mint : palette.text, fontWeight: '700', fontSize: 12 }}>
                    {checkout.status === 'approved'
                      ? 'Pembayaran Lunas! Layanan Aktif.'
                      : checkout.status === 'pending'
                      ? 'Menunggu pembayaran (cek otomatis tiap 4 detik)...'
                      : 'Transaksi kedaluwarsa / dibatalkan.'}
                  </Text>
                </View>
              </View>
            )}
          </View>
        </View>
      </Modal>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: Radius.lg, borderWidth: 1, padding: 16, marginBottom: 12 },
  walletBox: { marginTop: 12, padding: 12, borderRadius: 14, borderWidth: 1 },
  topupPill: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 4, paddingVertical: 8, borderRadius: Radius.pill, borderWidth: 1 },
  qrisBtn: { marginTop: 14, minHeight: 46, borderRadius: Radius.pill, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
  sectionLbl: { fontSize: 12, fontWeight: '700', marginBottom: 8 },
  chip: { paddingHorizontal: 11, paddingVertical: 6, borderRadius: 99 },
  saveBtn: { borderRadius: Radius.pill, paddingVertical: 13, alignItems: 'center' },
  modalBackdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.72)', justifyContent: 'center', padding: 18 },
  modalCard: { borderRadius: 22, borderWidth: 1, padding: 18 },
});
