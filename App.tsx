import { SafeAreaProvider } from "react-native-safe-area-context";
import AskScreen from "./src/ui/AskScreen.tsx";

export default function App() {
  return (
    <SafeAreaProvider>
      <AskScreen />
    </SafeAreaProvider>
  );
}
