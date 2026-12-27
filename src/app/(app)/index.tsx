import ChatInput from "@/components/app/ChatInput";
import { useEffect, useState } from "react";
import {
  Keyboard,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  View,
} from "react-native";

const BACKEND_URL = process.env.EXPO_PUBLIC_BACKEND_URL;

export default function Home() {
  const [keyboardVisible, setKeyboardVisible] = useState(false);

  useEffect(() => {
    const showEvent =
      Platform.OS === "ios" ? "keyboardWillShow" : "keyboardDidShow";
    const hideEvent =
      Platform.OS === "ios" ? "keyboardWillHide" : "keyboardDidHide";

    const showSub = Keyboard.addListener(showEvent, () => setKeyboardVisible(true));
    const hideSub = Keyboard.addListener(hideEvent, () => setKeyboardVisible(false));

    testBackend();

    return () => {
      showSub.remove();
      hideSub.remove();
    };
  }, []);

  async function testBackend() {
  try {
    const response = await fetch(`${BACKEND_URL}/health`);

    if (!response.ok) {
      throw new Error(`HTTP error: ${response.status}`);
    }

    const data = await response.json();
    console.log(data);
  } catch (error) {
    console.error("Backend connection failed:", error);
  }
}

  return (
    <KeyboardAvoidingView className="flex-1 bg-background" behavior="padding">
      <ScrollView className="flex-1" keyboardShouldPersistTaps="handled">
        {/* Chat messages */}
      </ScrollView>

      <View
        className={`px-4 ${
          keyboardVisible ? "p-3" : "p-16"
        }`}
      >
        <ChatInput />
      </View>
    </KeyboardAvoidingView>
  );
}