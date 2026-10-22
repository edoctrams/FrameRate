const TMDB_BASE_URL = "https://api.themoviedb.org/3";

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

export async function tmdbFetch(endpoint) {
  let lastError;

  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const res = await fetch(`${TMDB_BASE_URL}${endpoint}`, {
        headers: {
          accept: "application/json",
          Authorization: `Bearer ${process.env.TMDB_ACCESS_TOKEN}`,
        },
        cache: "no-store",
        signal: AbortSignal.timeout(15000),
      });

      if (!res.ok) {
        const body = await res.text();
        const error = new Error(
          `TMDB request failed: ${res.status} ${body}`
        );

        if (res.status < 500 && res.status !== 429) {
          throw error;
        }

        lastError = error;
      } else {
        return await res.json();
      }
    } catch (error) {
      if (
        error.message?.startsWith("TMDB request failed:") &&
        !error.message.includes(" 429 ") &&
        !error.message.match(/ 5\d\d /)
      ) {
        throw error;
      }

      lastError = error;
    }

    if (attempt < 2) {
      await sleep(500 * (attempt + 1));
    }
  }

  throw lastError || new Error("TMDB request failed after retries");
}