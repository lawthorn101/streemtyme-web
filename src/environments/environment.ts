export const environment = {
  apiBaseUrl: 'https://api.streemtyme.com/api',
  // TMDB's own image CDN - public, stable URL pattern, no API key needed to
  // just load an image by path. w342 is a good poster-grid size; TMDB also
  // offers w92/w154/w185/w500/w780/original if a different size is needed.
  tmdbImageBaseUrl: 'https://image.tmdb.org/t/p/w342',
  // Wider size for the title detail page's backdrop banner.
  tmdbBackdropBaseUrl: 'https://image.tmdb.org/t/p/w1280',
  // Small square size for streaming-provider logos (Netflix, Hulu, etc.).
  tmdbProviderLogoBaseUrl: 'https://image.tmdb.org/t/p/w92',
  // Google OAuth web client ID (public by design - not a secret; security
  // comes from the authorized-origins allowlist in Google Cloud Console,
  // not from hiding this value). Placeholder until the real one is created.
  googleClientId: '308483464137-6q1s6e1ov73jdggs46979uiult9335kb.apps.googleusercontent.com',
  // Amazon Associates tracking ID - public by design, it's meant to sit in
  // the URL bar of every outgoing link, not a secret.
  amazonAssociateTag: 'streemtyme-20',
};
