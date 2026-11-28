"use client";

import { useEffect, useState } from "react";
import SignInGate from "./SignInGate";
import { getCurrentUser } from "../lib/auth";
import {
  addMovieToCollection,
  createCollection as createCollectionInSupabase,
  getCollections,
} from "../lib/collections";
import {
  addToWatchlist,
  isInWatchlist,
  removeFromWatchlist,
} from "../lib/watchlist";

export default function MovieActions({ movie }) {
  const tmdbMovieId = movie.id;
  const mediaType =
    movie.media_type === "tv" || movie.type === "TV" ? "tv" : "movie";

  const [watchLater, setWatchLater] = useState(false);
  const [collections, setCollections] = useState([]);
  const [gateAction, setGateAction] = useState(null);

  const [modalOpen, setModalOpen] = useState(false);
  const [selectedIds, setSelectedIds] = useState([]);
  const [savingSelection, setSavingSelection] = useState(false);
  const [feedback, setFeedback] = useState("");
  const [modalError, setModalError] = useState("");

  const [showInlineCreate, setShowInlineCreate] = useState(false);
  const [newName, setNewName] = useState("");
  const [newDescription, setNewDescription] = useState("");
  const [newIsPublic, setNewIsPublic] = useState(true);
  const [creatingCollection, setCreatingCollection] = useState(false);

  useEffect(() => {
    let active = true;

    async function loadData() {
      const [saved, savedCollections] = await Promise.all([
        isInWatchlist(tmdbMovieId),
        getCollections(),
      ]);

      if (active) {
        setWatchLater(saved);
        setCollections(savedCollections || []);
      }
    }

    loadData();

    return () => {
      active = false;
    };
  }, [tmdbMovieId]);

  const isItemInCollection = (collection) => {
    const items = collection.collection_movies || [];
    return items.some(
      (item) =>
        Number(item.tmdb_id) === Number(tmdbMovieId) &&
        (item.media_type || "movie") === mediaType
    );
  };

  const toggleWatchLater = async () => {
    const user = await getCurrentUser();

    if (!user) {
      setGateAction("add to Watch Later");
      return;
    }

    if (watchLater) {
      const result = await removeFromWatchlist(tmdbMovieId);
      if (result.error) {
        console.warn("Remove error:", result.error);
        return;
      }
      setWatchLater(false);
      return;
    }

    const result = await addToWatchlist(movie);
    if (result.error) {
      const errorMessage =
        typeof result.error === "string"
          ? result.error
          : result.error.message || "";

      if (
        errorMessage.includes("duplicate") ||
        errorMessage.includes("unique")
      ) {
        setWatchLater(true);
        return;
      }

      console.warn("Watchlist error:", result.error);
      return;
    }

    setWatchLater(true);
  };

  const openCollectionModal = async () => {
    const user = await getCurrentUser();
    if (!user) {
      setGateAction("add this title to a collection");
      return;
    }

    const latest = await getCollections();
    setCollections(latest || []);
    setSelectedIds([]);
    setFeedback("");
    setModalError("");
    setShowInlineCreate(false);
    setModalOpen(true);
  };

  const toggleSelectCollection = (collectionId) => {
    setSelectedIds((prev) =>
      prev.includes(collectionId)
        ? prev.filter((id) => id !== collectionId)
        : [...prev, collectionId]
    );
  };

  const handleAddToSelected = async () => {
    if (selectedIds.length === 0 || savingSelection) return;

    setSavingSelection(true);
    setModalError("");
    setFeedback("");

    let addedCount = 0;

    for (const collectionId of selectedIds) {
      const result = await addMovieToCollection(collectionId, {
        ...movie,
        media_type: mediaType,
      });

      if (result.error) {
        const msg = result.error.message || "";
        if (
          result.error.code === "23505" ||
          msg.includes("duplicate") ||
          msg.includes("unique")
        ) {
          continue;
        }
        setModalError(msg || "Failed to add to one or more collections.");
      } else {
        addedCount += 1;
      }
    }

    const refreshed = await getCollections();
    setCollections(refreshed || []);
    setSelectedIds([]);
    setSavingSelection(false);

    if (addedCount > 0) {
      setFeedback(
        `Added to ${addedCount} ${addedCount === 1 ? "collection" : "collections"}.`
      );
    }
  };

  const handleCreateInline = async (event) => {
    event.preventDefault();
    if (!newName.trim() || creatingCollection) return;

    setCreatingCollection(true);
    setModalError("");
    setFeedback("");

    const result = await createCollectionInSupabase({
      name: newName.trim(),
      description: newDescription.trim(),
      isPublic: newIsPublic,
      item: {
        ...movie,
        media_type: mediaType,
      },
    });

    if (result.error) {
      setModalError(result.error.message || "Unable to create collection.");
      setCreatingCollection(false);
      return;
    }

    const refreshed = await getCollections();
    setCollections(refreshed || []);
    setNewName("");
    setNewDescription("");
    setNewIsPublic(true);
    setShowInlineCreate(false);
    setCreatingCollection(false);
    setFeedback(`Created "${result.data.name}" and added this title.`);
  };

  return (
    <div className="mt-8 flex flex-wrap gap-3">
      <button
        type="button"
        onClick={toggleWatchLater}
        className="fr-button-secondary"
      >
        {watchLater ? "✓ Added to Watch Later" : "+ Watch Later"}
      </button>

      <button
        type="button"
        onClick={openCollectionModal}
        className="fr-button-secondary"
      >
        + Add to Collection
      </button>

      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-black/75 px-4 py-10">
          <div className="w-full max-w-lg rounded-2xl border border-[#252529] bg-[#151518] p-6 shadow-[0_24px_60px_rgba(0,0,0,0.6)]">
            <div className="flex items-start justify-between gap-4 border-b border-[#252529] pb-4">
              <div>
                <span className="text-[10px] font-bold uppercase tracking-[0.22em] text-[#FF3B78]">
                  Collections
                </span>
                <h2 className="mt-1 text-xl font-black text-[#F5F5F5]">
                  Add to Collection
                </h2>
                <p className="mt-1 truncate text-xs text-[#85858C]">
                  {movie.title || movie.name}
                </p>
              </div>

              <button
                type="button"
                onClick={() => setModalOpen(false)}
                aria-label="Close"
                className="flex h-8 w-8 items-center justify-center rounded-md border border-[#252529] text-lg text-[#85858C] hover:border-[#FF3B78]/50 hover:text-[#FF3B78]"
              >
                ×
              </button>
            </div>

            {feedback && (
              <div className="mt-4 rounded-xl border border-[#FF3B78]/40 bg-[#FF3B78]/10 px-4 py-2.5 text-xs font-semibold text-[#FF3B78]">
                {feedback}
              </div>
            )}

            {modalError && (
              <div className="mt-4 rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-2.5 text-xs text-red-400">
                {modalError}
              </div>
            )}

            <div className="mt-4 max-h-64 space-y-2 overflow-y-auto">
              {collections.length === 0 ? (
                <p className="py-6 text-center text-sm text-[#85858C]">
                  You don&apos;t have any collections yet. Create one below!
                </p>
              ) : (
                collections.map((collection) => {
                  const alreadyAdded = isItemInCollection(collection);
                  const checked = selectedIds.includes(collection.id);
                  const itemCount = (collection.collection_movies || []).length;
                  const isPublic = collection.is_public !== false;

                  return (
                    <button
                      key={collection.id}
                      type="button"
                      disabled={alreadyAdded}
                      onClick={() => toggleSelectCollection(collection.id)}
                      className={`flex w-full items-center justify-between gap-3 rounded-xl border px-4 py-3 text-left transition ${
                        alreadyAdded
                          ? "border-[#252529] bg-[#101012] opacity-70"
                          : checked
                            ? "border-[#FF3B78] bg-[#FF3B78]/10"
                            : "border-[#252529] bg-[#101012] hover:border-[#FF3B78]/40"
                      }`}
                    >
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-bold text-[#F5F5F5]">
                          {collection.name}
                        </p>
                        <p className="mt-0.5 text-[11px] text-[#85858C]">
                          {isPublic ? "Public" : "Private"} · {itemCount}{" "}
                          {itemCount === 1 ? "title" : "titles"}
                        </p>
                      </div>

                      <span
                        className={`shrink-0 rounded-full px-2.5 py-1 text-[11px] font-semibold ${
                          alreadyAdded
                            ? "text-[#85858C]"
                            : checked
                              ? "bg-[#FF3B78] text-white"
                              : "border border-[#252529] text-[#85858C]"
                        }`}
                      >
                        {alreadyAdded
                          ? "✓ Added"
                          : checked
                            ? "Selected"
                            : "Select"}
                      </span>
                    </button>
                  );
                })
              )}
            </div>

            {selectedIds.length > 0 && (
              <div className="mt-4 flex justify-end">
                <button
                  type="button"
                  onClick={handleAddToSelected}
                  disabled={savingSelection}
                  className="fr-button rounded-full disabled:opacity-50"
                >
                  {savingSelection
                    ? "Saving..."
                    : `Save to ${selectedIds.length} ${selectedIds.length === 1 ? "Collection" : "Collections"}`}
                </button>
              </div>
            )}

            <div className="mt-5 border-t border-[#252529] pt-4">
              {!showInlineCreate ? (
                <button
                  type="button"
                  onClick={() => setShowInlineCreate(true)}
                  className="text-xs font-semibold text-[#FF3B78] transition hover:text-white"
                >
                  + Create new collection
                </button>
              ) : (
                <form onSubmit={handleCreateInline} className="space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold uppercase tracking-[0.16em] text-[#85858C]">
                      New Collection
                    </span>
                    <button
                      type="button"
                      onClick={() => setShowInlineCreate(false)}
                      className="text-xs text-[#85858C] hover:text-[#F5F5F5]"
                    >
                      Cancel
                    </button>
                  </div>

                  <input
                    type="text"
                    value={newName}
                    onChange={(e) => setNewName(e.target.value)}
                    placeholder="Collection name *"
                    className="w-full rounded-lg border border-[#252529] bg-[#080808] px-3.5 py-2 text-sm text-[#F5F5F5] outline-none placeholder:text-[#55555C] focus:border-[#FF3B78]"
                  />

                  <input
                    type="text"
                    value={newDescription}
                    onChange={(e) => setNewDescription(e.target.value)}
                    placeholder="Description (optional)"
                    className="w-full rounded-lg border border-[#252529] bg-[#080808] px-3.5 py-2 text-sm text-[#F5F5F5] outline-none placeholder:text-[#55555C] focus:border-[#FF3B78]"
                  />

                  <div className="flex items-center justify-between gap-3">
                    <div className="inline-flex rounded-full border border-[#252529] bg-[#080808] p-0.5 text-xs">
                      <button
                        type="button"
                        onClick={() => setNewIsPublic(true)}
                        className={`rounded-full px-3 py-1 font-semibold ${
                          newIsPublic
                            ? "bg-[#FF3B78] text-white"
                            : "text-[#85858C]"
                        }`}
                      >
                        Public
                      </button>
                      <button
                        type="button"
                        onClick={() => setNewIsPublic(false)}
                        className={`rounded-full px-3 py-1 font-semibold ${
                          !newIsPublic
                            ? "bg-[#FF3B78] text-white"
                            : "text-[#85858C]"
                        }`}
                      >
                        Private
                      </button>
                    </div>

                    <button
                      type="submit"
                      disabled={!newName.trim() || creatingCollection}
                      className="rounded-full bg-[#FF3B78] px-4 py-1.5 text-xs font-bold text-white transition hover:bg-[#d92d67] disabled:opacity-50"
                    >
                      {creatingCollection ? "Creating..." : "Create & Add"}
                    </button>
                  </div>
                </form>
              )}
            </div>
          </div>
        </div>
      )}

      <SignInGate
        open={Boolean(gateAction)}
        action={gateAction || "continue"}
        onClose={() => setGateAction(null)}
      />
    </div>
  );
}
