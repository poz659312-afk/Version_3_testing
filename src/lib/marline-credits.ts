import { createAdminClient } from "@/lib/supabase/admin";
import {
  DAILY_AI_CREDITS,
  MARLINE_MIN_CREDITS_PER_MESSAGE,
} from "@/lib/marline-credit-policy";

export interface MarlineCreditConsumption {
  ok: boolean;
  remaining: number;
  cost: number;
  reason?: "insufficient" | "unavailable";
}

export async function consumeMarlineMessageCredits(
  authId: string,
  cost = MARLINE_MIN_CREDITS_PER_MESSAGE
): Promise<MarlineCreditConsumption> {
  const supabaseAdmin = createAdminClient();

  for (let attempt = 0; attempt < 3; attempt += 1) {
    const { data: userRecord, error: selectError } = await supabaseAdmin
      .from("chameleons")
      .select("ai_credits")
      .eq("auth_id", authId)
      .single();

    if (selectError) {
      console.warn("[Marline Credits] Failed to read ai_credits:", selectError);
      return { ok: false, remaining: 0, cost, reason: "unavailable" };
    }

    const storedCredits = userRecord?.ai_credits;
    const rawCredits =
      storedCredits === null || storedCredits === undefined
        ? DAILY_AI_CREDITS
        : Number(storedCredits);
    const credits = Number.isFinite(rawCredits)
      ? Math.max(0, Math.floor(rawCredits))
      : 0;

    if (credits < cost) {
      return { ok: false, remaining: credits, cost, reason: "insufficient" };
    }

    const nextCredits = credits - cost;
    let updateQuery = supabaseAdmin
      .from("chameleons")
      .update({ ai_credits: nextCredits })
      .eq("auth_id", authId);

    updateQuery =
      storedCredits === null || storedCredits === undefined
        ? updateQuery.is("ai_credits", null)
        : updateQuery.eq("ai_credits", credits);

    const { data: updatedRecords, error: updateError } = await updateQuery.select(
      "ai_credits"
    );

    if (updateError) {
      console.warn("[Marline Credits] Failed to update ai_credits:", updateError);
      return { ok: false, remaining: credits, cost, reason: "unavailable" };
    }

    if (Array.isArray(updatedRecords) && updatedRecords.length > 0) {
      return { ok: true, remaining: nextCredits, cost };
    }
  }

  return { ok: false, remaining: 0, cost, reason: "unavailable" };
}
