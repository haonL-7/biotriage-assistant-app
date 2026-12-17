import { View } from "react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { useFonts } from "expo-font";
import { useEffect } from "react";
import { getCorpusIndexAsync } from "./src/data/corpus.ts";
import AskScreen from "./src/ui/AskScreen.tsx";
import LaunchSplash from "./src/ui/parts/LaunchSplash.tsx";

export default function App() {
  const [loaded, err] = useFonts({
    "Inter-Regular": require("./assets/fonts/Inter-Regular.ttf"),
    "Inter-Medium": require("./assets/fonts/Inter-Medium.ttf"),
    "Inter-SemiBold": require("./assets/fonts/Inter-SemiBold.ttf"),
    "Inter-Bold": require("./assets/fonts/Inter-Bold.ttf"),
  });
  useEffect(() => { if (loaded || err) void getCorpusIndexAsync(); }, [loaded, err]);
  return (
    <SafeAreaProvider>
      <View style={{ flex: 1, backgroundColor: "#0B1026" }}>
        {loaded || err ? <AskScreen /> : null}
        <LaunchSplash />
      </View>
    </SafeAreaProvider>
  );
}
