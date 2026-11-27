import { createServerSupabase } from "../../../lib/supabaseServer";
import { tmdbFetch } from "../../../lib/tmdb";
import { NextResponse } from "next/server";

export async function GET() {
  const supabase = await createServerSupabase();

  const {
    data: { user },
    error: userError,
  } = await supabase.auth.getUser();

  if (userError || !user) {
    return NextResponse.json(
      { error: "Unauthorized" },
      { status: 401 }
    );
  }

  const { data: collections, error: collectionsError } = await supabase
    .from("collections")
    .select("*")
    .eq("creator_id", user.id)
    .order("created_at", { ascending: false });

  if (collectionsError) {
    return NextResponse.json(
      { error: collectionsError.message },
      { status: 500 }
    );
  }

  const collectionIds = collections.map((collection) => collection.id);

  if (collectionIds.length === 0) {
    return NextResponse.json([]);
  }

  const { data: collectionMovies, error: moviesError } = await supabase
    .from("collection_movies")
    .select("collection_id, tmdb_id, added_at")
    .in("collection_id", collectionIds);

  if (moviesError) {
    return NextResponse.json(
      { error: moviesError.message },
      { status: 500 }
    );
  }

  const tmdbIds = [
    ...new Set(
      collectionMovies
        .map((item) => Number(item.tmdb_id))
        .filter(Boolean)
    ),
  ];

  const movieResults = await Promise.all(
    tmdbIds.map(async (id) => {
      try {
        const movie = await tmdbFetch(`/movie/${id}`);

        if (!movie) {
          return null;
        }

        return {
          id: movie.id,
          title: movie.title || "Unknown Title",
          poster: movie.poster_path
            ? `https://image.tmdb.org/t/p/w500${movie.poster_path}`
            : null,
          year: movie.release_date
            ? movie.release_date.split("-")[0]
            : "N/A",
          rating:
            typeof movie.vote_average === "number"
              ? Number(movie.vote_average.toFixed(1))
              : 0,
          description:
            movie.overview || "No description available.",
        };
      } catch {
        return null;
      }
    })
  );

  const movieMap = new Map(
    movieResults
      .filter(Boolean)
      .map((movie) => [Number(movie.id), movie])
  );

  const result = collections.map((collection) => {
    const movies = collectionMovies
      .filter(
        (item) => Number(item.collection_id) === Number(collection.id)
      )
      .map((item) => movieMap.get(Number(item.tmdb_id)))
      .filter(Boolean);

    return {
      ...collection,
      movies,
    };
  });

  return NextResponse.json(result);
}