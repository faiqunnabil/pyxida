/** The path the app is served under, without a trailing slash: empty at the domain root, or for example `/pyxida`. */
export const basePath = (import.meta.env?.BASE_URL ?? '/').replace(/\/+$/, '')

/** A path on this site, for plain links and files that the router does not build. */
export const sitePath = (path: string) => `${basePath}${path}`

/** The site's absolute address for feeds: `PUBLIC_URL` when set, otherwise the request's origin and base path. */
export function siteUrl(request: Request, publicUrl = process.env.PUBLIC_URL) {
  const configured = publicUrl?.trim().replace(/\/+$/, '')
  return configured && /^https?:\/\/[^/?#]+(?:\/[^?#]*)?$/.test(configured)
    ? configured
    : `${new URL(request.url).origin}${basePath}`
}
