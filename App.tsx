import { View } from "react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";
import AskScreen from "./src/ui/AskScreen.tsx";
import LaunchSplash from "./src/ui/parts/LaunchSplash.tsx";

export default function App() {
  return (
    <SafeAreaProvider>
      <View style={{ flex: 1, backgroundColor: "#0B1026" }}>
        <AskScreen />
        <LaunchSplash />
      </View>
    </SafeAreaProvider>
  );
}
