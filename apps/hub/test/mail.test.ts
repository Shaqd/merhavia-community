import { afterEach, describe, expect, it, vi } from 'vitest';
import { MailUnavailableError, resendMailer } from '../src/worker/mail';

const EMAIL = { to: 'dana@example.com', subject: 'הקוד שלכם: 123456', text: 'הקוד הוא 123456.\n\nלא <ביקשתם> קוד?' };
const mailer = resendMailer('re_test', 'Community <signin@example.org>');

afterEach(() => vi.unstubAllGlobals());

/** Replaces the network with `answer`, and returns the requests made. */
function stubFetch(answer: () => Response | Promise<Response>): Request[] {
  const requests: Request[] = [];
  vi.stubGlobal('fetch', async (url: string, init: RequestInit) => {
    requests.push(new Request(url, init));
    return answer();
  });
  return requests;
}

describe('resendMailer', () => {
  it('posts the email to Resend with the key, the sender and a User-Agent, also as a right-to-left page', async () => {
    const requests = stubFetch(() => Response.json({ id: '49a3999c' }));
    await mailer.send(EMAIL);

    expect(requests).toHaveLength(1);
    const request = requests[0]!;
    expect([request.method, request.url]).toEqual(['POST', 'https://api.resend.com/emails']);
    expect(request.headers.get('authorization')).toBe('Bearer re_test');
    expect(request.headers.get('content-type')).toBe('application/json');
    expect(request.headers.get('user-agent')).toBeTruthy(); // Resend answers 403 without one
    expect(await request.json()).toEqual({
      from: 'Community <signin@example.org>',
      ...EMAIL,
      html: '<div dir="rtl" lang="he"><p>הקוד הוא 123456.</p><p>לא &lt;ביקשתם> קוד?</p></div>',
    });
  });

  it('fails as "email unavailable" when Resend refuses, saying why', async () => {
    const error = { statusCode: 403, name: 'validation_error', message: 'The example.org domain is not verified.' };
    stubFetch(() => Response.json(error, { status: 403 }));
    const failure = mailer.send(EMAIL);
    await expect(failure).rejects.toThrow(MailUnavailableError);
    await expect(failure).rejects.toThrow(/403.*domain is not verified/);
  });

  it('fails the same way when Resend is unreachable', async () => {
    stubFetch(() => Promise.reject(new TypeError('Network connection lost.')));
    const failure = mailer.send(EMAIL);
    await expect(failure).rejects.toThrow(MailUnavailableError);
    await expect(failure).rejects.toThrow(/Network connection lost/);
  });
});
