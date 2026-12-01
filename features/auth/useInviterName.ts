// The name of whoever invited the signed-in dancer, for the onboarding welcome.
//
// Reads app_members.invited_by_name — the inviter's display name snapshotted
// when the code was claimed (20260729210000_preserve_inviter_identity.sql).
// The snapshot, not a live profile lookup, because the inviter may since have
// renamed or deleted their account, and because a dancer mid-onboarding can
// read their own app_members row (app_members_select) but not other profiles.
//
// Null for founders and anyone let in without a code: the welcome then simply
// doesn't name anyone. invited_by_email is on the same row and deliberately
// not selected — the inviter's login email is for admins, not the invitee.

import { useQuery } from '@tanstack/react-query';
import { supabase } from '../../lib/supabase';
import { useSession } from './SessionProvider';

export function useInviterName() {
  const { session } = useSession();
  const userId = session?.user.id;

  return useQuery({
    queryKey: ['inviter-name', userId] as const,
    queryFn: async () => {
      const { data, error } = await supabase
        .from('app_members')
        .select('invited_by_name')
        .eq('user_id', userId as string)
        .maybeSingle();
      if (error) throw error;
      return data?.invited_by_name?.trim() || null;
    },
    enabled: !!userId,
    // Never changes once the code is claimed.
    staleTime: Infinity,
  });
}
