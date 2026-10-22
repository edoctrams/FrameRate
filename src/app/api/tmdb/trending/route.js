import { NextResponse } from "next/server";
import { tmdbFetch } from "../../../../lib/tmdb";

export const dynamic = "force-dynamic";
export const revalidate = 0;

export async function GET() {
  try {
    const movies = await tmdbFetch("/trending/movie/week");

    return NextResponse.json(movies.results, {
      headers: {
        "Cache-Control": "no-store, max-age=0",
      },
    });
  } catch (error) {
    return NextResponse.json(
      {
        error: error.message,
      },
      {
        status: 500,
        headers: {
          "Cache-Control": "no-store",
        },
      }
    );
  }
}