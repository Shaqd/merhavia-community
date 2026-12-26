import { idParam, readJsonBody } from '@merhavia/auth';
import { Hono } from 'hono';
import type { EventsEnv } from '../guard';
import { asking, fail } from '../http';
import { cancel, getDetails, register } from './service';

// An event with who is coming to it. What each person may do is decided in service.ts. Every answer is the whole
// event as its page shows it, so that the page is up to date after each change.
export const registrationRoutes = new Hono<EventsEnv>()
  .get('/events/:id', async (c) => {
    const id = idParam(c.req.param('id'));
    if (id === null) return fail(c, 'not-found');
    const result = await getDetails(c.env.DB, asking(c), id);
    return result.ok ? c.json(result.data) : fail(c, result.error);
  })
  .put('/events/:id/registrations/:userId', async (c) => {
    const id = idParam(c.req.param('id'));
    const userId = idParam(c.req.param('userId'));
    const body = await readJsonBody(c.req.raw);
    if (body === null) return fail(c, 'invalid-request');
    if (id === null || userId === null) return fail(c, 'not-found');
    const result = await register(c.env.DB, asking(c), id, userId, body);
    return result.ok ? c.json(result.data) : fail(c, result.error);
  })
  .delete('/events/:id/registrations/:userId', async (c) => {
    const id = idParam(c.req.param('id'));
    const userId = idParam(c.req.param('userId'));
    if (id === null || userId === null) return fail(c, 'not-found');
    const result = await cancel(c.env.DB, asking(c), id, userId);
    return result.ok ? c.json(result.data) : fail(c, result.error);
  });
