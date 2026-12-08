// Whether this dancer has seen the first-run tour, and a way for Settings to
// ask for it again.
//
// "Seen" lives in AsyncStorage (the same store ThemeProvider uses), keyed per
// account so a second person signing in on a shared browser still gets their
// own first run. Three states, not two: `loading` must NOT be treated as
// "unseen", or every returning user would see the tour flash while storage is
// read. And if storage throws we resolve to `seen` — a broken store must never
// trap anyone behind a tour that can't be dismissed for good.

import AsyncStorage from '@react-native-async-storage/async-storage';
import { useCallback, useEffect, useState, useSyncExternalStore } from 'react';

export type TourSeen = 'loading' | 'unseen' | 'seen';

export const tourSeenKey = (userId: string) => `dancematchr.tour.seen.${userId}`;

export function useTourSeen(userId: string | undefined): { seen: TourSeen; markSeen: () => void } {
  const [state, setState] = useState<{ userId: string | undefined; seen: TourSeen }>({
    userId,
    seen: 'loading',
  });

  useEffect(() => {
    if (!userId) {
      setState({ userId, seen: 'loading' });
      return;
    }
    let cancelled = false;
    setState({ userId, seen: 'loading' });
    AsyncStorage.getItem(tourSeenKey(userId))
      .then((value) => {
        if (!cancelled) setState({ userId, seen: value ? 'seen' : 'unseen' });
      })
      .catch(() => {
        if (!cancelled) setState({ userId, seen: 'seen' });
      });
    return () => {
      cancelled = true;
    };
  }, [userId]);

  const markSeen = useCallback(() => {
    if (!userId) return;
    setState({ userId, seen: 'seen' });
    AsyncStorage.setItem(tourSeenKey(userId), '1').catch(() => {});
  }, [userId]);

  // A render for a new user id must not report the previous user's answer.
  return { seen: state.userId === userId ? state.seen : 'loading', markSeen };
}

// --- Replay -----------------------------------------------------------------
// A tiny module-level flag: Settings sets it, TourModal (mounted in the tabs
// layout) reads it. Module state rather than context because the two live in
// different subtrees and nothing else needs to know.

let replayRequested = false;
const listeners = new Set<() => void>();

function setReplay(value: boolean) {
  if (replayRequested === value) return;
  replayRequested = value;
  listeners.forEach((l) => l());
}

export function requestTour() {
  setReplay(true);
}

export function clearTourRequest() {
  setReplay(false);
}

export function useTourRequested(): boolean {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    () => replayRequested,
    () => false
  );
}
