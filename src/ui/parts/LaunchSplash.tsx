// Branded cold-start overlay: night sky → biotriage mark + 拜文 · 以意驭形 → fades into the app.
import {
  useEffect,
  useRef,
  useState } from "react";
import { Animated,
  Easing,
  Image,
  StyleSheet,
} from "react-native";
import { Text } from "../i18n";
import { LinearGradient } from "expo-linear-gradient";
import { NATIVE_DRIVER } from "../components.tsx";
import { colors, fonts } from "../theme.ts";

export default function LaunchSplash() {
  const [gone, setGone] = useState(false);
  const enter = useRef(new Animated.Value(0)).current;
  const out = useRef(new Animated.Value(1)).current;
  useEffect(() => {
    const ease = Easing.bezier(0.22, 0.7, 0.18, 1);
    Animated.sequence([
      Animated.timing(enter, { toValue: 1, duration: 520, easing: ease, useNativeDriver: NATIVE_DRIVER }),
      Animated.delay(480),
      Animated.timing(out, { toValue: 0, duration: 360, easing: ease, useNativeDriver: NATIVE_DRIVER }),
    ]).start(() => setGone(true));
    return () => { enter.stopAnimation(); out.stopAnimation(); };
  }, [enter, out]);
  if (gone) return null;
  return (
    <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.root, { opacity: out }]}>
      <LinearGradient colors={[colors.night, colors.night2]} start={{ x: 0.1, y: 0 }} end={{ x: 0.9, y: 1 }} style={StyleSheet.absoluteFill} />
      {STARS.map((st, i) => (
        <Animated.View key={i} style={[styles.star, { top: st[0], left: st[1], width: st[2], height: st[2], borderRadius: st[2], opacity: enter.interpolate({ inputRange: [0, 1], outputRange: [0, st[3]] }) }]} />
      ))}
      <Animated.View style={{ alignItems: "center", opacity: enter, transform: [{ scale: enter.interpolate({ inputRange: [0, 1], outputRange: [0.92, 1] }) }] }}>
        <Image source={require("../../../assets/splash-icon.png")} style={styles.mark} resizeMode="contain" />
        <Text style={styles.name}>拜文</Text>
        <Text style={styles.tag}>以意驭形</Text>
      </Animated.View>
    </Animated.View>
  );
}

const STARS: [number, number, number, number][] = [[90, 70, 3, 0.6], [140, 250, 2, 0.45], [220, 110, 2, 0.5], [330, 60, 3, 0.55], [360, 300, 2, 0.4], [60, 430, 2, 0.35], [310, 520, 3, 0.4], [190, 610, 2, 0.3]];

const styles = StyleSheet.create({
  root: { alignItems: "center", justifyContent: "center", zIndex: 999, elevation: 999 },
  star: { position: "absolute", backgroundColor: "#FFFFFF" },
  mark: { width: 104, height: 104, tintColor: "#FFFFFF" },
  name: { marginTop: 14, fontSize: 30, lineHeight: 38, fontWeight: "700", fontFamily: fonts.bold, color: "#FFFFFF", letterSpacing: 4 },
  tag: { marginTop: 6, fontSize: 14, lineHeight: 20, fontWeight: "500", fontFamily: fonts.medium, color: "rgba(255,255,255,0.72)", letterSpacing: 6 },
});
