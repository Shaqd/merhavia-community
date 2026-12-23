import { idParam, readJsonBody } from '@merhavia/auth';
import { Hono } from 'hono';
import type { EventsEnv } from '../guard';
import { fail } from '../http';
import { createSpace, getSpace, listPeople, listSpaces, renameSpace, setRole } from './service';

// Event spaces and their guest lists. What each person may do is decided in service.ts.
export const spaceRoutes = new Hono<EventsEnv>()
  .get('/', async (c) => c.json({ spaces: await listSpaces(c.env.DB, c.var.viewer) }))
  .post('/', async (c) => {
    const body = await readJsonBody(c.req.raw);
    if (body === null) return fail(c, 'invalid-request');
    const result = await createSpace(c.env.DB, c.var.viewer, body.name);
    return result.ok ? c.json({ space: result.data }, 201) : fail(c, result.error);
  })
  .get('/:id', async (c) => {
    const id = idParam(c.req.param('id'));
    if (id === null) return fail(c, 'not-found');
    const result = await getSpace(c.env.DB, c.var.viewer, id);
    return result.ok ? c.json({ space: result.data }) : fail(c, result.error);
  })
  .patch('/:id', async (c) => {
    const id = idParam(c.req.param('id'));
    const body = await readJsonBody(c.req.raw);
    if (body === null) return fail(c, 'invalid-request');
    if (id === null) return fail(c, 'not-found');
    const result = await renameSpace(c.env.DB, c.var.viewer, id, body.name);
    return result.ok ? c.json({ space: result.data }) : fail(c, result.error);
  })
  .get('/:id/people', async (c) => {
    const id = idParam(c.req.param('id'));
    if (id === null) return fail(c, 'not-found');
    const result = await listPeople(c.env.DB, c.var.viewer, id);
    return result.ok ? c.json({ people: result.data }) : fail(c, result.error);
  })
  .put('/:id/people/:userId', async (c) => {
    const id = idParam(c.req.param('id'));
    const userId = idParam(c.req.param('userId'));
    const body = await readJsonBody(c.req.raw);
    if (body === null) return fail(c, 'invalid-request');
    if (id === null || userId === null) return fail(c, 'not-found');
    const result = await setRole(c.env.DB, c.var.viewer, id, userId, body.role);
    return result.ok ? c.json({ person: result.data }) : fail(c, result.error);
  });
