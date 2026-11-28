import { NextResponse } from "next/server";
import { tmdbFetch } from "../../../../lib/tmdb";
import { adaptTMDBMovie } from "../../../../lib/tmdbAdapter";

export const dynamic = "force-dynamic";

async function fetchWithRetry(endpoint, attempts = 3) {
  let lastError;

  for (let attempt = 1; attempt <= attempts; attempt++) {
    try {
      return await tmdbFetch(endpoint);
    } catch (error) {
      lastError = error;

      if (attempt < attempts) {
        await new Promise((resolve) =>
          setTimeout(resolve, 300 * attempt)
        );
      }
    }
  }

  throw lastError;
}

export async function GET(request) {
  try {
    const { searchParams } = new URL(request.url);
    const query =
      (searchParams.get("query") || searchParams.get("q"))?.trim() || "";
    const type = searchParams.get("type") || "all"; // all, movie, tv
    const genreId = searchParams.get("genre"); // e.g. "28"
    const year = searchParams.get("year")?.trim(); // e.g. "2024"
    const page = Math.max(1, parseInt(searchParams.get("page") || "1", 10));

    if (!query) {
      return NextResponse.json([]);
    }

    const encodedQuery = encodeURIComponent(query);
    const yearMovieParam = year ? `&primary_release_year=${encodeURIComponent(year)}` : "";
    const yearTvParam = year ? `&first_air_date_year=${encodeURIComponent(year)}` : "";

    const movieEndpoint = `/search/movie?query=${encodedQuery}&include_adult=false&page=${page}${yearMovieParam}`;
    const tvEndpoint = `/search/tv?query=${encodedQuery}&include_adult=false&page=${page}${yearTvParam}`;

    let movieResults = [];
    let tvResults = [];
    let movieFailed = false;
    let tvFailed = false;

    if (type === "all" || type === "movie") {
      try {
        const movieData = await fetchWithRetry(movieEndpoint);
        movieResults = (movieData?.results || []).map((movie) =>
          adaptTMDBMovie({
            ...movie,
            media_type: "movie",
          })
        );
      } catch (err) {
        movieFailed = true;
        console.warn("Movie search failed:", err.message);
      }
    }

    if (type === "all" || type === "tv") {
      try {
        const tvData = await fetchWithRetry(tvEndpoint);
        tvResults = (tvData?.results || []).map((show) =>
          adaptTMDBMovie({
            ...show,
            media_type: "tv",
          })
        );
      } catch (err) {
        tvFailed = true;
        console.warn("TV search failed:", err.message);
      }
    }

    const allRequestedFailed =
      (type === "movie" && movieFailed) ||
      (type === "tv" && tvFailed) ||
      (type === "all" && movieFailed && tvFailed);

    if (allRequestedFailed) {
      return NextResponse.json(
        { error: "Unable to search TMDB right now. Please try again." },
        { status: 502 }
      );
    }

    let results = [...movieResults, ...tvResults]
      .filter((item) => item && (item.title || item.name))
      .sort((a, b) => (b.popularity || 0) - (a.popularity || 0));

    // Optional genre filter
    if (genreId && genreId !== "all") {
      const targetGenreNum = parseInt(genreId, 10);
      results = results.filter((item) => {
        if (!item.genre || !Array.isArray(item.genre)) return false;
        return item.genre.some(
          (g) => Number(g) === targetGenreNum || String(g).toLowerCase() === String(genreId).toLowerCase()
        );
      });
    }

    // Optional year filter fallback (in case API year matching was fuzzy)
    if (year) {
      results = results.filter((item) => String(item.year) === String(year));
    }

    return NextResponse.json(results, {
      headers: {
        "Cache-Control": "public, s-maxage=120, stale-while-revalidate=300",
      },
    });
  } catch (error) {
    console.error("TMDB SEARCH ERROR:", error);

    return NextResponse.json(
      {
        error:
          error instanceof Error
            ? error.message
            : String(error),
      },
      {
        status: 500,
      }
    );
  }
}