"use client";

import { useCallback, useEffect, useState } from "react";
import Navbar from "../../components/navbar";
import EmptyState from "../../components/EmptyState";
import CollectionCard from "../../components/CollectionCard";
import CollectionModal from "../../components/CollectionModal";
import SignInGate from "../../components/SignInGate";
import { getCurrentUser } from "../../lib/auth";
import {
  createCollection,
  updateCollection,
  deleteCollection,
  toggleCollectionLike,
} from "../../lib/collections";

const TABS = [
  { key: "mine", label: "My Collections" },
  { key: "public", label: "Public Collections" },
];

const SORT_OPTIONS = [
  { key: "most-liked", label: "Most Liked" },
  { key: "newest", label: "Newest" },
  { key: "most-items", label: "Most Movies/Shows" },
];

export default function CollectionsPage() {
  const [activeTab, setActiveTab] = useState("mine");
  const [collections, setCollections] = useState([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(false);

  const [searchInput, setSearchInput] = useState("");
  const [debouncedQuery, setDebouncedQuery] = useState("");
  const [sortBy, setSortBy] = useState("most-liked");

  const [currentUser, setCurrentUser] = useState(null);
  const [authChecked, setAuthChecked] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState("");

  const [showGate, setShowGate] = useState(false);
  const [gateAction, setGateAction] = useState("create a collection");

  const [modalOpen, setModalOpen] = useState(false);
  const [modalMode, setModalMode] = useState("create");
  const [editingCollection, setEditingCollection] = useState(null);
  const [savingModal, setSavingModal] = useState(false);
  const [modalError, setModalError] = useState("");

  useEffect(() => {
    getCurrentUser().then((user) => {
      setCurrentUser(user);
      setAuthChecked(true);
    });
  }, []);

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedQuery(searchInput.trim());
    }, 250);
    return () => clearTimeout(timer);
  }, [searchInput]);

  const fetchCollections = useCallback(
    async ({ targetPage = 1, append = false } = {}) => {
      const apiScope = activeTab === "public" ? "discover" : "mine";

      if (append) {
        setLoadingMore(true);
      } else {
        setLoading(true);
      }
      setError("");

      try {
        const params = new URLSearchParams({
          scope: apiScope,
          sort: sortBy,
          page: String(targetPage),
          limit: "12",
        });

        if (debouncedQuery) {
          params.set("query", debouncedQuery);
        }

        const response = await fetch(`/api/collections?${params.toString()}`, {
          cache: "no-store",
        });

        const rawText = await response.text();
        let data = null;
        if (rawText) {
          try {
            data = JSON.parse(rawText);
          } catch {
            data = null;
          }
        }

        if (response.status === 401 && activeTab === "mine") {
          setCollections([]);
          setTotal(0);
          setHasMore(false);
          setLoading(false);
          setLoadingMore(false);
          return;
        }

        if (!response.ok) {
          throw new Error(data?.error || "Failed to load collections");
        }

        const incoming = data?.collections || [];
        setCollections((prev) => (append ? [...prev, ...incoming] : incoming));
        setTotal(data?.total ?? incoming.length);
        setPage(data?.page ?? targetPage);
        setHasMore(Boolean(data?.hasMore));
      } catch (err) {
        setError(err.message || "Failed to load collections");
        if (!append) setCollections([]);
      } finally {
        setLoading(false);
        setLoadingMore(false);
      }
    },
    [activeTab, debouncedQuery, sortBy]
  );

  useEffect(() => {
    fetchCollections({ targetPage: 1, append: false });
  }, [fetchCollections]);

  const handleOpenCreate = async () => {
    const user = await getCurrentUser();
    if (!user) {
      setGateAction("create a collection");
      setShowGate(true);
      return;
    }
    setCurrentUser(user);
    setModalMode("create");
    setEditingCollection(null);
    setModalError("");
    setModalOpen(true);
  };

  const handleOpenEdit = (collection) => {
    setModalMode("edit");
    setEditingCollection(collection);
    setModalError("");
    setModalOpen(true);
  };

  const handleModalSubmit = async ({ name, description, isPublic, coverImage }) => {
    setSavingModal(true);
    setModalError("");

    if (modalMode === "edit" && editingCollection) {
      const { error: updateErr } = await updateCollection(editingCollection.id, {
        name,
        description,
        isPublic,
        coverImage,
      });

      if (updateErr) {
        setModalError(updateErr.message || "Failed to update collection.");
        setSavingModal(false);
        return;
      }

      setSavingModal(false);
      setModalOpen(false);
      fetchCollections({ targetPage: 1, append: false });
      return;
    }

    const { error: createErr } = await createCollection({
      name,
      description,
      isPublic,
      coverImage,
    });

    if (createErr) {
      setModalError(createErr.message || "Failed to create collection.");
      setSavingModal(false);
      return;
    }

    setSavingModal(false);
    setModalOpen(false);

    if (activeTab !== "mine") {
      setActiveTab("mine");
    } else {
      fetchCollections({ targetPage: 1, append: false });
    }
  };

  const handleDelete = async (collection) => {
    const confirmed = window.confirm(
      `Delete "${collection.name}"? This cannot be undone.`
    );
    if (!confirmed) return;

    const { error: delErr } = await deleteCollection(collection.id);
    if (delErr) {
      setError(delErr.message || "Unable to delete collection.");
      return;
    }

    setCollections((prev) =>
      prev.filter((item) => String(item.id) !== String(collection.id))
    );
    setTotal((prev) => Math.max(0, prev - 1));
  };

  const handleToggleVisibility = async (collection) => {
    const nextPublic = collection.is_public === false;
    const { error: visErr } = await updateCollection(collection.id, {
      isPublic: nextPublic,
    });
    if (visErr) {
      setError(visErr.message || "Unable to update visibility.");
      return;
    }

    setCollections((prev) =>
      prev.map((item) =>
        String(item.id) === String(collection.id)
          ? { ...item, is_public: nextPublic }
          : item
      )
    );
  };

  const handleLike = async (collectionId) => {
    const user = await getCurrentUser();
    if (!user) {
      setGateAction("like collections");
      setShowGate(true);
      return;
    }

    const target = collections.find((c) => String(c.id) === String(collectionId));
    const prevLiked = Boolean(target?.liked_by_me);
    const prevLikes = Number(target?.likes ?? 0);

    setCollections((prev) =>
      prev.map((col) =>
        String(col.id) === String(collectionId)
          ? {
              ...col,
              liked_by_me: !prevLiked,
              likes: Math.max(0, prevLikes + (prevLiked ? -1 : 1)),
            }
          : col
      )
    );

    const { data, error: likeErr } = await toggleCollectionLike(collectionId);

    if (likeErr) {
      setCollections((prev) =>
        prev.map((col) =>
          String(col.id) === String(collectionId)
            ? { ...col, liked_by_me: prevLiked, likes: prevLikes }
            : col
        )
      );
      setError(likeErr.message || "Unable to update like.");
      return;
    }

    if (data) {
      setCollections((prev) =>
        prev.map((col) =>
          String(col.id) === String(collectionId)
            ? { ...col, liked_by_me: data.active, likes: data.count }
            : col
        )
      );
    }
  };

  const needsSignInForMine = authChecked && !currentUser && activeTab === "mine";

  return (
    <main className="fr-page">
      <Navbar />

      <div className="fr-shell">
        <section className="flex flex-col gap-6 px-2 pb-4 pt-12 sm:flex-row sm:items-end sm:justify-between sm:px-8">
          <div>
            <span className="fr-label">Curated By The Community</span>

            <h1 className="mt-4 text-4xl font-black tracking-tight text-[#F5F5F5] sm:text-5xl">
              Collections<span className="text-[#FF3B78]">.</span>
            </h1>

            <p className="mt-3 max-w-2xl text-base text-[#85858C]">
              Build private watchlists or share curated film and series lists with
              the Frame Rate community.
            </p>
          </div>

          <button
            type="button"
            onClick={handleOpenCreate}
            className="fr-button shrink-0 rounded-full"
          >
            + Create Collection
          </button>
        </section>

        {/* Two Primary Tabs + Search + Sort */}
        <section className="mt-6 border-b border-[#252529] px-2 pb-6 sm:px-8">
          <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
            <div className="inline-flex overflow-x-auto rounded-full border border-[#252529] bg-[#101012] p-1">
              {TABS.map((tab) => (
                <button
                  key={tab.key}
                  type="button"
                  onClick={() => {
                    setActiveTab(tab.key);
                    setSearchInput("");
                    setDebouncedQuery("");
                  }}
                  className={`shrink-0 rounded-full px-5 py-2 text-sm font-medium transition-all duration-200 ${
                    activeTab === tab.key
                      ? "bg-[#FF3B78] text-[#F5F5F5]"
                      : "text-[#85858C] hover:text-[#F5F5F5]"
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            {activeTab === "public" && (
              <div className="flex flex-wrap gap-1.5">
                {SORT_OPTIONS.map((option) => (
                  <button
                    key={option.key}
                    type="button"
                    onClick={() => setSortBy(option.key)}
                    className={`rounded-full border px-3.5 py-1.5 text-xs font-semibold transition ${
                      sortBy === option.key
                        ? "border-[#FF3B78] bg-[#FF3B78]/15 text-[#FF3B78]"
                        : "border-[#252529] bg-[#101012] text-[#85858C] hover:border-[#FF3B78]/40 hover:text-[#F5F5F5]"
                    }`}
                  >
                    {option.label}
                  </button>
                ))}
              </div>
            )}
          </div>

          {!needsSignInForMine && (
            <div className="mt-5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="relative max-w-xl flex-1">
                <input
                  type="search"
                  value={searchInput}
                  onChange={(event) => setSearchInput(event.target.value)}
                  placeholder={
                    activeTab === "public"
                      ? "Search public collections by name or creator username…"
                      : "Search your collections…"
                  }
                  className="w-full rounded-full border border-[#252529] bg-[#101012] py-2.5 pl-4 pr-10 text-sm text-[#F5F5F5] outline-none transition placeholder:text-[#55555C] focus:border-[#FF3B78]"
                />
                {searchInput && (
                  <button
                    type="button"
                    onClick={() => {
                      setSearchInput("");
                      setDebouncedQuery("");
                    }}
                    aria-label="Clear search"
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-sm text-[#85858C] transition hover:text-[#FF3B78]"
                  >
                    ×
                  </button>
                )}
              </div>

              {!loading && (
                <span className="text-xs uppercase tracking-[0.16em] text-[#55555C]">
                  {total} {total === 1 ? "collection" : "collections"}
                </span>
              )}
            </div>
          )}
        </section>

        {needsSignInForMine ? (
          <div className="mx-2 mt-10 rounded-2xl border border-[#252529] bg-[#151518] p-10 text-center sm:mx-8">
            <h2 className="text-xl font-black text-[#F5F5F5]">
              Sign in to view your collections
            </h2>
            <p className="mt-2 text-sm text-[#85858C]">
              Create public or private lists and organize your favourite movies and TV series.
            </p>
            <div className="mt-6 flex flex-wrap justify-center gap-3">
              <button
                type="button"
                onClick={() => {
                  setGateAction("create and view your collections");
                  setShowGate(true);
                }}
                className="fr-button rounded-full"
              >
                Sign in
              </button>
              <button
                type="button"
                onClick={() => setActiveTab("public")}
                className="fr-button-secondary rounded-full"
              >
                Browse Public Collections
              </button>
            </div>
          </div>
        ) : loading ? (
          <div className="px-2 py-20 text-center text-[#85858C] sm:px-8">
            Loading collections...
          </div>
        ) : error ? (
          <div className="mx-2 mt-10 rounded-xl border border-red-500/30 bg-red-500/10 p-6 sm:mx-8">
            <p className="text-sm font-semibold text-red-400">{error}</p>
          </div>
        ) : collections.length === 0 ? (
          <div className="mt-6 px-2 sm:px-8">
            <EmptyState
              title={
                debouncedQuery
                  ? "No matching collections"
                  : activeTab === "mine"
                    ? "No collections yet."
                    : "No public collections yet."
              }
              description={
                debouncedQuery
                  ? "Try a different search term or clear your filter."
                  : activeTab === "mine"
                    ? "Start building your personal movie and TV collections."
                    : "Be the first to share a public collection with the community."
              }
              actionLabel={
                debouncedQuery
                  ? "Clear search"
                  : "+ Create Collection"
              }
              onAction={
                debouncedQuery
                  ? () => {
                      setSearchInput("");
                      setDebouncedQuery("");
                    }
                  : handleOpenCreate
              }
            />
          </div>
        ) : (
          <>
            <div className="mt-8 grid grid-cols-1 gap-5 px-2 sm:px-8 md:grid-cols-2 lg:grid-cols-3">
              {collections.map((collection) => (
                <CollectionCard
                  key={collection.id}
                  collection={collection}
                  showVisibility={activeTab === "mine" || collection.is_owner}
                  onLike={collection.is_public !== false ? handleLike : null}
                  onEdit={activeTab === "mine" ? handleOpenEdit : null}
                  onDelete={activeTab === "mine" ? handleDelete : null}
                  onToggleVisibility={
                    activeTab === "mine" ? handleToggleVisibility : null
                  }
                />
              ))}
            </div>

            {hasMore && (
              <div className="mt-10 flex justify-center">
                <button
                  type="button"
                  onClick={() =>
                    fetchCollections({ targetPage: page + 1, append: true })
                  }
                  disabled={loadingMore}
                  className="rounded-full border border-[#252529] bg-[#151518] px-6 py-2.5 text-xs font-semibold text-[#F5F5F5] transition hover:border-[#FF3B78]/50 hover:text-[#FF3B78] disabled:opacity-50"
                >
                  {loadingMore ? "Loading..." : "Load more collections"}
                </button>
              </div>
            )}
          </>
        )}
      </div>

      <CollectionModal
        open={modalOpen}
        mode={modalMode}
        initialCollection={editingCollection}
        saving={savingModal}
        error={modalError}
        onClose={() => setModalOpen(false)}
        onSubmit={handleModalSubmit}
      />

      <SignInGate
        open={showGate}
        action={gateAction}
        onClose={() => setShowGate(false)}
      />
    </main>
  );
}
