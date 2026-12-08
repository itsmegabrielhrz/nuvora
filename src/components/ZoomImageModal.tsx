import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Animated,
  Dimensions,
  Image,
  Modal,
  PanResponder,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { RotateCcw, X } from 'lucide-react-native';

interface Props {
  uri: string | null;
  onClose: () => void;
}

const { width: WIN_W, height: WIN_H } = Dimensions.get('window');

export function ZoomImageModal({ uri, onClose }: Props) {
  const scaleAnim = useRef(new Animated.Value(1)).current;
  const txAnim = useRef(new Animated.Value(0)).current;
  const tyAnim = useRef(new Animated.Value(0)).current;
  const fadeAnim = useRef(new Animated.Value(0)).current;
  const entryScale = useRef(new Animated.Value(0.94)).current;

  const scaleVal = useRef(1);
  const txVal = useRef(0);
  const tyVal = useRef(0);
  const startScale = useRef(1);
  const startTx = useRef(0);
  const startTy = useRef(0);
  const pinchStartDist = useRef(0);
  const lastTapMs = useRef(0);

  const [zoomPct, setZoomPct] = useState(100);

  const clampPan = (nx: number, ny: number, sc: number) => {
    const maxX = (WIN_W * 0.45) * Math.max(0, sc - 1);
    const maxY = (WIN_H * 0.4) * Math.max(0, sc - 1);
    return {
      x: Math.max(-maxX, Math.min(maxX, nx)),
      y: Math.max(-maxY, Math.min(maxY, ny)),
    };
  };

  const resetZoom = (animated = true) => {
    scaleVal.current = 1;
    txVal.current = 0;
    tyVal.current = 0;
    setZoomPct(100);
    if (animated) {
      Animated.parallel([
        Animated.spring(scaleAnim, { toValue: 1, useNativeDriver: true, friction: 8, tension: 90 }),
        Animated.spring(txAnim, { toValue: 0, useNativeDriver: true, friction: 8, tension: 90 }),
        Animated.spring(tyAnim, { toValue: 0, useNativeDriver: true, friction: 8, tension: 90 }),
      ]).start();
    } else {
      scaleAnim.setValue(1);
      txAnim.setValue(0);
      tyAnim.setValue(0);
    }
  };

  const toggleDoubleTap = () => {
    if (scaleVal.current > 1.2) {
      resetZoom(true);
    } else {
      scaleVal.current = 2.5;
      txVal.current = 0;
      tyVal.current = 0;
      setZoomPct(250);
      Animated.parallel([
        Animated.spring(scaleAnim, { toValue: 2.5, useNativeDriver: true, friction: 8, tension: 90 }),
        Animated.spring(txAnim, { toValue: 0, useNativeDriver: true, friction: 8, tension: 90 }),
        Animated.spring(tyAnim, { toValue: 0, useNativeDriver: true, friction: 8, tension: 90 }),
      ]).start();
    }
  };

  useEffect(() => {
    if (uri) {
      resetZoom(false);
      fadeAnim.setValue(0);
      entryScale.setValue(0.94);
      Animated.parallel([
        Animated.timing(fadeAnim, { toValue: 1, duration: 190, useNativeDriver: true }),
        Animated.spring(entryScale, { toValue: 1, useNativeDriver: true, friction: 9, tension: 110 }),
      ]).start();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [uri]);

  const panResponder = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => true,
        onMoveShouldSetPanResponder: (_, gs) =>
          Math.abs(gs.dx) > 3 || Math.abs(gs.dy) > 3 || gs.numberActiveTouches >= 2,
        onPanResponderGrant: (evt) => {
          const touches = evt.nativeEvent.touches;
          if (touches && touches.length >= 2) {
            const dx = touches[0].pageX - touches[1].pageX;
            const dy = touches[0].pageY - touches[1].pageY;
            pinchStartDist.current = Math.hypot(dx, dy);
            startScale.current = scaleVal.current;
          } else {
            pinchStartDist.current = 0;
            startTx.current = txVal.current;
            startTy.current = tyVal.current;
            const now = Date.now();
            if (now - lastTapMs.current < 280) {
              lastTapMs.current = 0;
              toggleDoubleTap();
            } else {
              lastTapMs.current = now;
            }
          }
        },
        onPanResponderMove: (evt, gs) => {
          const touches = evt.nativeEvent.touches;
          if (touches && touches.length >= 2) {
            const dx = touches[0].pageX - touches[1].pageX;
            const dy = touches[0].pageY - touches[1].pageY;
            const dist = Math.hypot(dx, dy);
            if (pinchStartDist.current <= 0) {
              pinchStartDist.current = dist;
              startScale.current = scaleVal.current;
              return;
            }
            const nextScale = Math.max(1, Math.min(4, startScale.current * (dist / pinchStartDist.current)));
            scaleVal.current = nextScale;
            scaleAnim.setValue(nextScale);
            setZoomPct(Math.round(nextScale * 100));
            const clamped = clampPan(txVal.current, tyVal.current, nextScale);
            txVal.current = clamped.x;
            tyVal.current = clamped.y;
            txAnim.setValue(clamped.x);
            tyAnim.setValue(clamped.y);
          } else if (scaleVal.current > 1.05) {
            const clamped = clampPan(startTx.current + gs.dx, startTy.current + gs.dy, scaleVal.current);
            txVal.current = clamped.x;
            tyVal.current = clamped.y;
            txAnim.setValue(clamped.x);
            tyAnim.setValue(clamped.y);
          }
        },
        onPanResponderRelease: () => {
          pinchStartDist.current = 0;
          if (scaleVal.current < 1.06) {
            resetZoom(true);
          }
        },
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    []
  );

  return (
    <Modal visible={Boolean(uri)} transparent animationType="none" onRequestClose={onClose} statusBarTranslucent>
      <Animated.View style={[styles.backdrop, { opacity: fadeAnim }]}>
        {uri ? (
          <Image source={{ uri }} blurRadius={28} style={[StyleSheet.absoluteFillObject, { opacity: 0.55 }]} resizeMode="cover" />
        ) : null}
        <View style={styles.scrim} />

        <View style={styles.topBar}>
          <View style={styles.pill}>
            <Text style={styles.pillText}>{zoomPct}%</Text>
          </View>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
            {zoomPct > 105 && (
              <Pressable onPress={() => resetZoom(true)} style={styles.ctrlBtn} accessibilityLabel="Reset zoom">
                <RotateCcw size={18} color="#FFF" />
                <Text style={styles.ctrlLabel}>Reset</Text>
              </Pressable>
            )}
            <Pressable onPress={onClose} style={styles.closeBtn} accessibilityLabel="Tutup preview gambar">
              <X size={22} color="#FFF" />
            </Pressable>
          </View>
        </View>

        <View style={styles.stage} {...panResponder.panHandlers}>
          {uri ? (
            <Animated.View
              style={{
                transform: [
                  { translateX: txAnim },
                  { translateY: tyAnim },
                  { scale: Animated.multiply(scaleAnim, entryScale) },
                ],
              }}
            >
              <Image source={{ uri }} style={styles.image} resizeMode="contain" />
            </Animated.View>
          ) : null}
        </View>

        <Text style={styles.hint}>Cubit untuk zoom · Ketuk 2x perbesar · Geser saat diperbesar</Text>
      </Animated.View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: '#070910' },
  scrim: { ...StyleSheet.absoluteFillObject, backgroundColor: 'rgba(7, 9, 16, 0.72)' },
  topBar: {
    position: 'absolute',
    top: 46,
    left: 16,
    right: 16,
    zIndex: 20,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  pill: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 99,
    backgroundColor: 'rgba(17, 19, 27, 0.72)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.16)',
  },
  pillText: { color: '#FFF', fontSize: 12, fontWeight: '700', fontVariant: ['tabular-nums'] },
  ctrlBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    height: 40,
    borderRadius: 20,
    backgroundColor: 'rgba(17, 19, 27, 0.78)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.18)',
  },
  ctrlLabel: { color: '#FFF', fontSize: 12, fontWeight: '700' },
  closeBtn: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: 'rgba(17, 19, 27, 0.82)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.2)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  stage: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  image: { width: WIN_W * 0.94, height: WIN_H * 0.78 },
  hint: {
    position: 'absolute',
    bottom: 28,
    left: 16,
    right: 16,
    textAlign: 'center',
    color: 'rgba(255,255,255,0.68)',
    fontSize: 12,
  },
});
