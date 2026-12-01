import Link from "next/link";
import { Avatar, Card } from "@/components/ui";
import type { CoachRequest } from "@/lib/coach-requests";
import { labelForCareerStage, labelForRoleType } from "@/lib/taxonomy";

/**
 * Messages members sent through the platform, on the coach home. Each one also
 * arrived by email, where replying goes straight back to the member.
 */
export default function CoachRequests({ requests }: { requests: CoachRequest[] }) {
  if (requests.length === 0) {
    return (
      <Card className="p-5 text-[13px] leading-[1.5] text-secondary">
        No messages yet. When a member writes to you through onward/upward, it shows up here and
        in your email.
      </Card>
    );
  }

  return (
    <div className="space-y-3">
      {requests.map(({ id, message, createdAt, member }) => (
        <Card key={id} className="p-4">
          <Link href={`/p/${member.id}`} className="flex items-center gap-3.5">
            <Avatar id={member.id} src={member.photo_url} size={40} />
            <div className="min-w-0 flex-1">
              <p className="truncate text-[15px] font-bold text-cream">{member.name ?? "A member"}</p>
              <p className="mt-0.5 truncate text-[12.5px] text-secondary">
                {[member.role_type && labelForRoleType(member.role_type), labelForCareerStage(member.career_stage)]
                  .filter(Boolean)
                  .join(" · ")}
              </p>
            </div>
            <span className="shrink-0 text-[11.5px] text-muted">
              {new Date(createdAt).toLocaleDateString("en-US", { month: "short", day: "numeric" })}
            </span>
          </Link>
          <p className="mt-3 line-clamp-4 text-[14px] leading-[1.55] whitespace-pre-line text-body-2">
            {message}
          </p>
        </Card>
      ))}
      <p className="px-1 text-[12px] text-muted">Reply from the email we sent you, and it goes straight to them.</p>
    </div>
  );
}
