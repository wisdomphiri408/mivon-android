import React, { useCallback, useMemo } from "react";
import { Linking, Pressable, Text, View } from "react-native";
import {
  EnrichedMarkdownText,
  type MarkdownRenderers,
  type MarkdownStyle,
} from "react-native-enriched-markdown";
import { useRouter, type Href } from "expo-router";
import { ArrowLeft, ArrowRight, Brain } from "lucide-react-native";
import { useColorScheme } from "nativewind";
import { THEME } from "@/lib/theme";

export default function MarkdownMessage({
  content,
  streaming = false,
}: {
  content: string;
  streaming?: boolean;
}) {
  const router = useRouter();
  const { colorScheme } = useColorScheme();
  const colors = THEME[colorScheme ?? "light"];

  // 1. Link handling
  const openLink = useCallback(
    (url: string) => {
      if (url.startsWith("/app/practice/")) {
        router.push(url.replace("/app", "") as Href);
      } else {
        Linking.openURL(url);
      }
    },
    [router]
  );

  // 2. Styles
  const markdownStyle = useMemo<MarkdownStyle>(() => {
    const text = { color: colors.foreground };
    const main = colors.foreground;
    const soft = colors.mutedForeground;
    const callout = { color: soft };

    return {
      paragraph: { ...text, fontSize: 16, lineHeight: 28, marginBottom: 12 },
      h1: { ...text, fontSize: 24, fontWeight: "600", marginTop: 24, marginBottom: 16 },
      h2: { ...text, fontSize: 20, fontWeight: "600", marginTop: 24, marginBottom: 12 },
      h3: { ...text, fontSize: 18, fontWeight: "600", marginTop: 20, marginBottom: 8 },
      list: {
        ...text,
        fontSize: 16,
        lineHeight: 28,
        itemSpacing: 4,
        bulletColor: soft,
        markerColor: soft,
      },
      taskList: {
        checkedColor: soft,
        borderColor: soft,
        checkmarkColor: colors.card,
        checkedTextColor: main,
      },
      blockquote: {
        color: soft,
        borderColor: colors.border,
        borderWidth: 2,
        backgroundColor: "transparent",
        // Callouts such as > [!NOTE] and > [!WARNING]
        admonitions: {
          note: callout,
          tip: callout,
          important: callout,
          warning: callout,
          caution: callout,
        },
      },
      strong: { color: main },
      link: { color: main, underline: true },
      // Inline code
      code: {
        color: main,
        backgroundColor: colors.card,
        borderColor: colors.border,
      },
      // Code blocks
        codeBlock: {
          color: colors.foreground,
          backgroundColor: colors.card,
          borderColor: colors.border,
          borderRadius: 12,
          borderWidth: 1,
          padding: 14,
          fontSize: 13,
          lineHeight: 21,
          syntaxColors: {
            keyword: "#C084FC",
            string: "#86B99A",
            number: "#D6A76C",
            constant: "#D6A76C",
            comment: colors.mutedForeground,
            function: "#82A9D8",
            type: "#D6A76C",
            property: "#82A9D8",
            tag: "#86B99A",
            attribute: "#D6A76C",
          },
        },
        table: {
          ...text,
          fontSize: 14,
          borderWidth: 1,
          borderRadius: 12,
          cellPaddingHorizontal: 16,
          cellPaddingVertical: 12,
          headerBackgroundColor: colors.muted,
          headerTextColor: colors.foreground,
          rowOddBackgroundColor: colors.card,
          rowEvenBackgroundColor: colors.card,
          borderColor: colors.border,
        },
      thematicBreak: { color: colors.border },
      math: { color: main, backgroundColor: "transparent" },
      inlineMath: { color: main },
    };
  }, [colors]);

  // 3. Practice links become cards
  const renderers = useMemo<MarkdownRenderers>(
    () => ({
      link: ({ url, label }) => {
        if (!url.startsWith("/app/practice/")) return undefined;

        const isBackLink = url.includes("#question-");

        if (isBackLink) {
          return (
            <Pressable
              onPress={() => openLink(url)}
              style={{
                flexDirection: "row",
                alignItems: "center",
                alignSelf: "flex-start",
                gap: 8,
                paddingHorizontal: 12,
                paddingVertical: 6,
                borderRadius: 999,
                borderWidth: 1,
                borderColor: colors.border,
                backgroundColor: colors.card,
              }}
            >
              <ArrowLeft size={16} color={colors.foreground} />
              <Text style={{ color: colors.foreground, fontSize: 14, fontWeight: "500" }}>
                {label}
              </Text>
            </Pressable>
          );
        }

        return (
          <Pressable
            onPress={() => openLink(url)}
            style={{
              flexDirection: "row",
              alignItems: "center",
              gap: 12,
              padding: 12,
              borderRadius: 16,
              borderWidth: 1,
              borderColor: colors.border,
              backgroundColor: colors.card,
            }}
          >
            <View
              style={{
                width: 40,
                height: 40,
                borderRadius: 12,
                alignItems: "center",
                justifyContent: "center",
                backgroundColor: colors.muted,
              }}
            >
              <Brain size={20} color={colors.foreground} />
            </View>

            <View style={{ flex: 1 }}>
              <Text style={{ color: colors.foreground, fontWeight: "500" }}>
                Practice session
              </Text>
              <Text style={{ color: colors.mutedForeground, fontSize: 14 }}>
                Test your understanding
              </Text>
            </View>

            <ArrowRight size={16} color={colors.foreground} />
          </Pressable>
        );
      },
    }),
    [colors, openLink]
  );

  return (
    <EnrichedMarkdownText
      flavor="github"
      enableCodeBlockWrapToggle={false}
      markdown={content}
      markdownStyle={markdownStyle}
      renderers={renderers}
      onLinkPress={({ url }) => openLink(url)}
    />
  );
}