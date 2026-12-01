// The Season — approved events, each expanding into an inline panel of its
// contests. Tapping a division chip enters (or changes) the caller's entry
// directly; there's no separate join screen. Division pool counts and "am I
// entered" both come from features/events/hooks.ts's per-contest entries
// queries (entries are readable by every authenticated user).
//
// A dancer may enter one contest TWICE, once as a leader and once as a
// follower. The role chips pick which of those two entries the division chips
// and the withdraw button act on; the pool counts show the OPPOSITE role, since
// that is who the chosen role would actually be paired with.
import { useRouter } from 'expo-router';
import { useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { Screen } from '../../../theme/components';
import { useTheme } from '../../../theme/ThemeProvider';
import type { Enums } from '../../../lib/database.types';
import type { ContestRow, EntryForCounts, PoolCounts } from '../../../features/events/api';
import {
  useApprovedEvents,
  useContestsForEvents,
  useEntriesForContests,
  useJoinContest,
  useLeaveContest,
  useMyProfileId,
  usePoolCounts,
  useUpdateEntryDivision,
} from '../../../features/events/hooks';
import { formatDateRangeShort, formatEventDateBlock } from '../../../features/events/format';
import { useErrorModalFor } from '../../../features/shared/ErrorModal';

const DIVISION_LABELS: Record<Enums<'division'>, string> = {
  novice: 'Novice',
  amateur: 'Amateur',
  advanced: 'Advanced',
  open: 'Open',
};

type DanceRole = Enums<'dance_role'>;
const ROLES: DanceRole[] = ['leader', 'follower'];
const ROLE_LABELS: Record<DanceRole, string> = { leader: 'Lead', follower: 'Follow' };
const otherRole = (r: DanceRole): DanceRole => (r === 'leader' ? 'follower' : 'leader');

export default function EventsScreen() {
  const router = useRouter();
  const { colors, fonts, fs, radii } = useTheme();

  const eventsQuery = useApprovedEvents();
  const loadError = useErrorModalFor(eventsQuery.error, "Couldn't load events.", { reload: true });
  const events = useMemo(() => eventsQuery.data ?? [], [eventsQuery.data]);
  const eventIds = useMemo(() => events.map((e) => e.id), [events]);

  const contestsResults = useContestsForEvents(eventIds);
  const contestsByEvent = useMemo(() => {
    const map = new Map<string, ContestRow[]>();
    eventIds.forEach((id, i) => map.set(id, contestsResults[i]?.data ?? []));
    return map;
  }, [eventIds, contestsResults]);

  const allContestIds = useMemo(
    () => Array.from(contestsByEvent.values()).flatMap((list) => list.map((c) => c.id)),
    [contestsByEvent]
  );

  const entriesResults = useEntriesForContests(allContestIds);
  const entriesByContest = useMemo(() => {
    const map = new Map<string, EntryForCounts[]>();
    allContestIds.forEach((id, i) => map.set(id, entriesResults[i]?.data ?? []));
    return map;
  }, [allContestIds, entriesResults]);

  const { data: profileId } = useMyProfileId();

  const [openEventId, setOpenEventId] = useState<string | null>(null);
  const [confirmingContestId, setConfirmingContestId] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  // Which role's entry the chips act on, per contest. Unset means "whichever
  // one they already hold, else lead" — resolved by roleFor() below so a dancer
  // with a single follower entry doesn't open on an empty leader tab.
  const [roleByContest, setRoleByContest] = useState<Record<string, DanceRole>>({});

  const joinMutation = useJoinContest();
  const updateDivisionMutation = useUpdateEntryDivision();
  const leaveMutation = useLeaveContest();

  /** Every entry the caller holds in a contest — 0, 1, or 2 (one per role). */
  function myEntries(contestId: string): EntryForCounts[] {
    if (!profileId) return [];
    return entriesByContest.get(contestId)?.filter((e) => e.profile_id === profileId) ?? [];
  }

  function roleFor(contestId: string): DanceRole {
    const explicit = roleByContest[contestId];
    if (explicit) return explicit;
    const held = myEntries(contestId);
    return held.length === 1 ? held[0].role : 'leader';
  }

  function myEntry(contestId: string, role: DanceRole) {
    return myEntries(contestId).find((e) => e.role === role);
  }

  // Pool counts come from the server so they match what the Floor will deal —
  // the caller themselves, everyone they've already swiped and everyone they've
  // already paired with are all excluded, none of which is visible from here.
  // Only the expanded event's contests are asked for; the rest aren't drawing a
  // number.
  const openContests = openEventId ? (contestsByEvent.get(openEventId) ?? []) : [];
  const poolPairs = openContests.map((c) => ({ contestId: c.id, role: roleFor(c.id) }));
  const poolResults = usePoolCounts(poolPairs);
  const poolByContest = new Map<string, PoolCounts>(
    poolPairs.map((p, i) => [p.contestId, poolResults[i]?.data ?? {}])
  );

  async function handleRefresh() {
    setRefreshing(true);
    await Promise.all([
      eventsQuery.refetch(),
      ...contestsResults.map((r) => r.refetch()),
      ...entriesResults.map((r) => r.refetch()),
      ...poolResults.map((r) => r.refetch()),
    ]);
    setRefreshing(false);
  }

  function handleChipPress(contestId: string, division: Enums<'division'>) {
    if (!profileId) return;
    const role = roleFor(contestId);
    const existing = myEntry(contestId, role);
    if (existing) {
      if (existing.division === division) return;
      updateDivisionMutation.mutate({ entryId: existing.id, contestId, division });
    } else {
      joinMutation.mutate({ profileId, contestId, division, role });
    }
  }

  function handleWithdraw(contestId: string) {
    const existing = myEntry(contestId, roleFor(contestId));
    if (!existing) return;
    leaveMutation.mutate({ entryId: existing.id, contestId });
    setConfirmingContestId(null);
  }

  if (eventsQuery.isLoading) {
    return (
      <Screen style={styles.centered}>
        <ActivityIndicator color={colors.brass} />
      </Screen>
    );
  }

  if (eventsQuery.isError) {
    return (
      <Screen style={styles.centered}>
        <Text style={{ fontFamily: fonts.body, fontSize: fs(14), color: colors.red, textAlign: 'center' }}>
          {loadError ?? "Couldn't load events."}
        </Text>
      </Screen>
    );
  }

  return (
    <Screen style={styles.screen}>
      <ScrollView
        contentContainerStyle={styles.content}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={handleRefresh} tintColor={colors.brass} />
        }
      >
        <View style={styles.headerRow}>
          <View style={styles.headerTextCol}>
            <Text style={{ fontFamily: fonts.display, fontSize: fs(25), letterSpacing: 1.2, color: colors.ink }}>
              The Season
            </Text>
            <Text style={{ fontFamily: fonts.body, fontSize: fs(14), color: colors.ink2, marginTop: 5 }}>
              Register for a contest to start pairing up.
            </Text>
            <View style={styles.deco}>
              <View style={[styles.decoRule, { backgroundColor: colors.cardLine }]} />
              <View style={[styles.diamond, { backgroundColor: colors.brass }]} />
              <View style={[styles.diamond, { borderWidth: 1, borderColor: colors.cardLine }]} />
              <View style={[styles.decoRule, { backgroundColor: colors.cardLine }]} />
            </View>
          </View>
          <Pressable
            onPress={() => router.push('/events/suggest')}
            style={[styles.suggestButton, { borderColor: colors.line, borderRadius: radii.pill }]}
          >
            <Text
              style={{
                fontFamily: fonts.condensedSemi,
                fontSize: fs(12.5),
                letterSpacing: 1.8,
                textTransform: 'uppercase',
                color: colors.brass,
              }}
            >
              Suggest an event
            </Text>
          </Pressable>
        </View>

        {events.length === 0 ? (
          <Text style={{ fontFamily: fonts.body, fontSize: fs(14), color: colors.ink2 }}>
            No upcoming events yet.
          </Text>
        ) : (
          <View style={styles.list}>
            {events.map((event) => {
              const contests = contestsByEvent.get(event.id) ?? [];
              const mine = contests.filter((c) => myEntries(c.id).length > 0).length;
              const open = openEventId === event.id;
              const dateBlock = formatEventDateBlock(event.start_date);
              const range = formatDateRangeShort(event.start_date, event.end_date);

              return (
                <View
                  key={event.id}
                  style={[
                    styles.card,
                    {
                      backgroundColor: colors.surface,
                      borderRadius: 20,
                      borderWidth: 1,
                      borderColor: open ? colors.brass : colors.line,
                    },
                    open ? styles.cardExpandedShadow : null,
                  ]}
                >
                  <View style={styles.cardTop}>
                    <View style={[styles.dateBlock, { backgroundColor: colors.likeBg }]}>
                      <Text
                        style={{
                          fontFamily: fonts.condensedSemi,
                          fontSize: fs(11.5),
                          letterSpacing: 2,
                          textTransform: 'uppercase',
                          color: colors.brass,
                        }}
                      >
                        {dateBlock.mon}
                      </Text>
                      <Text style={{ fontFamily: fonts.deco, fontSize: fs(33), lineHeight: fs(33), color: colors.ink }}>
                        {dateBlock.day}
                      </Text>
                      <Text style={{ fontFamily: fonts.mono, fontSize: fs(8.5), letterSpacing: 1, color: colors.ink2 }}>
                        {dateBlock.year}
                      </Text>
                    </View>

                    <View style={styles.cardBody}>
                      <View style={styles.nameStatusRow}>
                        <Text
                          style={{ fontFamily: fonts.serif, fontSize: fs(22), color: colors.ink, flexShrink: 1 }}
                        >
                          {event.name}
                        </Text>
                        <Text
                          style={{
                            fontFamily: fonts.mono,
                            fontSize: fs(9),
                            letterSpacing: 1.4,
                            textTransform: 'uppercase',
                            color: mine ? colors.brass : colors.ink2,
                          }}
                        >
                          {mine ? `Entered · ${mine} contest${mine === 1 ? '' : 's'}` : 'Not entered'}
                        </Text>
                      </View>
                      <Text
                        style={{
                          fontFamily: fonts.condensed,
                          fontSize: fs(13),
                          letterSpacing: 0.8,
                          textTransform: 'uppercase',
                          color: colors.ink2,
                        }}
                      >
                        {event.location} · {range}
                      </Text>
                      <View style={styles.toggleRow}>
                        <Pressable
                          onPress={() => setOpenEventId(open ? null : event.id)}
                          style={[
                            styles.togglePill,
                            {
                              borderRadius: radii.pill,
                              borderWidth: 1,
                              borderColor: open ? colors.brass : colors.line,
                              backgroundColor: open ? colors.likeBg : 'transparent',
                            },
                          ]}
                        >
                          <Text
                            style={{
                              fontFamily: fonts.condensedSemi,
                              fontSize: fs(12),
                              letterSpacing: 1.4,
                              textTransform: 'uppercase',
                              color: open ? colors.brass : colors.ink2,
                            }}
                          >
                            {open ? 'Hide contests' : mine ? 'Manage entry' : 'Enter a contest'}
                          </Text>
                        </Pressable>
                      </View>
                    </View>
                  </View>

                  {open ? (
                    <View style={styles.panel}>
                      {contests.length === 0 ? (
                        <Text style={{ fontFamily: fonts.body, fontSize: fs(13), color: colors.ink2 }}>
                          No contests listed yet.
                        </Text>
                      ) : (
                        contests.map((contest, i) => {
                          const role = roleFor(contest.id);
                          const entry = myEntry(contest.id, role);
                          const div = entry?.division;
                          // Who this role would actually be dealt: opposite role
                          // only, minus the caller and anyone already swiped or
                          // paired with. Server-computed, so this number and the
                          // Floor's stub count can't drift apart.
                          const pool = poolByContest.get(contest.id) ?? {};
                          const poolCount = div
                            ? (pool[div] ?? 0)
                            : contest.divisions.reduce((n, d) => n + (pool[d] ?? 0), 0);
                          const partnerWord = otherRole(role) === 'leader' ? 'leads' : 'follows';
                          const poolLine = div
                            ? poolCount
                              ? `${poolCount} ${partnerWord} in ${div}`
                              : `no ${partnerWord} in ${div} yet — you're early`
                            : poolCount
                              ? `${poolCount} ${partnerWord} across divisions`
                              : `no ${partnerWord} yet`;

                          return (
                            <View
                              key={contest.id}
                              style={[
                                styles.contestRow,
                                { borderTopColor: colors.line, borderTopWidth: i === 0 ? 0 : 1 },
                              ]}
                            >
                              <View style={styles.contestHeaderRow}>
                                <Text
                                  style={{
                                    fontFamily: fonts.condensedSemi,
                                    fontSize: fs(14),
                                    letterSpacing: 1.4,
                                    textTransform: 'uppercase',
                                    color: colors.ink,
                                  }}
                                >
                                  {contest.name}
                                </Text>
                                <Text
                                  style={{
                                    fontFamily: fonts.mono,
                                    fontSize: fs(8.5),
                                    letterSpacing: 1.4,
                                    textTransform: 'uppercase',
                                    color: colors.ink2,
                                  }}
                                >
                                  {poolLine}
                                </Text>
                              </View>

                              <View style={styles.divisionRow}>
                                <Text
                                  style={{
                                    fontFamily: fonts.mono,
                                    fontSize: fs(8.5),
                                    letterSpacing: 1.6,
                                    textTransform: 'uppercase',
                                    color: colors.ink2,
                                    marginRight: 2,
                                  }}
                                >
                                  Dancing as
                                </Text>
                                {ROLES.map((r) => {
                                  const selected = role === r;
                                  const held = !!myEntry(contest.id, r);
                                  return (
                                    <Pressable
                                      key={r}
                                      onPress={() =>
                                        setRoleByContest((prev) => ({ ...prev, [contest.id]: r }))
                                      }
                                      accessibilityRole="button"
                                      accessibilityState={{ selected }}
                                      style={[
                                        styles.chip,
                                        {
                                          borderRadius: radii.pill,
                                          borderWidth: 1,
                                          borderColor: selected ? colors.brass : colors.line,
                                          backgroundColor: selected ? colors.brass : 'transparent',
                                        },
                                      ]}
                                    >
                                      <Text
                                        style={{
                                          fontFamily: fonts.condensedSemi,
                                          fontSize: fs(11.5),
                                          letterSpacing: 1.2,
                                          textTransform: 'uppercase',
                                          color: selected ? colors.bg : colors.ink2,
                                        }}
                                      >
                                        {ROLE_LABELS[r]}
                                      </Text>
                                      {/* A dot marks a role already entered, so
                                          both entries are visible at a glance. */}
                                      {held ? (
                                        <View
                                          style={[
                                            styles.heldDot,
                                            { backgroundColor: selected ? colors.bg : colors.brass },
                                          ]}
                                        />
                                      ) : null}
                                    </Pressable>
                                  );
                                })}
                              </View>

                              <View style={styles.divisionRow}>
                                <Text
                                  style={{
                                    fontFamily: fonts.mono,
                                    fontSize: fs(8.5),
                                    letterSpacing: 1.6,
                                    textTransform: 'uppercase',
                                    color: colors.ink2,
                                    marginRight: 2,
                                  }}
                                >
                                  Division
                                </Text>
                                {contest.divisions.map((d) => {
                                  const selected = div === d;
                                  const count = pool[d] ?? 0;
                                  const textColor = selected ? colors.bg : div ? colors.ink : colors.ink2;
                                  return (
                                    <Pressable
                                      key={d}
                                      onPress={() => handleChipPress(contest.id, d)}
                                      style={[
                                        styles.chip,
                                        {
                                          borderRadius: radii.pill,
                                          borderWidth: 1,
                                          borderColor: selected ? colors.brass : colors.line,
                                          backgroundColor: selected ? colors.brass : 'transparent',
                                        },
                                      ]}
                                    >
                                      <Text
                                        style={{
                                          fontFamily: fonts.condensedSemi,
                                          fontSize: fs(11.5),
                                          letterSpacing: 1.2,
                                          textTransform: 'uppercase',
                                          color: textColor,
                                        }}
                                      >
                                        {DIVISION_LABELS[d]}
                                      </Text>
                                      <Text
                                        style={{
                                          fontFamily: fonts.condensedSemi,
                                          fontSize: fs(11.5),
                                          marginLeft: 7,
                                          opacity: 0.62,
                                          color: textColor,
                                        }}
                                      >
                                        {count}
                                      </Text>
                                    </Pressable>
                                  );
                                })}
                              </View>

                              {entry ? (
                                confirmingContestId === contest.id ? (
                                  <View style={styles.confirmRow}>
                                    <Text style={{ fontFamily: fonts.body, fontSize: fs(13), color: colors.ink }}>
                                      Withdraw? Pairings from this contest dissolve on both dance cards.
                                    </Text>
                                    <Pressable
                                      onPress={() => handleWithdraw(contest.id)}
                                      style={[
                                        styles.confirmPill,
                                        { backgroundColor: colors.red, borderRadius: radii.pill },
                                      ]}
                                    >
                                      <Text
                                        style={{
                                          fontFamily: fonts.condensedSemi,
                                          fontSize: fs(12),
                                          letterSpacing: 1.4,
                                          textTransform: 'uppercase',
                                          color: colors.bg,
                                        }}
                                      >
                                        Confirm
                                      </Text>
                                    </Pressable>
                                    <Pressable onPress={() => setConfirmingContestId(null)}>
                                      <Text
                                        style={{
                                          fontFamily: fonts.condensedSemi,
                                          fontSize: fs(12),
                                          letterSpacing: 1.4,
                                          textTransform: 'uppercase',
                                          color: colors.ink2,
                                        }}
                                      >
                                        Cancel
                                      </Text>
                                    </Pressable>
                                  </View>
                                ) : (
                                  <View style={styles.actionsRow}>
                                    <Pressable
                                      // Carry the entry, not just the route: the
                                      // Floor otherwise falls back to the oldest
                                      // entry, which for a dancer entered at both
                                      // roles is the wrong deck.
                                      onPress={() =>
                                        router.push({
                                          pathname: '/swipe',
                                          params: { entry: entry.id },
                                        })
                                      }
                                      style={[
                                        styles.actionPill,
                                        { backgroundColor: colors.brass, borderRadius: radii.pill },
                                      ]}
                                    >
                                      <Text
                                        style={{
                                          fontFamily: fonts.condensedSemi,
                                          fontSize: fs(12),
                                          letterSpacing: 1.4,
                                          textTransform: 'uppercase',
                                          color: colors.bg,
                                        }}
                                      >
                                        Find a partner
                                      </Text>
                                    </Pressable>
                                    <Pressable
                                      onPress={() => setConfirmingContestId(contest.id)}
                                      style={[
                                        styles.actionPillOutline,
                                        { borderColor: colors.line, borderRadius: radii.pill },
                                      ]}
                                    >
                                      <Text
                                        style={{
                                          fontFamily: fonts.condensedSemi,
                                          fontSize: fs(12),
                                          letterSpacing: 1.4,
                                          textTransform: 'uppercase',
                                          color: colors.ink2,
                                        }}
                                      >
                                        Withdraw
                                      </Text>
                                    </Pressable>
                                  </View>
                                )
                              ) : (
                                <Text
                                  style={{
                                    fontFamily: fonts.body,
                                    fontSize: fs(13),
                                    lineHeight: fs(19),
                                    color: colors.ink2,
                                  }}
                                >
                                  Pick a division to enter — that opens the floor for this contest.
                                </Text>
                              )}
                            </View>
                          );
                        })
                      )}
                    </View>
                  ) : null}
                </View>
              );
            })}
          </View>
        )}
      </ScrollView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  screen: {
    padding: 0,
  },
  centered: {
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
  },
  content: {
    padding: 16,
    paddingBottom: 40,
    gap: 22,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
    gap: 16,
    flexWrap: 'wrap',
  },
  headerTextCol: {
    flexShrink: 1,
  },
  deco: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
    marginTop: 13,
    width: 220,
  },
  decoRule: {
    flex: 1,
    height: 1,
  },
  diamond: {
    width: 5,
    height: 5,
    transform: [{ rotate: '45deg' }],
  },
  suggestButton: {
    paddingVertical: 11,
    paddingHorizontal: 18,
    borderWidth: 1,
  },
  list: {
    gap: 14,
  },
  card: {
    overflow: 'hidden',
  },
  cardExpandedShadow: {
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.25,
    shadowRadius: 20,
    elevation: 6,
  },
  cardTop: {
    flexDirection: 'row',
  },
  dateBlock: {
    width: 82,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
    paddingVertical: 16,
  },
  cardBody: {
    flex: 1,
    minWidth: 0,
    padding: 16,
    paddingLeft: 18,
    gap: 10,
  },
  nameStatusRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'space-between',
    gap: 12,
    flexWrap: 'wrap',
  },
  toggleRow: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
  },
  togglePill: {
    paddingVertical: 8,
    paddingHorizontal: 15,
  },
  panel: {
    paddingHorizontal: 18,
    paddingBottom: 16,
  },
  contestRow: {
    paddingVertical: 14,
    gap: 10,
  },
  contestHeaderRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'space-between',
    gap: 12,
    flexWrap: 'wrap',
  },
  divisionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    flexWrap: 'wrap',
  },
  chip: {
    flexDirection: 'row',
    alignItems: 'baseline',
    paddingVertical: 5,
    paddingHorizontal: 12,
  },
  // alignSelf overrides the chip's baseline alignment — a bare View has no text
  // baseline, so it would otherwise sit on the row's bottom edge.
  heldDot: {
    alignSelf: 'center',
    width: 5,
    height: 5,
    borderRadius: 3,
    marginLeft: 6,
  },
  actionsRow: {
    flexDirection: 'row',
    gap: 9,
    flexWrap: 'wrap',
  },
  actionPill: {
    paddingVertical: 9,
    paddingHorizontal: 16,
  },
  actionPillOutline: {
    paddingVertical: 9,
    paddingHorizontal: 14,
    borderWidth: 1,
  },
  confirmRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
    flexWrap: 'wrap',
  },
  confirmPill: {
    paddingVertical: 9,
    paddingHorizontal: 16,
  },
});
