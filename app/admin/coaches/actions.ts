"use server";

import { revalidatePath } from "next/cache";
import { supabaseAdmin } from "@/lib/supabase/server";
import { requireVetter } from "@/lib/vetting";

/** Record (or undo) that this coach has been sent their invite link. */
export async function setInvited(coachId: string, invited: boolean): Promise<void> {
  await requireVetter();
  await supabaseAdmin()
    .from("coach_invites")
    .upsert({ coach_id: coachId, invited_at: invited ? new Date().toISOString() : null });
  revalidatePath("/admin/coaches");
}
