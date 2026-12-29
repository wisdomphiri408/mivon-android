
import {
	GraduationCap,
	Image as ImageIcon,
	Library,
	MessageSquarePlus,
	X
} from "lucide-react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import {
	Animated,
	Pressable,
	ScrollView,
	Text,
	View,
} from "react-native";
import { useCallback, useEffect, useState } from "react";
import Logo from "../shared/Logo";
import { SidebarPlan } from './SidebarPlan';
import { router } from "expo-router";
import { useSQLiteContext } from "expo-sqlite";
import { useAuth } from "@/context/AuthContext";
import { DBChat, getChats } from "@/lib/database";
import { supabase } from "../../../lib/supabase";

type SideBarProps = {
  visible: boolean;
  onClose?: () => void;
  onNewChat?: () => void;
  onOpenImages?: () => void;
  onOpenLibrary?: () => void;
  onStartPractice?: () => void;
  onUpgrade?: () => void;
};

const DRAWER_WIDTH = 288;

export function SideBar({
  visible,
  onClose,
  onNewChat,
  onOpenImages,
  onOpenLibrary,
  onStartPractice,
  onUpgrade,
}: SideBarProps) {
	const insets = useSafeAreaInsets();
  const [animationProgress] = useState(() => new Animated.Value(0));
  const [recentChats, setRecentChats] = useState<DBChat[]>([]);

  const db = useSQLiteContext();
  const { session } = useAuth();

  useEffect(() => {
    if (!visible) return;
    let isMounted = true;

    async function fetchChats() {
      try {
        let userId = session?.user?.id;
        if (!userId) {
          const { data } = await supabase.auth.getSession();
          userId = data.session?.user?.id;
        }
        if (userId) {
          const chats = await getChats(db, userId);
          if (isMounted) {
            setRecentChats(chats);
          }
        }
      } catch (err) {
        console.error("Failed to load recent chats:", err);
      }
    }

    fetchChats();

    return () => {
      isMounted = false;
    };
  }, [db, session, visible]);

  useEffect(() => {
    const animation = Animated.timing(animationProgress, {
      toValue: visible ? 1 : 0,
      duration: visible ? 260 : 200,
      useNativeDriver: true,
    });

    animation.start();
    return () => animation.stop();
  }, [animationProgress, visible]);

  const closeAfterAction = (action?: () => void) => () => {
    onClose?.();
    action?.();
  };

  return (
    <View
      pointerEvents={visible ? "auto" : "none"}
      accessibilityElementsHidden={!visible}
      importantForAccessibility={visible ? "yes" : "no-hide-descendants"}
      className="absolute inset-0 z-50"
    >
      <Animated.View
        pointerEvents="none"
        className="absolute inset-0 bg-black"
        style={{
          opacity: animationProgress.interpolate({
            inputRange: [0, 1],
            outputRange: [0, 0.45],
          }),
        }}
      />
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Close navigation menu"
        className="absolute inset-0"
        onPress={onClose}
      />
      <Animated.View
        className="absolute left-0 top-0 bg-card"
        style={{
          bottom: insets.bottom,
          width: DRAWER_WIDTH,
          transform: [
            {
              translateX: animationProgress.interpolate({
                inputRange: [0, 1],
                outputRange: [-DRAWER_WIDTH, 0],
              }),
            },
          ],
        }}
      >

      {/* Top */}
      <View className="h-24 flex-row items-center justify-between px-5 pt-8">
        <Logo size={25} textSize={25} />

        <Pressable
          onPress={closeAfterAction()}
          accessibilityRole="button"
          accessibilityLabel="Close menu"
          className="h-9 w-9 items-center justify-center rounded-full active:bg-muted"
          hitSlop={4}
        >
          <X size={20} color="gray" strokeWidth={1.8} />
        </Pressable>
      </View>

      {/* Main content */}
      <ScrollView
        className="flex-1"
        contentContainerClassName="px-3 pb-4"
        showsVerticalScrollIndicator={false}
      >
        {/* Navigation */}
        <View className="gap-1">
          <NavItem
            icon={<MessageSquarePlus size={19} color="gray" />}
            label="New Chat"
            onPress={closeAfterAction(() => {
              if (onNewChat) {
                onNewChat();
              } else {
                router.push("/");
              }
            })}
          />

          <NavItem
            icon={<ImageIcon size={19} color="gray" />}
            label="Images"
            onPress={closeAfterAction(onOpenImages)}
          />

          <NavItem
            icon={<Library size={19} color="gray" />}
            label="Library"
            onPress={closeAfterAction(onOpenLibrary)}
          />
        </View>

        {/* Practice */}
        <Pressable
          onPress={closeAfterAction(onStartPractice)}
          className="mt-7 flex-row items-center justify-between rounded-xl bg-muted/60 px-3 py-3 active:opacity-70"
        >
          <View className="flex-row items-center gap-2">
            <GraduationCap size={19} color="gray" />
            <Text className="text-sm font-medium text-foreground">
              Practice
            </Text>
          </View>

          <Text className="text-xs text-muted-foreground">
            7 remaining
          </Text>
        </Pressable>

        {/* Recent chats */}
        <View className="mt-8">
          <Text className="mb-3 px-3 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
            Recents
          </Text>

          <View className="gap-1">
            {recentChats.length === 0 ? (
              <Text className="px-3 text-xs text-muted-foreground">
                No recent chats yet
              </Text>
            ) : (
              recentChats.map((chat) => (
                <Pressable
                  key={chat.id}
                  onPress={closeAfterAction(() => {
                    router.push(`/chat/${chat.id}`);
                  })}
                  className="flex-row items-center gap-3 rounded-lg px-3 py-3 active:bg-muted"
                >
                  <Text
                    numberOfLines={1}
                    className="flex-1 text-sm text-foreground"
                  >
                    {chat.title || "Untitled Chat"}
                  </Text>
                </Pressable>
              ))
            )}
          </View>
        </View>
      </ScrollView>

      {/* Bottom - plan */}
       <SidebarPlan
         onUpgrade={onUpgrade}
         closeAfterAction={closeAfterAction}
       />
      </Animated.View>
    </View>
  );
}

function NavItem({
  icon,
  label,
  onPress,
}: {
  icon: React.ReactNode;
  label: string;
  onPress?: () => void;
}) {
  return (
    <Pressable
      onPress={onPress}
      className="flex-row items-center gap-3 rounded-xl px-3 py-3 active:bg-muted"
    >
      {icon}
      <Text className="text-sm font-medium text-foreground">
        {label}
      </Text>
    </Pressable>
  );
}
