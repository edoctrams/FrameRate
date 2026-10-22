import { NextResponse } from "next/server";
import { tmdbFetch } from "../../../../lib/tmdb";
import { adaptTMDBMovie } from "../../../../lib/tmdbAdapter";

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
    const query = searchParams.get("query")?.trim();

    if (!query) {
      return NextResponse.json([]);
    }

    const encodedQuery = encodeURIComponent(query);

    const movieEndpoint =
      `/search/movie?query=${encodedQuery}&include_adult=false`;

    const tvEndpoint =
      `/search/tv?query=${encodedQuery}&include_adult=false`;

    const [movieResult, tvResult] = await Promise.allSettled([
      fetchWithRetry(movieEndpoint),
      fetchWithRetry(tvEndpoint),
    ]);

    const movieResults =
      movieResult.status === "fulfilled"
        ? (movieResult.value.results || []).map((movie) =>
            adaptTMDBMovie({
              ...movie,
              media_type: "movie",
            })
          )
        : [];

    const tvResults =
      tvResult.status === "fulfilled"
        ? (tvResult.value.results || []).map((show) =>
            adaptTMDBMovie({
              ...show,
              media_type: "tv",
            })
          )
        : [];

    const results = [...movieResults, ...tvResults]
      .sort((a, b) => b.popularity - a.popularity)
      .slice(0, 20);

    if (results.length > 0) {
      return NextResponse.json(results);
    }

    if (
      movieResult.status === "rejected" &&
      tvResult.status === "rejected"
    ) {
      throw movieResult.reason;
    }

    return NextResponse.json([]);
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