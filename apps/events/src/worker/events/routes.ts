import { idParam, israelDay, readJsonBody } from '@merhavia/auth';
import { Hono, type Context } from 'hono';
import type { EventsEnv } from '../guard';
import { fail } from '../http';
import { createEvent, getEvent, listEvents, listEventsOf, newEventChoices, setStatus, updateEvent } from './service';

const asking = (c: Context<EventsEnv>) => ({ viewer: c.var.viewer, today: israelDay(new Date()) });

// Events, one person's or one space's. What each person may do is decided in service.ts.
export const eventRoutes = new Hono<EventsEnv>()
  .get('/events', async (c) => c.json({ events: await listEvents(c.env.DB, asking(c), false) }))
  .get('/events/past', async (c) => c.json({ events: await listEvents(c.env.DB, asking(c), true) }))
  .get('/events/:id', async (c) => {
    const id = idParam(c.req.param('id'));
    if (id === null) return fail(c, 'not-found');
    const result = await getEvent(c.env.DB, asking(c), id);
    return result.ok ? c.json({ event: result.data }) : fail(c, result.error);
  })
  .patch('/events/:id', async (c) => {
    const id = idParam(c.req.param('id'));
    const body = await readJsonBody(c.req.raw);
    if (body === null) return fail(c, 'invalid-request');
    if (id === null) return fail(c, 'not-found');
    const result = await updateEvent(c.env.DB, asking(c), id, body);
    return result.ok ? c.json({ event: result.data }) : fail(c, result.error);
  })
  .put('/events/:id/status', async (c) => {
    const id = idParam(c.req.param('id'));
    const body = await readJsonBody(c.req.raw);
    if (body === null) return fail(c, 'invalid-request');
    if (id === null) return fail(c, 'not-found');
    const result = await setStatus(c.env.DB, asking(c), id, body.status);
    return result.ok ? c.json({ event: result.data }) : fail(c, result.error);
  })
  .get('/spaces/:id/events', async (c) => {
    const id = idParam(c.req.param('id'));
    if (id === null) return fail(c, 'not-found');
    const result = await listEventsOf(c.env.DB, asking(c), id);
    return result.ok ? c.json(result.data) : fail(c, result.error);
  })
  // What the form for a new event needs before it can open.
  .get('/spaces/:id/new-event', async (c) => {
    const id = idParam(c.req.param('id'));
    if (id === null) return fail(c, 'not-found');
    const result = await newEventChoices(c.env.DB, asking(c), id);
    return result.ok ? c.json(result.data) : fail(c, result.error);
  })
  .post('/spaces/:id/events', async (c) => {
    const id = idParam(c.req.param('id'));
    const body = await readJsonBody(c.req.raw);
    if (body === null) return fail(c, 'invalid-request');
    if (id === null) return fail(c, 'not-found');
    const result = await createEvent(c.env.DB, asking(c), id, body);
    return result.ok ? c.json({ event: result.data }, 201) : fail(c, result.error);
  });
