// Bindings that `wrangler types` can't see, added to the generated Env.

interface Env {
  /** Cloudflare secret keying the HMAC of sign-in codes. Unset locally, where a dev value is used. */
  readonly AUTH_SECRET?: string;
  /** Cloudflare secret for sending email through Resend. Unset locally, where nothing is sent. */
  readonly RESEND_API_KEY?: string;
}
declare namespace Cloudflare {
  interface Env {
    readonly AUTH_SECRET?: string;
    readonly RESEND_API_KEY?: string;
  }
}

// Vite replaces import.meta.env.DEV at build time: true in `vite` dev and in tests, false in the
// deployed build, so dev-only branches are removed from what is deployed.
interface ImportMetaEnv {
  readonly DEV: boolean;
}
interface ImportMeta {
  readonly env: ImportMetaEnv;
}
