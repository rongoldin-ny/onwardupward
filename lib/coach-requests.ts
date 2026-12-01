import { supabaseAdmin } from "./supabase/server";

export type CoachRequest = {
  id: string;
  message: string;
  createdAt: string;
  member: {
    id: string;
    name: string | null;
    photo_url: string | null;
    role_type: string | null;
    career_stage: string | null;
  };
};

/**
 * The requests members sent a listing through the platform, newest first.
 * Read with the admin client (the table has no RLS policies), so callers must
 * only pass a listing the signed-in user owns.
 */
export async function getCoachRequests(coachId: string, limit = 20): Promise<CoachRequest[]> {
  const admin = supabaseAdmin();
  const { data } = await admin
    .from("coach_requests")
    .select("id, message, created_at, member_id")
    .eq("coach_id", coachId)
    .order("created_at", { ascending: false })
    .limit(limit);
  const rows = (data ?? []) as { id: string; message: string; created_at: string; member_id: string }[];
  if (rows.length === 0) return [];

  const { data: people } = await admin
    .from("profiles")
    .select("id, name, photo_url, role_type, career_stage")
    .in("id", [...new Set(rows.map((r) => r.member_id))]);
  const byId = new Map(((people ?? []) as CoachRequest["member"][]).map((p) => [p.id, p]));

  return rows.flatMap((r) => {
    const member = byId.get(r.member_id);
    return member ? [{ id: r.id, message: r.message, createdAt: r.created_at, member }] : [];
  });
}
