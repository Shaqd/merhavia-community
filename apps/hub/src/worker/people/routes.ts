import { Hono } from 'hono';
import type { Deps } from '../app';
import { requireHubAdmin, type AdminEnv } from '../guard';
import { fail, readJsonBody } from '../http';
import { createPerson, listPeople, newLinkFor, updatePerson } from './service';

// The admin's people pages (hub admins only). Every write requires a JSON body, as in http.ts.
export function peopleRoutes(deps: Deps) {
  return new Hono<AdminEnv>()
    .use('/admin/*', requireHubAdmin(deps.now))
    .get('/admin/people', async (c) => c.json({ people: await listPeople(c.env.DB) }))
    .post('/admin/people', async (c) => {
      const body = await readJsonBody(c);
      if (body === null) return fail(c, { error: 'invalid-request' });
      const result = await createPerson(c.env.DB, c.var.admin, body, deps.now());
      return result.ok ? c.json({ person: result.person, link: result.link }, 201) : fail(c, result);
    })
    .patch('/admin/people/:id', async (c) => {
      const id = personId(c.req.param('id'));
      const body = await readJsonBody(c);
      if (body === null) return fail(c, { error: 'invalid-request' });
      if (id === null) return fail(c, { error: 'not-found' });
      const result = await updatePerson(c.env.DB, c.var.admin, id, body);
      return result.ok ? c.json({ person: result.person }) : fail(c, result);
    })
    .post('/admin/people/:id/link', async (c) => {
      const id = personId(c.req.param('id'));
      if ((await readJsonBody(c)) === null) return fail(c, { error: 'invalid-request' });
      if (id === null) return fail(c, { error: 'not-found' });
      const result = await newLinkFor(c.env.DB, c.var.admin, id, deps.now());
      return result.ok ? c.json({ link: result.link }, 201) : fail(c, result);
    });
}

function personId(param: string): number | null {
  return /^[1-9]\d{0,9}$/.test(param) ? Number(param) : null;
}
