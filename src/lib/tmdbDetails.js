import { tmdbFetch } from "./tmdb";
import { adaptTMDBMovie } from "./tmdbAdapter";
import { tmdbBackdrop, tmdbPoster, tmdbProfile, tmdbProviderLogo } from "./tmdbImage";

/* Frame Rate title details.
   One TMDB request per page view: the detail endpoint plus credits, videos,
   watch providers and recommendations via append_to_response. This reuses the
   project's tmdbFetch client (retry + auth header) and the adaptTMDBMovie
   adapter already used by the dashboard and search. */

// Frame Rate's catalogue sections are built for this region (see
// lib/tmdbDashboard.js), so provider availability is reported for it.
export const WATCH_REGION = "IN";

export const WATCH_REGION_LABEL = "India";

const LANGUAGE_NAMES = {
  en: "English",
  hi: "Hindi",
  ta: "Tamil",
  te: "Telugu",
  ml: "Malayalam",
  ko: "Korean",
  ja: "Japanese",
  fr: "French",
  es: "Spanish",
  de: "German",
  zh: "Chinese",
  it: "Italian",
  pt: "Portuguese",
  ru: "Russian",
  ar: "Arabic",
};

function languageName(code) {
  if (!code) return null;
  return LANGUAGE_NAMES[code] || code.toUpperCase();
}

function yearFrom(dateString) {
  return dateString ? String(dateString).split("-")[0] : "N/A";
}

function pickTrailer(videos) {
  const results = videos?.results || [];

  return (
    results.find(
      (video) => video.site === "YouTube" && video.type === "Trailer" && video.official
    ) ||
    results.find((video) => video.site === "YouTube" && video.type === "Trailer") ||
    results.find(
      (video) => video.site === "YouTube" && video.type === "Teaser"
    ) ||
    null
  );
}

function mapProviders(payload) {
  const regionData = payload?.results?.[WATCH_REGION];

  if (!regionData) {
    return null;
  }

  const toProviders = (group) =>
    (group || []).map((provider) => ({
      id: provider.provider_id,
      name: provider.provider_name,
      logo: tmdbProviderLogo(provider.logo_path),
    }));

  const providers = {
    region: WATCH_REGION,
    regionLabel: WATCH_REGION_LABEL,
    link: regionData.link || null,
    stream: toProviders(regionData.flatrate),
    rent: toProviders(regionData.rent),
    buy: toProviders(regionData.buy),
  };

  if (
    providers.stream.length === 0 &&
    providers.rent.length === 0 &&
    providers.buy.length === 0
  ) {
    return null;
  }

  return providers;
}

function mapCast(credits) {
  return (credits?.cast || [])
    .filter((member) => member?.name)
    .slice(0, 20)
    .map((member) => ({
      id: member.id,
      name: member.name,
      character: member.character || null,
      photo: tmdbProfile(member.profile_path),
    }));
}

function crewNames(crew, job) {
  return [
    ...new Set(
      (crew || [])
        .filter((member) => member.job === job && member.name)
        .map((member) => member.name)
    ),
  ];
}

function mapCrew(details, type) {
  const crew = details.credits?.crew || [];

  if (type === "tv") {
    return [
      ...new Set((details.created_by || []).map((person) => person.name)),
    ].map((name) => ({ role: "Creator", name }));
  }

  return [
    ...crewNames(crew, "Director").map((name) => ({ role: "Director", name })),
    ...crewNames(crew, "Writer").slice(0, 2).map((name) => ({ role: "Writer", name })),
    ...crewNames(crew, "Producer").slice(0, 2).map((name) => ({ role: "Producer", name })),
    ...crewNames(crew, "Director of Photography")
      .slice(0, 1)
      .map((name) => ({ role: "Cinematography", name })),
    ...crewNames(crew, "Original Music Composer")
      .slice(0, 1)
      .map((name) => ({ role: "Music", name })),
    ...crewNames(crew, "Editor").slice(0, 1).map((name) => ({ role: "Editing", name })),
  ];
}

