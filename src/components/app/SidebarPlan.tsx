
import { useEffect, useState } from "react";
import {
  ActivityIndicator,
  Pressable,
  Text,
  View,
} from "react-native";

import { supabase } from "../../../lib/supabase";

type SidebarPlanProps = {
  onUpgrade?: () => void;
  closeAfterAction: (callback?: () => void) => () => void;
};

export function SidebarPlan({
  onUpgrade,
  closeAfterAction,
}: SidebarPlanProps) {
  const [purchasedCredits, setPurchasedCredits] = useState(0);
  const [freeCreditsRemaining, setFreeCreditsRemaining] = useState(20);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);

  useEffect(() => {
    let cancelled = false;

    async function fetchCredits() {
      try {
        setLoading(true);
        setError(false);

        // Get the authenticated user
        const {
          data: { user },
          error: authError,
        } = await supabase.auth.getUser();

        if (authError) throw authError;
        if (!user) throw new Error("User not authenticated");

        // Get today's date in Malawi
        const today = new Intl.DateTimeFormat("en-CA", {
          timeZone: "Africa/Blantyre",
          year: "numeric",
          month: "2-digit",
          day: "2-digit",
        }).format(new Date());

        // Read both balances
      const [walletResult, usageResult] = await Promise.all([
        supabase
          .from("credit_wallets")
          .select("balance")
          .eq("user_id", user.id)
          .maybeSingle(),

        supabase
          .from("daily_usage")
          .select("credits_granted, credits_used")
          .eq("user_id", user.id)
          .eq("usage_date", today)
          .maybeSingle(),
      ]);

      if (walletResult.error) throw walletResult.error;
      if (usageResult.error) throw usageResult.error;

      if (cancelled) return;

      setPurchasedCredits(walletResult.data?.balance ?? 0);

        const usage = usageResult.data;

        setFreeCreditsRemaining(
          usage
            ? usage.credits_granted - usage.credits_used
            : 20
        );
      } catch (err) {
        console.error("Failed to fetch credits:", err);

        if (!cancelled) {
          setError(true);
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    }

    fetchCredits();

    return () => {
      cancelled = true;
    };
  }, []);

  const hasPurchasedCredits = purchasedCredits > 0;

  return (
    <View className="border-t border-border p-4">
      <Text className="text-sm font-medium text-foreground">
        {hasPurchasedCredits ? "Purchased Credits" : "Free Plan"}
      </Text>

      <View className="flex-row items-center justify-between">
        {loading ? (
          <ActivityIndicator size="small" />
        ) : (
          <Text className="text-xs text-muted-foreground">
            {error
              ? "Credits unavailable"
              : hasPurchasedCredits
                ? `${purchasedCredits} credits remaining`
                : `${freeCreditsRemaining} credits left today`}
          </Text>
        )}

        <Pressable
          onPress={closeAfterAction(onUpgrade)}
          className="rounded-full border border-border px-3 py-1.5 active:bg-muted"
        >
          <Text className="text-xs font-medium text-foreground">
            {hasPurchasedCredits ? "Top up" : "Upgrade"}
          </Text>
        </Pressable>
      </View>
    </View>
  );
}
