
const QUESTION_TEMPLATES = [
  (title) => `Is ${title} worth the hype?`,
  (title) => `What makes ${title} stand out from other releases?`,
  (title) => `What are your biggest expectations for ${title}?`,
  (title) => `Which aspect of ${title} interests you the most?`,
  (title) => `Do you think ${title} will live up to expectations?`,
];

// Strong signals that an article is about film or television entertainment.
const ENTERTAINMENT_KEYWORDS = [
  "movie",
  "movies",
  "film",
  "films",
  "cinema",
  "box office",
  "actor",
  "actors",
  "actress",
  "actresses",
  "director",
  "directors",
  "filmmaker",
  "filmmakers",
  "cast",
  "casting",
  "trailer",
  "teaser",
  "release date",
  "film festival",
  "tv series",
  "television series",
  "web series",
  "tv show",
  "tv shows",
  "television show",
  "television",
  "streaming service",
  "streaming platform",
  "streaming",
  "netflix",
  "prime video",
  "disney plus",
  "hbo",
  "max streaming",
  "hollywood",
  "bollywood",
  "tollywood",
  "anime",
  "documentary",
  "soundtrack",
  "screenplay",
  "screenwriter",
  "showrunner",
  "cinematography",
  "film production",
  "movie production",
  "production house",
  "ott platform",
  "ott release",
  "series premiere",
  "season finale",
  "episode",
  "episodes",
  "sitcom",
  "miniseries",
  "limited series",
  "reality show",
  "sci fi series",
  "animated film",
  "animated series",
];

// Topics that should never become entertainment discussion suggestions.
const NON_ENTERTAINMENT_KEYWORDS = [
  // Sports
  "cricket",
  "football",
  "soccer",
  "basketball",
  "tennis",
  "rugby",
  "baseball",
  "volleyball",
  "badminton",
  "hockey",
  "golf tournament",
  "sports news",
  "sports streaming",
  "sports broadcast",
  "live score",
  "match result",
  "league standings",
  "sports tournament",
  "champions league",
  "premier league",
  "world cup",
  "ipl",
  "olympics",
  "athletics",

  // Motorsports
  "formula 1",
  "formula one",
  "f1",
  "grand prix",
  "motorsport",
  "motor sport",
  "nascar",
  "motogp",
  "race weekend",
  "qualifying session",
  "racing driver",
  "f1 driver",

  // Gaming
  "esports",
  "e sports",
  "gaming",
  "video game",
  "video games",
  "mobile game",
  "mobile games",
  "gameplay",
  "game tournament",
  "gaming tournament",
  "game release",
  "playstation game",
  "xbox game",
  "nintendo game",

  // Music events
  "orchestra",
  "concert",
  "concert tour",
  "live music",
  "music festival",
  "tour dates",
];

function normalizeText(text = "") {
  return String(text)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

// Checks complete words and phrases rather than arbitrary substrings.
function containsKeyword(text, keyword) {
  const normalizedText = ` ${normalizeText(text)} `;
  const normalizedKeyword = ` ${normalizeText(keyword)} `;

  return normalizedText.includes(normalizedKeyword);
}


function isEntertainmentArticle(article) {
  // Use the headline, description and URL to identify the article's topic.
  const classificationText = [
    article.title || "",
    article.description || "",
    article.url || "",
  ].join(" ");

  // Use the full article text to identify entertainment relevance.
  const entertainmentText = [
    classificationText,
    article.content || "",
  ].join(" ");

  // Reject unrelated topics using the article's actual subject signals.
  const matchedExclusion = NON_ENTERTAINMENT_KEYWORDS.find((keyword) =>
    containsKeyword(classificationText, keyword)
  );

//   console.log("NEWS FILTER DEBUG:", {
//     title: article.title,
//     matchedExclusion,
//     url: article.url,
//   });

  if (matchedExclusion) {
    return false;
  }

  // Require at least one entertainment signal.
  return ENTERTAINMENT_KEYWORDS.some((keyword) =>
    containsKeyword(entertainmentText, keyword)
  );
}


export function generateDiscussionTopics(items = []) {
  return items
    .filter((item) => item && item.id && (item.title || item.name))
    .map((item) => {
      const title = item.title || item.name;

      const templateIndex =
        Math.abs(Number(item.id)) % QUESTION_TEMPLATES.length;

      return {
        id: `suggestion-${item.media_type || "movie"}-${item.id}`,
        tmdbId: item.id,
        title: QUESTION_TEMPLATES[templateIndex](title),
        content:
          item.overview ||
          `Let's talk about ${title}. What do you think about it?`,
        movie: title,
        mediaType: item.media_type || "movie",
        image: item.backdrop_path
          ? `https://image.tmdb.org/t/p/w1280${item.backdrop_path}`
          : item.poster_path
            ? `https://image.tmdb.org/t/p/w500${item.poster_path}`
            : null,
        poster: item.poster_path
          ? `https://image.tmdb.org/t/p/w500${item.poster_path}`
          : null,
        popularity: Number(item.popularity || 0),
        voteAverage: Number(item.vote_average || 0),
        isSuggestion: true,
        suggestionSource: "tmdb",
      };
    });
}

export function generateNewsDiscussionTopics(articles = []) {
  const seenHeadlines = new Set();

  return articles
    .filter((article) => {
      if (!article?.title || !article?.url) {
        return false;
      }

      // Reject unrelated articles.
      if (!isEntertainmentArticle(article)) {
        return false;
      }

      // Remove duplicate headlines.
      const normalizedTitle = normalizeText(article.title);

      if (!normalizedTitle || seenHeadlines.has(normalizedTitle)) {
        return false;
      }

      seenHeadlines.add(normalizedTitle);
      return true;
    })
    .sort((a, b) => {
      const dateA = new Date(a.publishedAt || 0).getTime();
      const dateB = new Date(b.publishedAt || 0).getTime();

      return dateB - dateA;
    })
    .slice(0, 6)
    .map((article, index) => {
      const headline = article.title.trim();

      const description =
        article.description?.trim() ||
        "A new entertainment update has been reported. What do you think about this development?";

      return {
        id: `suggestion-news-${index}-${encodeURIComponent(headline).slice(0, 60)}`,
        title: `Let's discuss: ${headline}`,
        content: description,
        movie: article.source?.name || "Entertainment News",
        mediaType: "news",
        newsUrl: article.url,
        newsSource: article.source?.name || "News source",
        publishedAt: article.publishedAt || null,
        image: article.image || null,
        isSuggestion: true,
        suggestionSource: "gnews",
      };
    });
}
