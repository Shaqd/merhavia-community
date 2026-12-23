import { idParam, readJsonBody } from '@merhavia/auth';
import { Hono } from 'hono';
import type { EventsEnv } from '../guard';
import { fail } from '../http';
import { copyToSpace, createCommon, listCommon, listOfSpace, updateTemplate } from './service';

// The common templates and each space's own. What each person may do is decided in service.ts.
export const templateRoutes = new Hono<EventsEnv>()
  .get('/templates', async (c) => {
    const result = await listCommon(c.env.DB, c.var.viewer);
    return result.ok ? c.json({ templates: result.data }) : fail(c, result.error);
  })
  .post('/templates', async (c) => {
    const body = await readJsonBody(c.req.raw);
    if (body === null) return fail(c, 'invalid-request');
    const result = await createCommon(c.env.DB, c.var.viewer, body);
    return result.ok ? c.json({ template: result.data }, 201) : fail(c, result.error);
  })
  .patch('/templates/:id', async (c) => {
    const id = idParam(c.req.param('id'));
    const body = await readJsonBody(c.req.raw);
    if (body === null) return fail(c, 'invalid-request');
    if (id === null) return fail(c, 'not-found');
    const result = await updateTemplate(c.env.DB, c.var.viewer, id, body);
    return result.ok ? c.json({ template: result.data }) : fail(c, result.error);
  })
  .get('/spaces/:id/templates', async (c) => {
    const id = idParam(c.req.param('id'));
    if (id === null) return fail(c, 'not-found');
    const result = await listOfSpace(c.env.DB, c.var.viewer, id);
    return result.ok ? c.json(result.data) : fail(c, result.error);
  })
  // Copies the template `from` into the space.
  .post('/spaces/:id/templates', async (c) => {
    const id = idParam(c.req.param('id'));
    const body = await readJsonBody(c.req.raw);
    if (body === null) return fail(c, 'invalid-request');
    if (id === null) return fail(c, 'not-found');
    const result = await copyToSpace(c.env.DB, c.var.viewer, id, body.from);
    return result.ok ? c.json({ template: result.data }, 201) : fail(c, result.error);
  });
