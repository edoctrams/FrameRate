
import { NextResponse } from "next/server";
import { tmdbFetch } from "../../../../lib/tmdb";
import {
  generateDiscussionTopics,
  generateNewsDiscussionTopics,
} from "../../../../lib/discussionGenerator";

// Temporarily disable caching while testing the news filter.
export const dynamic = "force-dynamic";
export const revalidate = 0;

async function fetchEntertainmentNews() {
  const apiKey = process.env.GNEWS_API_KEY;

  if (!apiKey) {
    throw new Error("GNEWS_API_KEY is not configured.");
  }

  const params = new URLSearchParams({
    q: "(movie OR film OR television OR TV series OR streaming)",
    lang: "en",
    max: "10",
    sortby: "publishedAt",
    apikey: apiKey,
  });

  const response = await fetch(
    `https://gnews.io/api/v4/search?${params}`,
    {
      cache: "no-store",
      signal: AbortSignal.timeout(15000),
    }
  );

  if (!response.ok) {
    throw new Error(`GNews request failed: ${response.status}`);
  }

  const data = await response.json();
  return data.articles || [];
}

export async function GET() {
  const results = await Promise.allSettled([
    tmdbFetch("/trending/movie/week"),
    tmdbFetch("/trending/tv/week"),
    fetchEntertainmentNews(),
  ]);

  const [movieResult, tvResult, newsResult] = results;

  const movies =
    movieResult.status === "fulfilled"
      ? (movieResult.value?.results || []).map((item) => ({
          ...item,
          media_type: "movie",
        }))
      : [];

  const shows =
    tvResult.status === "fulfilled"
      ? (tvResult.value?.results || []).map((item) => ({
          ...item,
          media_type: "tv",
        }))
      : [];

  const newsArticles =
    newsResult.status === "fulfilled"
      ? newsResult.value
      : [];

  const tmdbSuggestions = generateDiscussionTopics([
    ...movies,
    ...shows,
  ]).sort((a, b) => b.popularity - a.popularity);

  const newsSuggestions =
    generateNewsDiscussionTopics(newsArticles);

  const suggestions = [
    ...tmdbSuggestions,
    ...newsSuggestions,
  ];

  const sourceStatus = {
    tmdbMovies: movieResult.status === "fulfilled",
    tmdbTv: tvResult.status === "fulfilled",
    gnews: newsResult.status === "fulfilled",
  };

  const anySourceSucceeded = results.some(
    (result) => result.status === "fulfilled"
  );

  if (!anySourceSucceeded) {
    console.error("All suggestion sources failed:", {
      movies: movieResult.reason,
      tv: tvResult.reason,
      news: newsResult.reason,
    });

    return NextResponse.json(
      {
        error: "Unable to load suggestions from any source.",
        suggestions: [],
        sourceStatus,
      },
      {
        status: 502,
        headers: {
          "Cache-Control": "no-store",
        },
      }
    );
  }

  results.forEach((result, index) => {
    if (result.status === "rejected") {
      const sourceNames = ["TMDB Movies", "TMDB TV", "GNews"];
      console.error(`${sourceNames[index]} failed:`, result.reason);
    }
  });

  return NextResponse.json(
    {
      suggestions,
      sourceStatus,
    },
    {
      headers: {
        "Cache-Control": "no-store, max-age=0",
      },
    }
  );
}
