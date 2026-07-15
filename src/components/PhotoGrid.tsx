import React, { useState } from "react";
import {
  Grid,
  Check,
  FolderOpen,
  Trash,
  MoveRight,
  Copy,
  Calendar,
  MapPin,
  Star,
  Download,
  Square,
  CheckSquare,
  ChevronDown,
} from "lucide-react";
import { Photo, Album, GridSize } from "../types";

interface PhotoGridProps {
  photos: Photo[];
  albums: Album[];
  selectedAlbumId: string | null;
  gridSize: GridSize;
  token: string;
  userRole: "admin" | "viewer";
  downloadsEnabled: boolean;
  onPhotoClick: (photo: Photo) => void;
  onPhotosUpdated: () => void;
}

export default function PhotoGrid({
  photos,
  albums,
  selectedAlbumId,
  gridSize,
  token,
  userRole,
  downloadsEnabled,
  onPhotoClick,
  onPhotosUpdated,
}: PhotoGridProps) {
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [showBulkAlbumDropdown, setShowBulkAlbumDropdown] = useState<"move" | "copy" | null>(null);
  const [bulkRenameVal, setBulkRenameVal] = useState("");
  const [isBulkRenaming, setIsBulkRenaming] = useState(false);

  const handleSelectPhoto = (e: React.MouseEvent, id: string) => {
    e.stopPropagation();
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((pId) => pId !== id) : [...prev, id]
    );
  };

  const handleSelectAll = () => {
    if (selectedIds.length === photos.length) {
      setSelectedIds([]);
    } else {
      setSelectedIds(photos.map((p) => p.id));
    }
  };

  const handleToggleFavorite = async (e: React.MouseEvent, photo: Photo) => {
    e.stopPropagation();
    if (userRole !== "admin") return;

    try {
      const response = await fetch(`/api/photos/${photo.id}`, {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ isFavorite: !photo.isFavorite }),
      });
      if (response.ok) onPhotosUpdated();
    } catch (err) {}
  };

  // Bulk Actions
  const handleBulkMove = async (albumId: string | null) => {
    if (selectedIds.length === 0) return;

    try {
      const response = await fetch("/api/photos/bulk-move", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ photoIds: selectedIds, albumId }),
      });

      if (!response.ok) throw new Error("Bulk move failed");
      setSelectedIds([]);
      setShowBulkAlbumDropdown(null);
      onPhotosUpdated();
      alert("Photos successfully moved!");
    } catch (err) {
      alert("Failed to move photos.");
    }
  };

  const handleBulkCopy = async (albumId: string | null) => {
    if (selectedIds.length === 0) return;

    try {
      const response = await fetch("/api/photos/bulk-copy", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ photoIds: selectedIds, albumId }),
      });

      if (!response.ok) throw new Error("Bulk copy failed");
      setSelectedIds([]);
      setShowBulkAlbumDropdown(null);
      onPhotosUpdated();
      alert("Photos successfully copied!");
    } catch (err) {
      alert("Failed to copy photos.");
    }
  };

  const handleBulkDelete = async (permanent: boolean) => {
    if (selectedIds.length === 0) return;
    const confirmMsg = permanent
      ? `Are you sure you want to PERMANENTLY delete these ${selectedIds.length} photos? This cannot be undone.`
      : `Move these ${selectedIds.length} photos to the Trash?`;

    if (confirm(confirmMsg)) {
      try {
        const response = await fetch("/api/photos/bulk-delete", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({ photoIds: selectedIds, permanent }),
        });

        if (!response.ok) throw new Error("Bulk delete failed");
        setSelectedIds([]);
        onPhotosUpdated();
        alert(permanent ? "Photos deleted permanently." : "Photos moved to trash.");
      } catch (err) {
        alert("Failed to delete photos.");
      }
    }
  };

  const handleBulkRestore = async () => {
    if (selectedIds.length === 0) return;

    try {
      const response = await fetch("/api/photos/bulk-restore", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ photoIds: selectedIds }),
      });

      if (!response.ok) throw new Error("Bulk restore failed");
      setSelectedIds([]);
      onPhotosUpdated();
      alert("Photos successfully restored!");
    } catch (err) {
      alert("Failed to restore photos.");
    }
  };

  const handleBulkRenameSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!bulkRenameVal.trim() || selectedIds.length === 0) return;

    try {
      const response = await fetch("/api/photos/bulk-rename", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ photoIds: selectedIds, baseTitle: bulkRenameVal.trim() }),
      });

      if (!response.ok) throw new Error("Bulk rename failed");
      setSelectedIds([]);
      setBulkRenameVal("");
      setIsBulkRenaming(false);
      onPhotosUpdated();
      alert("Photos successfully renamed in sequence!");
    } catch (err) {
      alert("Failed to rename photos.");
    }
  };

  // Grid styling selection helper
  const getGridClasses = () => {
    switch (gridSize) {
      case "small":
        return "grid grid-cols-3 sm:grid-cols-4 md:grid-cols-6 lg:grid-cols-8 xl:grid-cols-10 gap-1.5";
      case "large":
        return "grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 xl:grid-cols-4 gap-6";
      case "masonry":
        return "columns-2 sm:columns-3 md:columns-4 lg:columns-5 xl:columns-6 gap-3 space-y-3";
      case "normal":
      default:
        return "grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-4";
    }
  };

  const isTrashFeed = photos.length > 0 && photos[0].isDeleted;

  return (
    <div className="space-y-6">
      {/* Grid Selection Toolbar / Info bar */}
      <div className="flex justify-between items-center bg-gray-50 dark:bg-gray-900/10 border border-gray-100 dark:border-gray-800 p-3.5 rounded-2xl">
        <span className="text-xs text-gray-400 font-mono">
          Showing {photos.length} item{photos.length !== 1 && "s"} in feed
        </span>
        
        {photos.length > 0 && (
          <div className="flex items-center gap-3">
            <button
              onClick={handleSelectAll}
              className="text-xs font-semibold text-gray-500 dark:text-gray-400 hover:text-blue-500 flex items-center gap-1.5 focus:outline-none"
            >
              {selectedIds.length === photos.length ? (
                <>
                  <Square size={13} /> Deselect All
                </>
              ) : (
                <>
                  <CheckSquare size={13} /> Select All
                </>
              )}
            </button>
          </div>
        )}
      </div>

      {/* Main Grid display viewport */}
      {photos.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-20 bg-gray-50/50 dark:bg-gray-900/10 rounded-2xl border border-dashed border-gray-200 dark:border-gray-700 p-8 text-center">
          <div className="w-14 h-14 rounded-full bg-gray-100 dark:bg-gray-800 flex items-center justify-center text-gray-400 dark:text-gray-500 mb-3">
            <Grid size={22} />
          </div>
          <h4 className="text-sm font-bold text-gray-750 dark:text-gray-300">
            No Photos Found
          </h4>
          <p className="text-xs text-gray-400 max-w-sm mt-1 leading-relaxed">
            There are no photos matching this collection or filter. Upload some or clear filter settings.
          </p>
        </div>
      ) : gridSize === "masonry" ? (
        /* MASONRY FLOW COLUMN LAYOUT */
        <div className={getGridClasses()}>
          {photos.map((photo) => {
            const isSelected = selectedIds.includes(photo.id);
            return (
              <div
                key={photo.id}
                onClick={() => onPhotoClick(photo)}
                className={`break-inside-avoid relative rounded-2xl overflow-hidden cursor-pointer shadow-sm group border transition-all duration-350 ${
                  isSelected
                    ? "ring-4 ring-blue-500 border-blue-500"
                    : "border-gray-100 dark:border-gray-800"
                }`}
              >
                <img
                  src={`/api/photos/${photo.id}/thumbnail?token=${token}`}
                  alt={photo.title}
                  loading="lazy"
                  referrerPolicy="no-referrer"
                  className="w-full h-auto object-cover transition-transform duration-350 ease-out group-hover:scale-103"
                />

                {/* Overlays */}
                <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/20 to-black/40 opacity-0 group-hover:opacity-100 transition-opacity duration-200 flex flex-col justify-between p-3.5 text-white">
                  {/* Select button top right */}
                  <div className="flex items-center justify-between">
                    <button
                      onClick={(e) => handleSelectPhoto(e, photo.id)}
                      className={`p-1.5 rounded-lg border transition-all ${
                        isSelected
                          ? "bg-blue-600 border-blue-600 text-white scale-105"
                          : "bg-black/30 border-white/20 hover:bg-black/50 text-white"
                      }`}
                    >
                      <Check size={12} />
                    </button>

                    {userRole === "admin" && (
                      <button
                        onClick={(e) => handleToggleFavorite(e, photo)}
                        className={`p-1.5 rounded-lg hover:scale-105 transition-all bg-black/30 border border-white/10 text-white ${
                          photo.isFavorite ? "text-amber-400" : ""
                        }`}
                      >
                        <Star size={12} fill={photo.isFavorite ? "currentColor" : "none"} />
                      </button>
                    )}
                  </div>

                  {/* Title & metadata bottom */}
                  <div className="space-y-1">
                    <h5 className="text-xs font-bold truncate tracking-tight">{photo.title}</h5>
                    <div className="flex gap-2 text-[9px] text-gray-300 font-mono">
                      <span className="flex items-center gap-0.5">
                        <Calendar size={9} /> {new Date(photo.captureDate).toLocaleDateString()}
                      </span>
                      {photo.location && (
                        <span className="flex items-center gap-0.5 truncate max-w-[80px]">
                          <MapPin size={9} /> {photo.location}
                        </span>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        /* STANDARD UNIFORM SIZED GRID */
        <div className={getGridClasses()}>
          {photos.map((photo) => {
            const isSelected = selectedIds.includes(photo.id);
            const isSmall = gridSize === "small";

            return (
              <div
                key={photo.id}
                onClick={() => onPhotoClick(photo)}
                className={`relative rounded-2xl overflow-hidden cursor-pointer shadow-xs border transition-all duration-300 aspect-square group ${
                  isSelected
                    ? "ring-4 ring-blue-500 border-blue-500"
                    : "border-gray-100 dark:border-gray-800"
                }`}
              >
                <img
                  src={`/api/photos/${photo.id}/thumbnail?token=${token}`}
                  alt={photo.title}
                  loading="lazy"
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover transition-transform duration-500 ease-out group-hover:scale-105"
                />

                {/* Grid hover Overlays */}
                <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/20 to-black/30 opacity-0 group-hover:opacity-100 transition-opacity duration-200 flex flex-col justify-between p-3.5 text-white">
                  {/* Select checkboxes top */}
                  <div className="flex items-center justify-between">
                    <button
                      onClick={(e) => handleSelectPhoto(e, photo.id)}
                      className={`p-1.5 rounded-lg border transition-all ${
                        isSelected
                          ? "bg-blue-600 border-blue-600 text-white scale-105 shadow-md"
                          : "bg-black/30 border-white/20 hover:bg-black/50 text-white"
                      }`}
                    >
                      <Check size={12} />
                    </button>

                    {userRole === "admin" && (
                      <button
                        onClick={(e) => handleToggleFavorite(e, photo)}
                        className={`p-1.5 rounded-lg hover:scale-105 transition-all bg-black/30 border border-white/10 text-white ${
                          photo.isFavorite ? "text-amber-400" : ""
                        }`}
                      >
                        <Star size={12} fill={photo.isFavorite ? "currentColor" : "none"} />
                      </button>
                    )}
                  </div>

                  {/* Metadatas bottom */}
                  {!isSmall && (
                    <div className="space-y-1">
                      <h5 className="text-xs font-bold truncate tracking-tight">{photo.title}</h5>
                      <div className="flex gap-2 text-[9px] text-gray-300 font-mono">
                        <span className="flex items-center gap-0.5">
                          <Calendar size={9} /> {new Date(photo.captureDate).toLocaleDateString()}
                        </span>
                        {photo.location && (
                          <span className="flex items-center gap-0.5 truncate max-w-[80px]">
                            <MapPin size={9} /> {photo.location}
                          </span>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* FIXED FLOATING ACTION PANEL FOR BULK OPERATIONS (Admin only!) */}
      {selectedIds.length > 0 && userRole === "admin" && (
        <div className="fixed bottom-6 left-1/2 transform -translate-x-1/2 bg-gray-900/95 dark:bg-gray-950/95 backdrop-blur-md text-white px-5 py-4 rounded-2xl shadow-2xl flex items-center gap-5 z-40 border border-white/10 w-[95%] max-w-2xl justify-between flex-wrap text-xs font-semibold">
          <div className="flex items-center gap-3">
            <span className="bg-blue-500 text-white px-2.5 py-1 rounded-lg text-[10px] font-bold shadow-lg shadow-blue-500/15">
              {selectedIds.length} Checked
            </span>
            <button
              onClick={() => setSelectedIds([])}
              className="text-gray-400 hover:text-white underline text-[10px]"
            >
              Clear
            </button>
          </div>

          <div className="flex items-center gap-2.5 flex-wrap">
            {isTrashFeed ? (
              /* TRASH BULK CONTROLS */
              <>
                <button
                  onClick={handleBulkRestore}
                  className="bg-emerald-600 hover:bg-emerald-700 px-3 py-2 rounded-xl transition-all flex items-center gap-1 hover:scale-102 cursor-pointer text-[10px]"
                >
                  <FolderOpen size={12} /> Restore Photos
                </button>
                <button
                  onClick={() => handleBulkDelete(true)}
                  className="bg-red-600 hover:bg-red-700 px-3 py-2 rounded-xl transition-all flex items-center gap-1 hover:scale-102 cursor-pointer text-[10px]"
                >
                  <Trash size={12} /> Delete Permanently
                </button>
              </>
            ) : (
              /* ACTIVE PHOTOS BULK CONTROLS */
              <>
                {/* Bulk Move Dropdown */}
                <div className="relative">
                  <button
                    onClick={() =>
                      setShowBulkAlbumDropdown((prev) => (prev === "move" ? null : "move"))
                    }
                    className="bg-white/10 hover:bg-white/15 px-3 py-2 rounded-xl transition-all flex items-center gap-1 text-[10px]"
                  >
                    <MoveRight size={12} /> Move to... <ChevronDown size={10} />
                  </button>

                  {showBulkAlbumDropdown === "move" && (
                    <div className="absolute bottom-11 right-0 bg-gray-800 border border-white/10 p-1.5 rounded-xl shadow-xl w-48 space-y-1 text-white text-[11px] z-50">
                      <span className="block text-[9px] text-gray-400 font-bold uppercase p-1">
                        Move photos to:
                      </span>
                      <button
                        onClick={() => handleBulkMove(null)}
                        className="w-full text-left p-1.5 hover:bg-white/10 rounded-lg text-xs"
                      >
                        (None - Root Gallery)
                      </button>
                      {albums.map((alb) => (
                        <button
                          key={alb.id}
                          onClick={() => handleBulkMove(alb.id)}
                          className="w-full text-left p-1.5 hover:bg-white/10 rounded-lg text-xs truncate block"
                        >
                          {alb.name}
                        </button>
                      ))}
                    </div>
                  )}
                </div>

                {/* Bulk Copy Dropdown */}
                <div className="relative">
                  <button
                    onClick={() =>
                      setShowBulkAlbumDropdown((prev) => (prev === "copy" ? null : "copy"))
                    }
                    className="bg-white/10 hover:bg-white/15 px-3 py-2 rounded-xl transition-all flex items-center gap-1 text-[10px]"
                  >
                    <Copy size={12} /> Copy to... <ChevronDown size={10} />
                  </button>

                  {showBulkAlbumDropdown === "copy" && (
                    <div className="absolute bottom-11 right-0 bg-gray-800 border border-white/10 p-1.5 rounded-xl shadow-xl w-48 space-y-1 text-white text-[11px] z-50">
                      <span className="block text-[9px] text-gray-400 font-bold uppercase p-1">
                        Copy photos to:
                      </span>
                      <button
                        onClick={() => handleBulkCopy(null)}
                        className="w-full text-left p-1.5 hover:bg-white/10 rounded-lg text-xs"
                      >
                        (None - Root Gallery)
                      </button>
                      {albums.map((alb) => (
                        <button
                          key={alb.id}
                          onClick={() => handleBulkCopy(alb.id)}
                          className="w-full text-left p-1.5 hover:bg-white/10 rounded-lg text-xs truncate block"
                        >
                          {alb.name}
                        </button>
                      ))}
                    </div>
                  )}
                </div>

                {/* Bulk Rename */}
                {isBulkRenaming ? (
                  <form onSubmit={handleBulkRenameSubmit} className="inline-flex gap-1.5 items-center">
                    <input
                      type="text"
                      placeholder="Summer Trip"
                      value={bulkRenameVal}
                      onChange={(e) => setBulkRenameVal(e.target.value)}
                      className="p-1 border border-white/20 rounded bg-gray-800 text-[10px] w-28 text-white focus:outline-none"
                      autoFocus
                    />
                    <button
                      type="submit"
                      className="text-[10px] text-emerald-400 hover:underline font-bold"
                    >
                      Save
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setIsBulkRenaming(false);
                        setBulkRenameVal("");
                      }}
                      className="text-[10px] text-gray-400 hover:underline"
                    >
                      X
                    </button>
                  </form>
                ) : (
                  <button
                    onClick={() => setIsBulkRenaming(true)}
                    className="bg-white/10 hover:bg-white/15 px-3 py-2 rounded-xl transition-all text-[10px]"
                  >
                    Rename
                  </button>
                )}

                {/* Trash */}
                <button
                  onClick={() => handleBulkDelete(false)}
                  className="bg-red-600 hover:bg-red-700 px-3 py-2 rounded-xl transition-all flex items-center gap-1 cursor-pointer text-[10px]"
                >
                  <Trash size={12} /> Move to Trash
                </button>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
