import { israelMoment } from '@merhavia/auth';
import type { SpaceEvent } from '../../shared/events';

const HOURS = 3; // an event has no end, and a calendar needs one

/**
 * The event as a calendar file (iCalendar, RFC 5545): a whole day while its time isn't set. `address` is the event's
 * page, which has everything else.
 */
export function calendarFile({ id, day, time, settings }: SpaceEvent, address: string, now: Date): string {
  const { title, location } = settings;
  const from = time === null ? null : israelMoment(day, time);
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//merhavia-community//events//HE',
    'BEGIN:VEVENT',
    // The same for every download, so that adding an event again updates it.
    `UID:event-${id}@${new URL(address).hostname}`,
    `DTSTAMP:${utc(now)}`,
    from ? `DTSTART:${utc(from)}` : `DTSTART;VALUE=DATE:${day.replaceAll('-', '')}`,
    `DURATION:${from ? `PT${HOURS}H` : 'P1D'}`,
    `SUMMARY:${escaped(title)}`,
    ...(location === '' ? [] : [`LOCATION:${escaped(location)}`]),
    `DESCRIPTION:${escaped(address)}`,
    `URL:${address}`,
    'END:VEVENT',
    'END:VCALENDAR',
  ];
  return lines.map((line) => `${line}\r\n`).join('');
}

/** 20270115T163000Z */
const utc = (date: Date) => `${date.toISOString().slice(0, 19).replace(/[-:]/g, '')}Z`;

const escaped = (text: string) => text.replace(/[\\;,]/g, '\\$&');
