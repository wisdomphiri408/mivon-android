import ChatInput from "@/components/app/ChatInput";
import { getChatMessages, insertMessage, updateMessageContent } from "@/lib/database";
import { useLocalSearchParams } from "expo-router";
import { useSQLiteContext } from "expo-sqlite";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  Keyboard,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  Text,
  View,
} from "react-native";
import { supabase } from "../../../../lib/supabase";

const BACKEND_URL = process.env.EXPO_PUBLIC_BACKEND_URL;

type Role = "user" | "assistant";
type ChatMessage = { id: string; role: Role; content: string };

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

export default function ChatScreen() {
  const { chatId, autoStream } = useLocalSearchParams<{
    chatId: string;
    autoStream?: string;
  }>();

  const db = useSQLiteContext();

  const [keyboardVisible, setKeyboardVisible] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [loadingHistory, setLoadingHistory] = useState(true);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const scrollRef = useRef<React.ElementRef<typeof ScrollView>>(null);
  const autoStreamTriggeredRef = useRef(false);

  const scrollToEnd = useCallback(() => {
    scrollRef.current?.scrollToEnd({ animated: true });
  }, []);

  const streamResponse = useCallback(
    async (history: ChatMessage[], lastUserMessageText: string) => {
      setSending(true);
      setError(null);

      const assistantId = generateUUID();
      let assistantText = "";

      const upsertAssistant = (content: string) => {
        setMessages((m) => {
          const last = m[m.length - 1];
          if (last?.id === assistantId) {
            return [...m.slice(0, -1), { ...last, content }];
          }
          return [...m, { id: assistantId, role: "assistant", content }];
        });
      };

      try {
        const {
          data: { session },
          error: authError,
        } = await supabase.auth.getSession();

        if (authError) throw authError;
        if (!session) throw new Error("You are not authenticated");

        const token = session.access_token;

        // Persist initial assistant message shell in SQLite
        await insertMessage(db, {
          id: assistantId,
          chatId,
          role: "assistant",
          content: "",
        });

        const { fetch: expoFetch } = await import("expo/fetch");

        const res = await expoFetch(`${BACKEND_URL}/chat`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`,
            "Accept-Encoding": "gzip",
          },
          body: JSON.stringify({
            chat_id: chatId,
            message: lastUserMessageText,
            history: history.map((m) => ({ role: m.role, content: m.content })),
          }),
        });

        if (!res.ok) {
          const body = await res.text().catch(() => "");
          throw new Error(`HTTP ${res.status}: ${body.slice(0, 200)}`);
        }
        if (!res.body) {
          throw new Error("Response has no streaming body");
        }

        const reader = res.body.getReader();
        const decoder = new TextDecoder();
        let buffer = "";

        while (true) {
          const { value, done } = await reader.read();
          if (done) break;

          buffer += decoder.decode(value, { stream: true });

          let nl: number;
          while ((nl = buffer.indexOf("\n")) !== -1) {
            const line = buffer.slice(0, nl).trim();
            buffer = buffer.slice(nl + 1);
            if (!line) continue;

            let event: any;
            try {
              event = JSON.parse(line);
            } catch {
              continue;
            }

            switch (event.type) {
              case "assistant_chunk":
                assistantText += event.content;
                upsertAssistant(assistantText);
                break;

              case "assistant":
                assistantText = event.content;
                upsertAssistant(assistantText);
                break;

              case "status":
                break;

              case "done":
                break;
            }
          }
        }

        // Update SQLite with the completed assistant response
        await updateMessageContent(db, assistantId, assistantText);
      } catch (e: any) {
        console.error("CHAT ERROR:", e);
        setError(e instanceof Error ? e.message : String(e));
      } finally {
        setSending(false);
        scrollToEnd();
      }
    },
    [chatId, db, scrollToEnd]
  );

  // Load chat messages from SQLite on mount or when chatId changes
  useEffect(() => {
    let cancelled = false;

    async function loadMessages() {
      if (!chatId) return;
      try {
        setLoadingHistory(true);
        const history = await getChatMessages(db, chatId);
        if (cancelled) return;

        const formatted: ChatMessage[] = history
          .filter((m) => m.role === "user" || m.role === "assistant")
          .map((m) => ({
            id: m.id,
            role: m.role as Role,
            content: m.content,
          }));

        setMessages(formatted);

        // Auto-stream response if redirected from New Chat screen
        if (
          autoStream === "true" &&
          !autoStreamTriggeredRef.current &&
          formatted.length > 0 &&
          formatted[formatted.length - 1].role === "user"
        ) {
          autoStreamTriggeredRef.current = true;
          const lastMsg = formatted[formatted.length - 1];
          const priorHistory = formatted.slice(0, -1);
          streamResponse(priorHistory, lastMsg.content);
        }
      } catch (err) {
        console.error("Failed to load chat history:", err);
      } finally {
        if (!cancelled) {
          setLoadingHistory(false);
        }
      }
    }

    loadMessages();

    return () => {
      cancelled = true;
    };
  }, [autoStream, chatId, db, streamResponse]);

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

  const send = useCallback(
    async (text: string) => {
      if (sending || !chatId) return;

      const history = messages;
      const userMsgId = generateUUID();

      const userMsg: ChatMessage = {
        id: userMsgId,
        role: "user",
        content: text,
      };

      // Optimistically insert user message in SQLite & React state
      try {
        await insertMessage(db, {
          id: userMsgId,
          chatId,
          role: "user",
          content: text,
        });
      } catch (err) {
        console.error("Failed to save user message in SQLite:", err);
      }

      setMessages((m) => [...m, userMsg]);
      streamResponse(history, text);
    },
    [chatId, db, messages, sending, streamResponse]
  );

  return (
    <KeyboardAvoidingView className="flex-1 bg-background" behavior="padding">
      <ScrollView
        ref={scrollRef}
        className="flex-1"
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ padding: 16 }}
        onContentSizeChange={scrollToEnd}
      >
        {messages.map((m) => (
          <View
            key={m.id}
            className={`mb-3 max-w-[85%] rounded-2xl px-4 py-2 ${
              m.role === "user" ? "self-end bg-primary" : "self-start bg-muted"
            }`}
          >
            <Text
              className={
                m.role === "user"
                  ? "text-primary-foreground"
                  : "text-foreground"
              }
            >
              {m.content}
            </Text>
          </View>
        ))}
        {sending &&
          (messages[messages.length - 1]?.role === "user" ||
            messages[messages.length - 1]?.content === "") && (
            <Text className="mb-3 self-start text-muted-foreground">
              Thinking…
            </Text>
          )}
        {error && (
          <Text className="mb-3 self-start text-red-500">{error}</Text>
        )}
      </ScrollView>

      <View className={`px-4 ${keyboardVisible ? "p-3" : "p-16"}`}>
        <ChatInput onSend={send} onAdd={() => {}} sending={sending || loadingHistory} />
      </View>
    </KeyboardAvoidingView>
  );
}
