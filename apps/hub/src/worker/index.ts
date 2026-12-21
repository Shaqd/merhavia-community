import { createApp } from './app';
import { authSecret } from './config';
import { mailerFor } from './mail';

export default createApp({
  mailer: mailerFor,
  authSecret,
  now: () => new Date(),
});
