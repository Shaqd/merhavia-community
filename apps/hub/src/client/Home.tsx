import { APPS, isSystemAdmin, roleIn, type AppId } from '@merhavia/auth';
import { Badge, commonTexts, Empty, HEADING, HINT, Page, PageLink, PANEL, PANEL_LINK, PRIMARY } from '@merhavia/ui';
import { texts } from '../shared/texts';
import type { User } from './api';
import { formatPhone } from './ui';

// Every app but this one.
const OTHER_APPS = (Object.keys(APPS) as AppId[]).filter((app) => app !== 'hub');

export function Home({ user }: { user: User }) {
  const apps = OTHER_APPS.filter((app) => roleIn(user, app) !== null);

  return (
    <Page title={texts.account.title}>
      <div className={`${PANEL} flex flex-col items-start gap-1 p-4`}>
        <p className="font-semibold">
          <bdi>{user.displayName}</bdi>
        </p>
        <p className={HINT}>
          <bdi>{formatPhone(user.phone)}</bdi> · <bdi>{user.email}</bdi>
        </p>
        {isSystemAdmin(user) && <Badge tone="strong">{texts.account.systemAdmin}</Badge>}
      </div>

      <div className="flex flex-col gap-2">
        <h2 className={HEADING}>{texts.account.yourApps}</h2>
        {apps.length === 0 ? (
          <Empty text={texts.account.noApps} />
        ) : (
          <ul className="flex flex-col gap-2">
            {apps.map((app) => (
              <li key={app}>
                {/* A plain link, as it is another app. */}
                <a href={APPS[app].path} className={PANEL_LINK}>
                  <span className="font-medium">{commonTexts.apps[app]}</span>
                  {roleIn(user, app) === 'admin' && <Badge tone="quiet">{texts.account.admin}</Badge>}
                </a>
              </li>
            ))}
          </ul>
        )}
      </div>

      {isSystemAdmin(user) && (
        <PageLink to="/admin" className={`${PRIMARY} self-start`}>
          {texts.account.managePeople}
        </PageLink>
      )}
    </Page>
  );
}
