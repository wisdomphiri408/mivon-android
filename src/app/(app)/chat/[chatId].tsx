import ChatInput from "@/components/app/ChatInput";
import MarkdownMessage from "@/components/app/MarkdownMessage";
import {
  getChatMessages,
  insertMessage,
  updateMessageContent,
  getChatSummary,
  upsertChatSummary,
} from "@/lib/database";
import { THEME } from "@/lib/theme";
import { useLocalSearchParams } from "expo-router";
import { useSQLiteContext } from "expo-sqlite";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  Alert,
  Keyboard,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  Text,
  View,
} from "react-native";
import { Copy, Check, Volume2, MoreVertical } from "lucide-react-native";
import * as Clipboard from "expo-clipboard";
import * as Speech from "expo-speech";
import { useColorScheme } from "nativewind";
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
  const { colorScheme } = useColorScheme();
  const colors = THEME[colorScheme ?? "light"];

  const [keyboardVisible, setKeyboardVisible] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [loadingHistory, setLoadingHistory] = useState(true);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [speakingId, setSpeakingId] = useState<string | null>(null);

  const scrollRef = useRef<React.ElementRef<typeof ScrollView>>(null);
  const autoStreamTriggeredRef = useRef(false);

  useEffect(() => {
    return () => {
      Speech.stop();
    };
  }, []);

  const scrollToEnd = useCallback(() => {
    scrollRef.current?.scrollToEnd({ animated: true });
  }, []);

  const streamResponse = useCallback(
    async (history: ChatMessage[], lastUserMessageText: string, messageId: string) => {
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

        // Fetch existing conversation summary for the chat
        let summaryText: string | null = null;
        try {
          const summaryRecord = await getChatSummary(db, chatId);
          if (summaryRecord) {
            summaryText = summaryRecord.summary;
          }
        } catch (sumErr) {
          console.error("Failed to get chat summary:", sumErr);
        }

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
            message_id: messageId,
            message: lastUserMessageText,
            history: history.map((m) => ({ id: m.id, role: m.role, content: m.content })),
            summary: summaryText,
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
              case "conversation_summary":
                if (
                  event.chat_id === chatId &&
                  typeof event.summary === "string" &&
                  event.summarized_through_message_id
                ) {
                  try {
                    await upsertChatSummary(db, {
                      chat_id: event.chat_id,
                      summary: event.summary,
                      summarized_through_message_id: event.summarized_through_message_id,
                      summary_token_count: event.summary_token_count ?? 0,
                      source_message_count: event.source_message_count ?? 0,
                    });
                  } catch (summaryErr) {
                    console.error("Failed to upsert chat summary from stream:", summaryErr);
                  }
                }
                break;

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
          streamResponse(priorHistory, lastMsg.content, lastMsg.id);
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
      streamResponse(history, text, userMsgId);
    },
    [chatId, db, messages, sending, streamResponse]
  );

  return (
    <KeyboardAvoidingView className="flex-1 bg-background" behavior="padding">
      <ScrollView
        ref={scrollRef}
        className="flex-1"
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ padding: 10, paddingBottom: 130 }}
        onContentSizeChange={scrollToEnd}
      >
        {messages.map((m) => {
          const isUser = m.role === "user";
          return isUser ? (
            <View
              key={m.id}
              className="mb-4 max-w-[85%] self-end rounded-2xl bg-primary px-4 py-3"
            >
              <Text className="text-primary-foreground text-base mb-1.5">
                {m.content}
              </Text>
              <Pressable
                onPress={async () => {
                  await Clipboard.setStringAsync(m.content);
                  setCopiedId(m.id);
                  setTimeout(() => setCopiedId(null), 2000);
                }}
                style={{ flexDirection: "row", alignItems: "center", alignSelf: "flex-end", gap: 4, marginTop: 4 }}
              >
                {copiedId === m.id ? (
                  <>
                    <Check size={14} color="hsl(0 0% 100%)" />
                    <Text className="text-primary-foreground text-xs">Copied</Text>
                  </>
                ) : (
                  <>
                    <Copy size={14} color="hsl(0 0% 100%)" />
                    <Text className="text-primary-foreground text-xs">Copy</Text>
                  </>
                )}
              </Pressable>
            </View>
          ) : (
            <View key={m.id} className="mb-4 w-full self-start px-2 py-1">
              <MarkdownMessage content={m.content} />
              <View style={{ flexDirection: "row", alignItems: "center", gap: 16, marginTop: 8, paddingLeft: 4 }}>
                <Pressable
                  onPress={async () => {
                    await Clipboard.setStringAsync(m.content);
                    setCopiedId(m.id);
                    setTimeout(() => setCopiedId(null), 2000);
                  }}
                  style={{ flexDirection: "row", alignItems: "center", gap: 4 }}
                >
                  {copiedId === m.id ? (
                    <>
                      <Check size={16} color={colors.mutedForeground} />
                      <Text style={{ color: colors.mutedForeground, fontSize: 13 }}>Copied</Text>
                    </>
                  ) : (
                    <>
                      <Copy size={16} color={colors.mutedForeground} />
                      <Text style={{ color: colors.mutedForeground, fontSize: 13 }}>Copy</Text>
                    </>
                  )}
                </Pressable>

                <Pressable
                  onPress={async () => {
                    if (speakingId === m.id) {
                      Speech.stop();
                      setSpeakingId(null);
                    } else {
                      Speech.stop();
                      setSpeakingId(m.id);
                      Speech.speak(m.content, {
                        onDone: () => setSpeakingId(null),
                        onStopped: () => setSpeakingId(null),
                        onError: () => setSpeakingId(null),
                      });
                    }
                  }}
                  style={{ flexDirection: "row", alignItems: "center", gap: 4 }}
                >
                  <Volume2
                    size={16}
                    color={speakingId === m.id ? colors.primary : colors.mutedForeground}
                  />
                  <Text
                    style={{
                      color: speakingId === m.id ? colors.primary : colors.mutedForeground,
                      fontSize: 13,
                    }}
                  >
                    {speakingId === m.id ? "Speaking..." : "Voice"}
                  </Text>
                </Pressable>

                <Pressable
                  onPress={() => {
                    Alert.alert(
                      "Message Options",
                      "Choose an action for this message",
                      [
                        {
                          text: "Copy Message",
                          onPress: async () => {
                            await Clipboard.setStringAsync(m.content);
                          },
                        },
                        {
                          text: "Read Aloud",
                          onPress: () => {
                            Speech.speak(m.content);
                          },
                        },
                        { text: "Cancel", style: "cancel" },
                      ]
                    );
                  }}
                  style={{ padding: 4 }}
                >
                  <MoreVertical size={16} color={colors.mutedForeground} />
                </Pressable>
              </View>
            </View>
          );
        })}
        {sending &&
          (messages[messages.length - 1]?.role === "user" ||
            messages[messages.length - 1]?.content === "") && (
            <Text className="mb-4 px-2 self-start text-muted-foreground text-base">
              Thinking…
            </Text>
          )}
        {error && (
          <Text className="mb-3 self-start text-red-500">{error}</Text>
        )}
      </ScrollView>
    <View className={`bg-transparent px-4 ${keyboardVisible ? "pb-2 pt-2" : "pb-16"}`}>
      <ChatInput onSend={send} onAdd={() => {}} sending={sending || loadingHistory} />
    </View>
    </KeyboardAvoidingView>
  );
}
