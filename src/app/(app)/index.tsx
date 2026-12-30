import ChatInput from "@/components/app/ChatInput";
import { useAuth } from "@/context/AuthContext";
import { createChat, insertMessage } from "@/lib/database";
import { router } from "expo-router";
import { useSQLiteContext } from "expo-sqlite";
import { useCallback, useEffect, useState } from "react";
import {
  Keyboard,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  Text,
  View,
} from "react-native";
import { supabase } from "../../../lib/supabase";

function generateUUID() {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === "x" ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

export default function NewChatScreen() {
  const [keyboardVisible, setKeyboardVisible] = useState(false);
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const db = useSQLiteContext();
  const { session } = useAuth();

  useEffect(() => {
    const showEvent =
      Platform.OS === "ios" ? "keyboardWillShow" : "keyboardDidShow";
    const hideEvent =
      Platform.OS === "ios" ? "keyboardWillHide" : "keyboardDidHide";

    const showSub = Keyboard.addListener(showEvent, () =>
      setKeyboardVisible(true)
    );
    const hideSub = Keyboard.addListener(hideEvent, () =>
      setKeyboardVisible(false)
    );

    return () => {
      showSub.remove();
      hideSub.remove();
    };
  }, []);

  const handleStartChat = useCallback(
    async (text: string) => {
      if (creating) return;
      setCreating(true);
      setError(null);

      try {
        let userId = session?.user?.id;
        if (!userId) {
          const { data } = await supabase.auth.getSession();
          userId = data.session?.user?.id;
        }

        if (!userId) {
          throw new Error("You are not authenticated");
        }

        const chatId = generateUUID();
        const userMsgId = generateUUID();
        const title = text.trim().slice(0, 40);

        await createChat(db, { id: chatId, userId, title });
        await insertMessage(db, {
          id: userMsgId,
          chatId,
          role: "user",
          content: text.trim(),
        });

        router.push({
          pathname: "/chat/[chatId]",
          params: { chatId, autoStream: "true" },
        });
      } catch (e: any) {
        console.error("Failed to start chat:", e);
        setError(e?.message ?? "Failed to create chat");
        setCreating(false);
      }
    },
    [creating, db, session]
  );

  return (
    <KeyboardAvoidingView className="flex-1 bg-background" behavior="padding">
      <ScrollView
        className="flex-1"
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{
          padding: 24,
          flexGrow: 1,
          justifyContent: "center",
          alignItems: "center",
        }}
      >
        <Text className="mb-2 text-center text-3xl font-semibold text-foreground">
          What can I help with today?
        </Text>
        <Text className="mb-6 text-center text-base text-muted-foreground">
          Ask any question or start a conversation.
        </Text>
        {error && (
          <Text className="mb-4 text-center text-sm text-red-500">{error}</Text>
        )}
      </ScrollView>

    <View
      className="bg-transparent px-4"
      style={{ paddingBottom: keyboardVisible ? 12 : 64 }}
    >
        <ChatInput onSend={handleStartChat} onAdd={() => {}} sending={creating} />
      </View>
    </KeyboardAvoidingView>
  );
}
