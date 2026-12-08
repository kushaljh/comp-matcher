// The tour's content. Step titles for real destinations come from the shared
// nav (features/navigation/nav.ts) so they can never drift from the rail and
// tab bar labels. Keep each step to a title, a sentence or two, and a picture.

import type { ImageSourcePropType } from 'react-native';
import { navLabel } from '../navigation/nav';

export type TourStep = {
  key: string;
  title: string;
  body: string;
  image: ImageSourcePropType;
  /** Pixel size of the bundled screenshot: gives the picture its aspect ratio without a runtime lookup (react-native-web has no Image.resolveAssetSource). */
  imageSize: { width: number; height: number };
  imageAlt: string;
  adminOnly?: boolean;
};

export const TOUR_STEPS: TourStep[] = [
  {
    key: 'welcome',
    title: 'Welcome to Dance Matchr',
    body:
      'An invite-only partner registry for the swing and balboa competition circuit. Get around with the bar along the bottom, or the list on the left when your screen is wide.',
    image: require('../../assets/tour/welcome.jpg'),
    imageSize: { width: 780, height: 482 },
    imageAlt: 'The bottom tab bar listing The Floor, The Season, Dance Card, Your Card, Settings and Feedback.',
  },
  {
    key: 'events',
    title: navLabel('events'),
    body:
      'Find the events coming up and join a contest as a lead or a follow in your division. Missing an event? Tap Suggest an event.',
    image: require('../../assets/tour/season.jpg'),
    imageSize: { width: 780, height: 940 },
    imageAlt: 'An event expanded to show its contests, with Lead and Follow chips and division chips.',
  },
  {
    key: 'swipe',
    title: navLabel('swipe'),
    body:
      'Pick one of your contest entries, then like or pass the dancers looking for your role. Tap the middle of a card to see the full card.',
    image: require('../../assets/tour/floor.jpg'),
    imageSize: { width: 780, height: 1336 },
    imageAlt: 'A dancer card on the floor with pass and like buttons underneath.',
  },
  {
    key: 'matches',
    title: navLabel('matches'),
    body: 'When you like each other, the match lands here. Open one to see their contact details.',
    image: require('../../assets/tour/dance-card.jpg'),
    imageSize: { width: 780, height: 920 },
    imageAlt: 'A list of matches grouped by event.',
  },
  {
    key: 'profile',
    title: navLabel('profile'),
    body:
      'Your photo, bio, contacts, extra photos and clips. This is what your partners see, so keep it up to date.',
    image: require('../../assets/tour/your-card.jpg'),
    imageSize: { width: 780, height: 860 },
    imageAlt: 'The profile editor with a photo, bio and contact fields.',
  },
  {
    key: 'settings',
    title: `${navLabel('settings')} & ${navLabel('feedback')}`,
    body:
      'Settings sets the theme and text size, and is where you share your invites if you have any. Feedback sends a note straight to the admins.',
    image: require('../../assets/tour/settings.jpg'),
    imageSize: { width: 780, height: 990 },
    imageAlt: 'The settings screen with appearance and text size options.',
  },
  {
    key: 'admin',
    title: navLabel('admin'),
    body:
      'Only admins see this. Moderate events, dancers, invites and feedback, and check the log of who did what.',
    image: require('../../assets/tour/admin.jpg'),
    imageSize: { width: 780, height: 1070 },
    imageAlt: 'The admin landing page with counts and links to events, dancers, invites, feedback and the log.',
    adminOnly: true,
  },
];

export function tourStepsFor(isAdmin: boolean): TourStep[] {
  return TOUR_STEPS.filter((s) => isAdmin || !s.adminOnly);
}
