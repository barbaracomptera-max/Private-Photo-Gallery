import React, { useState } from "react";
import { Folder, Pin, Star, Trash2, Edit2, Plus, ArrowRight, FolderPlus, ChevronRight } from "lucide-react";
import { Album } from "../types";

interface AlbumManagerProps {
  albums: Album[];
  selectedAlbumId: string | null;
  userRole: "admin" | "viewer";
  token: string;
  onAlbumSelected: (albumId: string | null) => void;
  onAlbumsUpdated: () => void;
}

export default function AlbumManager({
  albums,
  selectedAlbumId,
  userRole,
  token,
  onAlbumSelected,
  onAlbumsUpdated,
}: AlbumManagerProps) {
  const [isCreating, setIsCreating] = useState(false);
  const [newAlbumName, setNewAlbumName] = useState("");
  const [newParentId, setNewParentId] = useState("");
  const [editingAlbumId, setEditingAlbumId] = useState<string | null>(null);
  const [editingName, setEditingName] = useState("");

  const handleCreateAlbum = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newAlbumName.trim()) return;

    try {
      const response = await fetch("/api/albums", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          name: newAlbumName.trim(),
          parentId: newParentId || null,
        }),
      });

      if (!response.ok) throw new Error("Failed to create album");
      setNewAlbumName("");
      setNewParentId("");
      setIsCreating(false);
      onAlbumsUpdated();
    } catch (err) {
      alert("Error creating album.");
    }
  };

  const handleRenameAlbum = async (id: string) => {
    if (!editingName.trim()) return;

    try {
      const response = await fetch(`/api/albums/${id}`, {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ name: editingName.trim() }),
      });

      if (!response.ok) throw new Error("Rename failed");
      setEditingAlbumId(null);
      setEditingName("");
      onAlbumsUpdated();
    } catch (err) {
      alert("Error renaming album.");
    }
  };

  const handleTogglePin = async (album: Album) => {
    try {
      await fetch(`/api/albums/${album.id}`, {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ isPinned: !album.isPinned }),
      });
      onAlbumsUpdated();
    } catch (err) {}
  };

  const handleToggleFavorite = async (album: Album) => {
    try {
      await fetch(`/api/albums/${album.id}`, {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ isFavorite: !album.isFavorite }),
      });
      onAlbumsUpdated();
    } catch (err) {}
  };

  const handleDeleteAlbum = async (id: string, name: string) => {
    if (confirm(`Are you sure you want to delete album '${name}'? All sub-albums will be re-nested and photo references will remain safe in your main feed.`)) {
      try {
        const response = await fetch(`/api/albums/${id}`, {
          method: "DELETE",
          headers: { Authorization: `Bearer ${token}` },
        });

        if (!response.ok) throw new Error("Delete failed");
        if (selectedAlbumId === id) {
          onAlbumSelected(null);
        }
        onAlbumsUpdated();
      } catch (err) {
        alert("Error deleting album.");
      }
    }
  };

  // Build nested hierarchy
  const renderAlbumTree = (parentId: string | null, depth: number = 0) => {
    const levelAlbums = albums.filter((a) => a.parentId === parentId);
    if (levelAlbums.length === 0) return null;

    return (
      <div className={`space-y-1.5 ${depth > 0 ? "ml-4 pl-3.5 border-l border-gray-100 dark:border-gray-800" : ""}`}>
        {levelAlbums.map((album) => {
          const isSelected = selectedAlbumId === album.id;
          const hasChildren = albums.some((a) => a.parentId === album.id);

          return (
            <div key={album.id} className="space-y-1.5">
              <div
                className={`flex items-center justify-between p-2 rounded-xl group transition-all text-xs font-semibold ${
                  isSelected
                    ? "bg-blue-50 dark:bg-blue-900/20 text-blue-600 dark:text-blue-400"
                    : "text-gray-750 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-800/40"
                }`}
              >
                <div
                  onClick={() => onAlbumSelected(album.id)}
                  className="flex items-center gap-2.5 flex-1 cursor-pointer truncate py-0.5"
                >
                  <Folder
                    size={16}
                    className={isSelected ? "text-blue-500" : "text-gray-400 group-hover:text-gray-500"}
                  />
                  <div className="truncate">
                    {editingAlbumId === album.id ? (
                      <div
                        onClick={(e) => e.stopPropagation()}
                        className="flex items-center gap-1"
                      >
                        <input
                          type="text"
                          value={editingName}
                          onChange={(e) => setEditingName(e.target.value)}
                          className="px-1 border border-gray-300 dark:border-gray-700 bg-white dark:bg-gray-900 text-xs rounded text-gray-950 dark:text-white font-normal"
                          autoFocus
                        />
                        <button
                          onClick={() => handleRenameAlbum(album.id)}
                          className="text-[10px] bg-emerald-500 text-white px-1.5 py-0.5 rounded font-bold"
                        >
                          Save
                        </button>
                        <button
                          onClick={() => setEditingAlbumId(null)}
                          className="text-[10px] text-gray-400 hover:underline px-1"
                        >
                          X
                        </button>
                      </div>
                    ) : (
                      <span>{album.name}</span>
                    )}
                    <span className="text-[10px] text-gray-400 dark:text-gray-500 font-normal ml-2 font-mono">
                      ({album.photosCount || 0} photos)
                    </span>
                  </div>
                </div>

                {/* Inline admin album actions */}
                {userRole === "admin" && !editingAlbumId && (
                  <div className="opacity-0 group-hover:opacity-100 flex items-center gap-1.5 ml-2 transition-opacity duration-150">
                    <button
                      onClick={() => {
                        setEditingAlbumId(album.id);
                        setEditingName(album.name);
                      }}
                      className="p-1 hover:bg-gray-150 dark:hover:bg-gray-700 rounded text-gray-400 hover:text-gray-600 dark:hover:text-gray-200 transition-colors"
                      title="Rename"
                    >
                      <Edit2 size={11} />
                    </button>
                    <button
                      onClick={() => handleTogglePin(album)}
                      className={`p-1 hover:bg-gray-150 dark:hover:bg-gray-700 rounded transition-colors ${
                        album.isPinned ? "text-amber-500" : "text-gray-300 hover:text-gray-500"
                      }`}
                      title={album.isPinned ? "Unpin album" : "Pin album"}
                    >
                      <Pin size={11} fill={album.isPinned ? "currentColor" : "none"} />
                    </button>
                    <button
                      onClick={() => handleToggleFavorite(album)}
                      className={`p-1 hover:bg-gray-150 dark:hover:bg-gray-700 rounded transition-colors ${
                        album.isFavorite ? "text-rose-500" : "text-gray-300 hover:text-gray-500"
                      }`}
                      title={album.isFavorite ? "Remove from Favorites" : "Add to Favorites"}
                    >
                      <Star size={11} fill={album.isFavorite ? "currentColor" : "none"} />
                    </button>
                    <button
                      onClick={() => handleDeleteAlbum(album.id, album.name)}
                      className="p-1 hover:bg-red-50 dark:hover:bg-red-900/30 rounded text-gray-300 hover:text-red-500 transition-colors"
                      title="Delete album"
                    >
                      <Trash2 size={11} />
                    </button>
                  </div>
                )}
              </div>
              {hasChildren && renderAlbumTree(album.id, depth + 1)}
            </div>
          );
        })}
      </div>
    );
  };

  // Breadcrumbs generator for current selected album
  const renderBreadcrumbs = () => {
    if (!selectedAlbumId) return null;
    const path: Album[] = [];
    let currentId: string | null = selectedAlbumId;

    while (currentId) {
      const alb = albums.find((a) => a.id === currentId);
      if (alb) {
        path.unshift(alb);
        currentId = alb.parentId;
      } else {
        currentId = null;
      }
    }

    return (
      <div className="flex items-center flex-wrap gap-1.5 text-xs text-gray-400 font-medium mb-4 p-2.5 bg-gray-50 dark:bg-gray-900/30 rounded-xl border border-gray-100 dark:border-gray-800">
        <span
          onClick={() => onAlbumSelected(null)}
          className="hover:text-blue-500 cursor-pointer"
        >
          Gallery
        </span>
        {path.map((alb, index) => (
          <React.Fragment key={alb.id}>
            <ChevronRight size={12} className="text-gray-300" />
            <span
              onClick={() => {
                if (index < path.length - 1) onAlbumSelected(alb.id);
              }}
              className={`${
                index === path.length - 1
                  ? "text-gray-800 dark:text-white font-semibold"
                  : "hover:text-blue-500 cursor-pointer"
              }`}
            >
              {alb.name}
            </span>
          </React.Fragment>
        ))}
      </div>
    );
  };

  return (
    <div className="space-y-5">
      {/* Breadcrumbs for dynamic directory traversal navigation */}
      {renderBreadcrumbs()}

      {/* Creation Modal / Form for Admin */}
      {userRole === "admin" && (
        <div className="p-4 bg-gray-50/50 dark:bg-gray-900/20 border border-gray-100 dark:border-gray-800 rounded-2xl">
          {!isCreating ? (
            <button
              onClick={() => setIsCreating(true)}
              className="w-full py-2.5 px-3 border border-dashed border-gray-200 dark:border-gray-700 text-gray-500 hover:text-gray-700 dark:hover:text-gray-300 text-xs font-bold rounded-xl flex items-center justify-center gap-2 cursor-pointer hover:bg-white dark:hover:bg-gray-800/20 transition-all"
            >
              <FolderPlus size={15} /> Create Folder / Album
            </button>
          ) : (
            <form onSubmit={handleCreateAlbum} className="space-y-3.5">
              <div>
                <label className="block text-[10px] font-bold text-gray-400 uppercase tracking-wider mb-1">
                  Album Name
                </label>
                <input
                  type="text"
                  placeholder="e.g. Summer Vacation"
                  value={newAlbumName}
                  onChange={(e) => setNewAlbumName(e.target.value)}
                  className="w-full text-xs p-2.5 bg-white dark:bg-gray-800 border border-gray-250 dark:border-gray-750 text-gray-950 dark:text-white rounded-xl focus:outline-none focus:ring-1 focus:ring-blue-500"
                />
              </div>

              <div>
                <label className="block text-[10px] font-bold text-gray-400 uppercase tracking-wider mb-1">
                  Nested Parent (Optional)
                </label>
                <select
                  value={newParentId}
                  onChange={(e) => setNewParentId(e.target.value)}
                  className="w-full text-xs p-2.5 bg-white dark:bg-gray-800 border border-gray-250 dark:border-gray-750 text-gray-950 dark:text-white rounded-xl focus:outline-none focus:ring-1 focus:ring-blue-500"
                >
                  <option value="">(None - Top Level Album)</option>
                  {albums.map((alb) => (
                    <option key={alb.id} value={alb.id}>
                      {alb.name}
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => {
                    setIsCreating(false);
                    setNewAlbumName("");
                    setNewParentId("");
                  }}
                  className="flex-1 py-2 text-xs font-semibold text-gray-500 hover:bg-gray-150 dark:hover:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-lg"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="flex-1 py-2 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-lg"
                >
                  Create
                </button>
              </div>
            </form>
          )}
        </div>
      )}

      {/* Directory structure hierarchy */}
      <div className="space-y-3.5">
        <h3 className="text-[10px] font-bold text-gray-400 uppercase tracking-widest px-2">
          Folders Directory
        </h3>
        
        {albums.length === 0 ? (
          <p className="text-xs italic text-gray-400 dark:text-gray-500 text-center py-4">
            No albums created yet.
          </p>
        ) : (
          <div className="space-y-1.5 px-1.5">
            {/* Top level entries */}
            {renderAlbumTree(null)}
          </div>
        )}
      </div>
    </div>
  );
}
