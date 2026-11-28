import { NextResponse } from "next/server";
import { createServerSupabase } from "../../../../lib/supabaseServer";

export const dynamic = "force-dynamic";

export async function GET(request) {
  try {
    const { searchParams } = new URL(request.url);
    const query = searchParams.get("query")?.trim() || "";

    const supabase = await createServerSupabase();

    let profilesQuery = supabase
      .from("profiles")
      .select("id, username, display_name")
      .limit(30);

    if (query) {
      const clean = query.replace(/^@/, "");
      profilesQuery = profilesQuery.or(
        `username.ilike.%${clean}%,display_name.ilike.%${clean}%`
      );
    }

    const { data: profiles, error: profilesError } = await profilesQuery;

    if (profilesError) {
      console.error("Users search error:", profilesError);
      return NextResponse.json(
        { error: profilesError.message },
        { status: 500 }
      );
    }

    if (!profiles || profiles.length === 0) {
      return NextResponse.json([]);
    }

    const userIds = profiles.map((p) => p.id);

    // Fetch review counts per user (public activity)
    const { data: reviewsData } = await supabase
      .from("reviews")
      .select("user_id")
      .in("user_id", userIds);

    const reviewCounts = new Map();
    (reviewsData || []).forEach((r) => {
      reviewCounts.set(r.user_id, (reviewCounts.get(r.user_id) || 0) + 1);
    });

    // Fetch collection counts per user (public collections only)
    let { data: collectionsData, error: colCountErr } = await supabase
      .from("collections")
      .select("creator_id")
      .eq("is_public", true)
      .in("creator_id", userIds);

    if (
      colCountErr &&
      (colCountErr.code === "42703" ||
        colCountErr.code === "PGRST204" ||
        String(colCountErr.message || "").includes("is_public"))
    ) {
      const fallback = await supabase
        .from("collections")
        .select("creator_id")
        .in("creator_id", userIds);
      collectionsData = fallback.data;
    }

    const collectionCounts = new Map();
    (collectionsData || []).forEach((c) => {
      collectionCounts.set(c.creator_id, (collectionCounts.get(c.creator_id) || 0) + 1);
    });

    const results = profiles.map((p) => ({
      id: p.id,
      username: p.username || "user",
      display_name: p.display_name || p.username || "Frame Rate Member",
      reviews_count: reviewCounts.get(p.id) || 0,
      collections_count: collectionCounts.get(p.id) || 0,
    }));

    return NextResponse.json(results);
  } catch (error) {
    console.error("User search route error:", error);
    return NextResponse.json(
      { error: error.message || "Failed to search users" },
      { status: 500 }
    );
  }
}
