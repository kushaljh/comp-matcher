// The app's navigation destinations — the single source for their labels.
//
// This is deliberately NOT under app/: every file there becomes a route. It is
// read by app/(tabs)/_layout.tsx (the wide left rail AND the narrow tab bar)
// and by features/tour (step titles), so a renamed tab can't leave the tour
// still describing the old name.

export const NAV = [
  { name: 'swipe', href: '/swipe', label: 'The Floor' },
  { name: 'events', href: '/events', label: 'The Season' },
  { name: 'matches', href: '/matches', label: 'Dance Card' },
  { name: 'profile', href: '/profile', label: 'Your Card' },
  { name: 'settings', href: '/settings', label: 'Settings' },
  { name: 'feedback', href: '/feedback', label: 'Feedback' },
] as const;

/** The admin-only last destination — 07 in the rail's numbering. */
export const ADMIN_NAV = { name: 'admin', href: '/admin', label: 'Admin' } as const;

export type NavItem = { name: string; href: string; label: string };

/** Label for a destination by its route name. */
export function navLabel(name: (typeof NAV)[number]['name'] | typeof ADMIN_NAV.name): string {
  return [...NAV, ADMIN_NAV].find((n) => n.name === name)!.label;
}
