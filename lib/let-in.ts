/**
 * The profile update for letting someone in, whichever way it happens: an
 * approved member, an approved coach card or claim, an invite link, or a
 * coach let in off the waitlist. Clearing the waitlist alone left coaches
 * "pending" forever, which kept them out of the weekly digest and in the
 * vetting queue. Admin client only: the privilege guard owns both columns.
 */
export const LET_IN = { waitlisted_at: null, vetting_status: "approved" } as const;