function mapRecommendations(details, type) {
  return (details.recommendations?.results || [])
    .filter((item) => item?.id && item?.poster_path)
    .slice(0, 12)
    .map((item) =>
      adaptTMDBMovie({
        ...item,
        media_type: type,
        title: item.title || item.name,
      })
    );
}
function buildDetails(details, type) {
  const isTV = type === "tv";
  const title = details.title || details.name || "Unknown Title";
  const date = details.release_date || details.first_air_date || "";
  const year = yearFrom(date);
  const genres = (details.genres || []).filter((genre) => genre?.name);
  const genreNames = genres.map((genre) => genre.name);
  const trailer = pickTrailer(details.videos);
  const cast = mapCast(details.credits);
  const crew = mapCrew(details, type);
  const providers = mapProviders(details["watch/providers"]);
  const recommendations = mapRecommendations(details, type);

  const runtimeMinutes = isTV
    ? details.episode_run_time?.[0] || null
    : details.runtime || null;

  const seasons = isTV ? details.number_of_seasons || 0 : 0;
  const episodes = isTV ? details.number_of_episodes || 0 : 0;

  const durationLabel = isTV
    ? seasons
      ? `${seasons} ${seasons === 1 ? "Season" : "Seasons"}`
      : "N/A"
    : runtimeMinutes
      ? `${runtimeMinutes} min`
      : "N/A";

  const metadata = [];

  if (isTV) {
    if (date) metadata.push({ label: "First Aired", value: date });
    if (seasons) metadata.push({ label: "Seasons", value: String(seasons) });
    if (episodes) metadata.push({ label: "Episodes", value: String(episodes) });
    if (runtimeMinutes) {
      metadata.push({ label: "Episode Runtime", value: `${runtimeMinutes} min` });
    }
    if (details.status) metadata.push({ label: "Status", value: details.status });
    if (details.original_language) {
      metadata.push({ label: "Original Language", value: languageName(details.original_language) });
    }
    if (details.last_air_date) metadata.push({ label: "Last Aired", value: details.last_air_date });
  } else {
    if (date) metadata.push({ label: "Release Date", value: date });
    if (runtimeMinutes) metadata.push({ label: "Runtime", value: `${runtimeMinutes} min` });
    if (details.status) metadata.push({ label: "Status", value: details.status });
    if (details.original_language) {
      metadata.push({ label: "Original Language", value: languageName(details.original_language) });
    }
  }

  if (details.original_title || details.original_name) {
    metadata.push({
      label: "Original Title",
      value: details.original_title || details.original_name,
    });
  }

  if (details.vote_count) {
    metadata.push({
      label: "TMDB Votes",
      value: Number(details.vote_count).toLocaleString("en-US"),
    });
  }

  return {
    id: details.id,
    mediaType: type,
    typeLabel: isTV ? "TV" : "Movie",
    title,
    originalTitle: details.original_title || details.original_name || title,
    tagline: details.tagline || null,
    overview:
      details.overview || "No synopsis is available for this title yet.",
    status: details.status || null,
    language: languageName(details.original_language),
    year,
    releaseDate: date || null,
    runtimeMinutes,
    durationLabel,
    seasons,
    episodes,
    rating:
      typeof details.vote_average === "number"
        ? Number(details.vote_average.toFixed(1))
        : 0,
    voteCount: details.vote_count || 0,
    poster: tmdbPoster(details.poster_path),
    backdrop: tmdbBackdrop(details.backdrop_path),
    genres: genreNames,
    genreTags: genres.map((genre) => ({ id: genre.id, name: genre.name })),
    trailer: trailer ? { key: trailer.key, name: trailer.name || "Official Trailer" } : null,
    cast,
    crew,
    providers,
    recommendations,
    metadata,
    // Shape consumed by MovieActions (Watch Later + Collections) and by the
    // review pipeline when it registers the title in public.movies.
    movie: {
      id: details.id,
      title,
      type: isTV ? "TV" : "Movie",
      year,
      rating:
        typeof details.vote_average === "number"
          ? Number(details.vote_average.toFixed(1))
          : 0,
      genre: genreNames,
      duration: durationLabel,
      platform: providers?.stream?.[0]?.name || "TMDB",
      description: details.overview || "No description available.",
      poster: tmdbPoster(details.poster_path),
      backdrop: tmdbBackdrop(details.backdrop_path),
    },
  };
}

export async function getTMDBTitleDetails(rawId, mediaType = "movie") {
  const tmdbId = Number(rawId);

  if (!Number.isFinite(tmdbId) || tmdbId <= 0) {
    return {
      details: null,
      notFound: true,
      error: new Error("That title id is not valid."),
    };
  }

  const type = mediaType === "tv" ? "tv" : "movie";

  try {
    const response = await tmdbFetch(
      `/${type}/${tmdbId}?append_to_response=credits,videos,watch/providers,recommendations&language=en-US`
    );

    if (!response?.id) {
      return {
        details: null,
        notFound: true,
        error: new Error("We could not find that title on TMDB."),
      };
    }

    return { details: buildDetails(response, type), notFound: false, error: null };
  } catch (cause) {
    const message = cause?.message || "";

    if (message.includes(" 404 ")) {
      return {
        details: null,
        notFound: true,
        error: new Error("We could not find that title on TMDB."),
      };
    }

    console.error("TMDB detail page request failed:", cause);

    return {
      details: null,
      notFound: false,
      error: new Error(
        "Frame Rate could not reach TMDB for this title. Please try again in a moment."
      ),
    };
  }
}