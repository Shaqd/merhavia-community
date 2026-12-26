// What an event is, for the Worker and the pages alike (docs/DESIGN.md §6).

import type { EventType, Settings } from './settings';

/** Only its organizers see a draft. Closed and cancelled events are over, and can be reopened. */
export type EventStatus = 'draft' | 'open' | 'closed' | 'cancelled';

/** What each status can change to. An open event goes back to a draft only to undo "Publish". */
export const STATUS_CHANGES: Record<EventStatus, readonly EventStatus[]> = {
  draft: ['open', 'cancelled'],
  open: ['draft', 'closed', 'cancelled'],
  closed: ['open'],
  cancelled: ['open'],
};

/** Days are dates in Israel (2027-01-15) and the time is in Israel too (18:30). */
export type EventDates = { day: string; time: string | null; registerBy: string | null };

/** An event as one person sees it. */
export type SpaceEvent = EventDates & {
  id: number;
  space: { id: number; name: string };
  type: EventType;
  status: EventStatus;
  settings: Settings;
  /** Closed, cancelled, or from the day after its day. Worked out for each answer, never saved. */
  isPast: boolean;
  canManage: boolean;
};

/** What a new event starts from: one of the space's templates, a common one, or an earlier event. */
export type EventSource = { template: number } | { event: number };
