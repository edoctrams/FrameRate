const TMDB_IMAGE_BASE = "https://image.tmdb.org/t/p";

function buildTmdbUrl(path, size) {
  if (!path || typeof path !== "string") {
    return null;
  }

  const clean = path.trim();
  if (!clean) {
    return null;
  }

  // Already a full URL
  if (clean.startsWith("http://") || clean.startsWith("https://")) {
    return clean;
  }

  const normalizedPath = clean.startsWith("/") ? clean : `/${clean}`;
  return `${TMDB_IMAGE_BASE}/${size}${normalizedPath}`;
}

export function tmdbPoster(path, size = "w500") {
  return buildTmdbUrl(path, size);
}

export function tmdbBackdrop(path, size = "original") {
  return buildTmdbUrl(path, size);
}

export function tmdbProfile(path, size = "w185") {
  return buildTmdbUrl(path, size);
}

export function tmdbProviderLogo(path, size = "w92") {
  return buildTmdbUrl(path, size);
}