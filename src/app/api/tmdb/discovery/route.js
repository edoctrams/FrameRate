import { NextResponse } from "next/server";
import { tmdbFetch } from "../../../../lib/tmdb";
import { adaptTMDBMovie } from "../../../../lib/tmdbAdapter";

export const dynamic = "force-dynamic";

const DISCOVERY_DEFINITIONS = [
  {
    id: "trending",
    title: "Trending This Week",
    endpoint: (page) => `/trending/movie/week?page=${page}`,
    mediaType: "movie",
  },
  {
    id: "popular-movies",
    title: "Popular Movies",
    endpoint: (page) => `/movie/popular?page=${page}`,
    mediaType: "movie",
  },
  {
    id: "popular-tv",
    title: "Popular TV Series",
    endpoint: (page) => `/tv/popular?page=${page}`,
    mediaType: "tv",
  },
  {
    id: "action",
    title: "Action",
    endpoint: (page) =>
      `/discover/movie?with_genres=28&sort_by=popularity.desc&page=${page}`,
    mediaType: "movie",
  },
  {
    id: "thriller",
    title: "Thriller",
    endpoint: (page) =>
      `/discover/movie?with_genres=53&sort_by=popularity.desc&page=${page}`,
    mediaType: "movie",
  },
  {
    id: "mystery",
    title: "Mystery and Suspense",
    endpoint: (page) =>
      `/discover/movie?with_genres=9648&sort_by=popularity.desc&page=${page}`,
    mediaType: "movie",
  },
  {
    id: "scifi",
    title: "Science Fiction",
    endpoint: (page) =>
      `/discover/movie?with_genres=878&sort_by=popularity.desc&page=${page}`,
    mediaType: "movie",
  },
  {
    id: "comedy",
    title: "Comedy",
    endpoint: (page) =>
      `/discover/movie?with_genres=35&sort_by=popularity.desc&page=${page}`,
    mediaType: "movie",
  },
  {
    id: "horror",
    title: "Horror",
    endpoint: (page) =>
      `/discover/movie?with_genres=27&sort_by=popularity.desc&page=${page}`,
    mediaType: "movie",
  },
  {
    id: "drama",
    title: "Drama",
    endpoint: (page) =>
      `/discover/movie?with_genres=18&sort_by=popularity.desc&page=${page}`,
    mediaType: "movie",
  },
  {
    id: "romance",
    title: "Romance",
    endpoint: (page) =>
      `/discover/movie?with_genres=10749&sort_by=popularity.desc&page=${page}`,
    mediaType: "movie",
  },
];

async function fetchSection(def, page = 1) {
  try {
    const data = await tmdbFetch(def.endpoint(page));
    const rawResults = data?.results || [];

    const movies = rawResults
      .filter((item) => item && (item.poster_path || item.backdrop_path || item.title || item.name))
      .map((item) =>
        adaptTMDBMovie({
          ...item,
          media_type: def.mediaType,
        })
      );

    return {
      id: def.id,
      title: def.title,
      page: data?.page || page,
      totalPages: data?.total_pages || 1,
      totalResults: data?.total_results || movies.length,
      movies,
    };
  } catch (error) {
    console.error(`Error fetching discovery section "${def.id}":`, error.message);
    return {
      id: def.id,
      title: def.title,
      page,
      totalPages: 1,
      totalResults: 0,
      movies: [],
      error: error.message,
    };
  }
}

export async function GET(request) {
  try {
    const { searchParams } = new URL(request.url);
    const sectionId = searchParams.get("section");
    const page = Math.max(1, parseInt(searchParams.get("page") || "1", 10));

    // Single section query with pagination
    if (sectionId) {
      const def = DISCOVERY_DEFINITIONS.find((d) => d.id === sectionId);
      if (!def) {
        return NextResponse.json(
          { error: `Unknown section: ${sectionId}` },
          { status: 404 }
        );
      }

      const section = await fetchSection(def, page);
      return NextResponse.json(section, {
        headers: {
          "Cache-Control": "public, s-maxage=300, stale-while-revalidate=600",
        },
      });
    }

    // All discovery sections for initial discovery view
    const sections = await Promise.all(
      DISCOVERY_DEFINITIONS.map((def) => fetchSection(def, 1))
    );

    const successfulSections = sections.filter((s) => s.movies.length > 0);

    return NextResponse.json(successfulSections, {
      headers: {
        "Cache-Control": "public, s-maxage=300, stale-while-revalidate=600",
      },
    });
  } catch (error) {
    console.error("Discovery API error:", error);
    return NextResponse.json(
      { error: error.message || "Failed to load discovery sections" },
      { status: 500 }
    );
  }
}
