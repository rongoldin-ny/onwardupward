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

/**
 * A coach who said no: their listing comes off the site and their invite link
 * stops working. "rejected" keeps it out of the directory and the claim flow;
 * a fresh token voids the link already sent. Undo puts the listing back as
 * unclaimed with a new link to send.
 */
export async function setDeclined(coachId: string, declined: boolean): Promise<void> {
  await requireVetter();
  const admin = supabaseAdmin();
  await admin
    .from("coaches")
    .update({ status: declined ? "rejected" : "unclaimed" })
    .eq("id", coachId)
    .is("profile_id", null)
    .in("status", declined ? ["unclaimed"] : ["rejected"]);
  const fresh = crypto.randomUUID().replace(/-/g, "") + crypto.randomUUID().replace(/-/g, "");
  await admin
    .from("coach_invites")
    .upsert({ coach_id: coachId, token: fresh, invited_at: declined ? undefined : null }, { onConflict: "coach_id" });
  revalidatePath("/admin/coaches");
  revalidatePath("/coaches");
  revalidatePath(`/coaches/${coachId}`);
}
