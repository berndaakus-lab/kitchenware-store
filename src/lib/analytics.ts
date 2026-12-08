/**
 * Runs before the Vercel Web Analytics script. Private pages are never counted, and query strings
 * (which can hold order tokens) are removed from everything else.
 */
export const ANALYTICS_SETUP = `window.va=window.va||function(){(window.vaq=window.vaq||[]).push(arguments)};
window.va('beforeSend',function(e){var u=new URL(e.url);if(/^\\/(admin|account|auth|orders)(\\/|$)/.test(u.pathname))return null;u.search='';u.hash='';return Object.assign({},e,{url:u.toString()})});`;

/** The script address Vercel gives for the project. It must be on this site, so it starts with one slash. */
export function analyticsScript(value: string | undefined): string | null {
  const path = value?.trim();
  return path && /^\/(?!\/)[\w./-]+\.js$/.test(path) ? path : null;
}
