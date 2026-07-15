import React, { useState, useEffect, useRef } from "react";
import {
  X,
  ChevronLeft,
  ChevronRight,
  ZoomIn,
  ZoomOut,
  RotateCw,
  Download,
  Play,
  Pause,
  Info,
  Trash2,
  Calendar,
  MapPin,
  Camera,
  Tag,
  Folder,
  Edit2,
  Check,
} from "lucide-react";
import { motion, AnimatePresence } from "motion/react";
import { Photo, Album, EXIFData } from "../types";

interface PhotoViewerProps {
  photo: Photo;
  token: string;
  userRole: "admin" | "viewer";
  downloadsEnabled: boolean;
  albums: Album[];
  onNext: () => void;
  onPrev: () => void;
  onClose: () => void;
  onPhotoUpdated: (updatedPhoto: Photo) => void;
  onPhotoDeleted: (photoId: string) => void;
}

export default function PhotoViewer({
  photo,
  token,
  userRole,
  downloadsEnabled,
  albums,
  onNext,
  onPrev,
  onClose,
  onPhotoUpdated,
  onPhotoDeleted,
}: PhotoViewerProps) {
  const [zoom, setZoom] = useState(1);
  const [rotation, setRotation] = useState(0);
  const [showInfo, setShowInfo] = useState(true);
  const [isPlaying, setIsPlaying] = useState(false);
  const [isEditing, setIsEditing] = useState(false);
  
  // Edit State
  const [editTitle, setEditTitle] = useState(photo.title);
  const [editDesc, setEditDesc] = useState(photo.description);
  const [editLocation, setEditLocation] = useState(photo.location);
  const [editCaptureDate, setEditCaptureDate] = useState(photo.captureDate ? photo.captureDate.substring(0, 10) : "");
  const [editAlbumId, setEditAlbumId] = useState(photo.albumId || "");
  const [editTagsString, setEditTagsString] = useState(photo.tags.join(", "));
  
  // Exif Edits
  const [editMake, setEditMake] = useState(photo.exif?.make || "");
  const [editModel, setEditModel] = useState(photo.exif?.model || "");
  const [editFNumber, setEditFNumber] = useState(photo.exif?.fNumber || "");
  const [editIso, setEditIso] = useState(photo.exif?.iso || "");
  const [editExpTime, setEditExpTime] = useState(photo.exif?.exposureTime || "");

  const slideshowTimerRef = useRef<NodeJS.Timeout | null>(null);

  // Sync edits when active photo changes
  useEffect(() => {
    setEditTitle(photo.title);
    setEditDesc(photo.description);
    setEditLocation(photo.location);
    setEditCaptureDate(photo.captureDate ? photo.captureDate.substring(0, 10) : "");
    setEditAlbumId(photo.albumId || "");
    setEditTagsString(photo.tags.join(", "));
    setEditMake(photo.exif?.make || "");
    setEditModel(photo.exif?.model || "");
    setEditFNumber(photo.exif?.fNumber || "");
    setEditIso(photo.exif?.iso || "");
    setEditExpTime(photo.exif?.exposureTime || "");
    
    // Reset transform on photo change
    setZoom(1);
    setRotation(0);
    setIsEditing(false);
  }, [photo]);

  // Keyboard Shortcuts
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
      else if (e.key === "ArrowRight") onNext();
      else if (e.key === "ArrowLeft") onPrev();
      else if (e.key === " ") {
        e.preventDefault();
        setIsPlaying((prev) => !prev);
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [onNext, onPrev, onClose]);

  // Slideshow Controller
  useEffect(() => {
    if (isPlaying) {
      slideshowTimerRef.current = setInterval(() => {
        onNext();
      }, 3500);
    } else {
      if (slideshowTimerRef.current) clearInterval(slideshowTimerRef.current);
    }
    return () => {
      if (slideshowTimerRef.current) clearInterval(slideshowTimerRef.current);
    };
  }, [isPlaying, onNext]);

  const handleZoomIn = () => setZoom((z) => Math.min(z + 0.25, 3));
  const handleZoomOut = () => setZoom((z) => Math.max(z - 0.25, 0.5));
  const handleRotate = () => setRotation((r) => (r + 90) % 360);

  const handleSaveMetadata = async () => {
    try {
      const parsedTags = editTagsString
        .split(",")
        .map((t) => t.trim())
        .filter((t) => t.length > 0);

      const response = await fetch(`/api/photos/${photo.id}`, {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          title: editTitle,
          description: editDesc,
          location: editLocation,
          albumId: editAlbumId || null,
          captureDate: editCaptureDate ? new Date(editCaptureDate).toISOString() : photo.captureDate,
          tags: parsedTags,
          exif: {
            make: editMake,
            model: editModel,
            fNumber: editFNumber,
            iso: editIso,
            exposureTime: editExpTime,
          },
        }),
      });

      if (!response.ok) throw new Error("Failed to update metadata");
      const updated = await response.json();
      onPhotoUpdated(updated);
      setIsEditing(false);
    } catch (err) {
      alert("Error updating metadata. Please check input parameters.");
    }
  };

  const handleDelete = async () => {
    const confirmMsg = photo.isDeleted
      ? "Are you sure you want to PERMANENTLY delete this photo from storage?"
      : "Move this photo to the Trash?";
    
    if (confirm(confirmMsg)) {
      try {
        const response = await fetch(`/api/photos/${photo.id}`, {
          method: "DELETE",
          headers: { Authorization: `Bearer ${token}` },
        });

        if (!response.ok) throw new Error("Delete failed");
        onPhotoDeleted(photo.id);
        onNext(); // Navigate to next image
      } catch (err) {
        alert("Failed to delete photo.");
      }
    }
  };

  const secureImageUrl = `/api/photos/${photo.id}/view?token=${token}`;
  const downloadUrl = `/api/photos/${photo.id}/download?token=${token}`;
  const canDownload = downloadsEnabled || userRole === "admin";

  return (
    <div className="fixed inset-0 z-50 flex bg-black overflow-hidden select-none">
      {/* Back drop slideshow pulse */}
      {isPlaying && (
        <div className="absolute top-4 left-1/2 transform -translate-x-1/2 bg-red-600/80 text-white font-mono text-[10px] font-bold tracking-widest uppercase px-3 py-1 rounded-full z-10 animate-pulse flex items-center gap-1.5 shadow-lg">
          <Play size={10} fill="currentColor" /> SLIDESHOW PLAYING
        </div>
      )}

      {/* Main Lightbox Viewport */}
      <div className="flex-1 flex flex-col relative h-full justify-between">
        {/* Gallery Overlay Toolbar */}
        <div className="absolute top-0 inset-x-0 bg-gradient-to-b from-black/70 to-transparent p-4 flex items-center justify-between z-10">
          <div className="flex items-center gap-2 text-white">
            <button
              onClick={onClose}
              className="p-2 hover:bg-white/10 rounded-full transition-colors cursor-pointer"
              title="Close Gallery (Esc)"
            >
              <X size={20} />
            </button>
            <div className="ml-2">
              <h4 className="text-sm font-semibold truncate max-w-[200px] sm:max-w-xs">
                {photo.title}
              </h4>
              <p className="text-[10px] text-gray-300 font-mono">
                {photo.filename}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1 sm:gap-2 text-white">
            <button
              onClick={() => setIsPlaying(!isPlaying)}
              className="p-2 hover:bg-white/10 rounded-full transition-colors cursor-pointer"
              title={isPlaying ? "Pause Slideshow" : "Start Slideshow"}
            >
              {isPlaying ? <Pause size={18} /> : <Play size={18} />}
            </button>
            <button
              onClick={handleZoomIn}
              className="p-2 hover:bg-white/10 rounded-full transition-colors cursor-pointer"
              title="Zoom In"
            >
              <ZoomIn size={18} />
            </button>
            <button
              onClick={handleZoomOut}
              className="p-2 hover:bg-white/10 rounded-full transition-colors cursor-pointer"
              title="Zoom Out"
            >
              <ZoomOut size={18} />
            </button>
            <button
              onClick={handleRotate}
              className="p-2 hover:bg-white/10 rounded-full transition-colors cursor-pointer"
              title="Rotate Clockwise"
            >
              <RotateCw size={18} />
            </button>
            
            {canDownload && (
              <a
                href={downloadUrl}
                download={photo.filename}
                className="p-2 hover:bg-white/10 rounded-full transition-colors flex items-center justify-center text-white cursor-pointer"
                title="Download Photo"
              >
                <Download size={18} />
              </a>
            )}

            {userRole === "admin" && (
              <button
                onClick={handleDelete}
                className="p-2 hover:bg-red-900/30 text-red-400 hover:text-red-300 rounded-full transition-all cursor-pointer"
                title="Delete Photo / Trash"
              >
                <Trash2 size={18} />
              </button>
            )}

            <button
              onClick={() => setShowInfo(!showInfo)}
              className={`p-2 rounded-full transition-colors cursor-pointer ${
                showInfo ? "bg-white/20 hover:bg-white/30" : "hover:bg-white/10"
              }`}
              title="Info Panel"
            >
              <Info size={18} />
            </button>
          </div>
        </div>

        {/* Big Centered Photo Viewport */}
        <div className="flex-1 flex items-center justify-center p-4 relative">
          {/* Navigation Arrows */}
          <button
            onClick={onPrev}
            className="absolute left-4 p-3 bg-black/40 hover:bg-black/60 hover:scale-105 active:scale-95 text-white rounded-full transition-all z-10 cursor-pointer border border-white/5"
          >
            <ChevronLeft size={24} />
          </button>

          <div className="max-w-full max-h-full flex items-center justify-center overflow-hidden">
            <motion.img
              key={photo.id}
              src={secureImageUrl}
              alt={photo.title}
              referrerPolicy="no-referrer"
              className="max-w-full max-h-[82vh] object-contain shadow-2xl transition-transform duration-200 pointer-events-none"
              style={{
                transform: `scale(${zoom}) rotate(${rotation}deg)`,
              }}
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              transition={{ duration: 0.25 }}
            />
          </div>

          <button
            onClick={onNext}
            className="absolute right-4 p-3 bg-black/40 hover:bg-black/60 hover:scale-105 active:scale-95 text-white rounded-full transition-all z-10 cursor-pointer border border-white/5"
          >
            <ChevronRight size={24} />
          </button>
        </div>

        {/* Thumbnail Preview bar at bottom */}
        <div className="bg-black/80 border-t border-white/5 py-3 px-4 flex justify-center text-xs font-mono text-gray-400">
          File Size: {(photo.fileSize / (1024 * 1024)).toFixed(2)} MB &nbsp;|&nbsp; Resolution: {photo.resolution} &nbsp;|&nbsp; Type: {photo.mimeType.split("/")[1].toUpperCase()}
        </div>
      </div>

      {/* Information Panel (Google Photos Style Sidebar) */}
      <AnimatePresence>
        {showInfo && (
          <motion.div
            initial={{ x: 350, opacity: 0 }}
            animate={{ x: 0, opacity: 1 }}
            exit={{ x: 350, opacity: 0 }}
            transition={{ type: "spring", damping: 25 }}
            className="w-full sm:w-[360px] bg-white dark:bg-gray-850 h-full border-l border-gray-100 dark:border-gray-700/60 shadow-2xl flex flex-col z-20 text-gray-800 dark:text-gray-200"
          >
            {/* Sidebar Header */}
            <div className="p-4 border-b border-gray-100 dark:border-gray-700 flex items-center justify-between">
              <h3 className="font-bold text-gray-900 dark:text-white flex items-center gap-1.5 text-sm uppercase tracking-wider">
                <Info size={16} /> Image Information
              </h3>
              <div className="flex items-center gap-2">
                {userRole === "admin" && !isEditing && (
                  <button
                    onClick={() => setIsEditing(true)}
                    className="p-1.5 text-gray-400 hover:text-blue-500 rounded-lg hover:bg-gray-100 dark:hover:bg-gray-800 transition-colors"
                    title="Edit Metadata"
                  >
                    <Edit2 size={15} />
                  </button>
                )}
                <button
                  onClick={() => setShowInfo(false)}
                  className="p-1 text-gray-400 hover:text-gray-600 dark:hover:text-gray-300 rounded-lg hover:bg-gray-100 dark:hover:bg-gray-800"
                >
                  <X size={18} />
                </button>
              </div>
            </div>

            {/* Content list */}
            <div className="flex-1 overflow-y-auto p-5 space-y-6">
              {isEditing ? (
                /* EDIT METADATA INTERFACE (Admin only) */
                <div className="space-y-4">
                  <div>
                    <label className="block text-xs font-bold text-gray-500 uppercase tracking-wider mb-1">
                      Title
                    </label>
                    <input
                      type="text"
                      value={editTitle}
                      onChange={(e) => setEditTitle(e.target.value)}
                      className="w-full text-sm p-2 border border-gray-200 dark:border-gray-700 rounded-lg bg-gray-50 dark:bg-gray-900 text-gray-900 dark:text-white focus:outline-none focus:border-blue-500"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-gray-500 uppercase tracking-wider mb-1">
                      Description
                    </label>
                    <textarea
                      value={editDesc}
                      onChange={(e) => setEditDesc(e.target.value)}
                      rows={3}
                      className="w-full text-sm p-2 border border-gray-200 dark:border-gray-700 rounded-lg bg-gray-50 dark:bg-gray-900 text-gray-900 dark:text-white focus:outline-none focus:border-blue-500 resize-none"
                      placeholder="Add photo description..."
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-gray-500 uppercase tracking-wider mb-1">
                      Album
                    </label>
                    <select
                      value={editAlbumId}
                      onChange={(e) => setEditAlbumId(e.target.value)}
                      className="w-full text-sm p-2 border border-gray-200 dark:border-gray-700 rounded-lg bg-gray-50 dark:bg-gray-900 text-gray-900 dark:text-white focus:outline-none focus:border-blue-500"
                    >
                      <option value="">(None - Root)</option>
                      {albums.map((alb) => (
                        <option key={alb.id} value={alb.id}>
                          {alb.name}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-gray-500 uppercase tracking-wider mb-1">
                      Location
                    </label>
                    <input
                      type="text"
                      value={editLocation}
                      onChange={(e) => setEditLocation(e.target.value)}
                      className="w-full text-sm p-2 border border-gray-200 dark:border-gray-700 rounded-lg bg-gray-50 dark:bg-gray-900 text-gray-900 dark:text-white focus:outline-none focus:border-blue-500"
                      placeholder="e.g. San Francisco, CA"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-gray-500 uppercase tracking-wider mb-1">
                      Capture Date
                    </label>
                    <input
                      type="date"
                      value={editCaptureDate}
                      onChange={(e) => setEditCaptureDate(e.target.value)}
                      className="w-full text-sm p-2 border border-gray-200 dark:border-gray-700 rounded-lg bg-gray-50 dark:bg-gray-900 text-gray-900 dark:text-white focus:outline-none focus:border-blue-500"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-gray-500 uppercase tracking-wider mb-1">
                      Tags (Comma Separated)
                    </label>
                    <input
                      type="text"
                      value={editTagsString}
                      onChange={(e) => setEditTagsString(e.target.value)}
                      className="w-full text-sm p-2 border border-gray-200 dark:border-gray-700 rounded-lg bg-gray-50 dark:bg-gray-900 text-gray-900 dark:text-white focus:outline-none focus:border-blue-500"
                      placeholder="tag1, tag2, holiday"
                    />
                  </div>

                  <div className="pt-2 border-t border-gray-100 dark:border-gray-700 space-y-3">
                    <span className="block text-xs font-bold text-gray-500 uppercase tracking-wider">
                      EXIF Camera Overrides
                    </span>
                    <div className="grid grid-cols-2 gap-2">
                      <input
                        type="text"
                        placeholder="Camera Brand"
                        value={editMake}
                        onChange={(e) => setEditMake(e.target.value)}
                        className="text-xs p-1.5 border border-gray-200 dark:border-gray-700 rounded bg-transparent text-gray-900 dark:text-white"
                      />
                      <input
                        type="text"
                        placeholder="Camera Model"
                        value={editModel}
                        onChange={(e) => setEditModel(e.target.value)}
                        className="text-xs p-1.5 border border-gray-200 dark:border-gray-700 rounded bg-transparent text-gray-900 dark:text-white"
                      />
                    </div>
                    <div className="grid grid-cols-3 gap-1.5">
                      <input
                        type="text"
                        placeholder="Aperture (f/2.8)"
                        value={editFNumber}
                        onChange={(e) => setEditFNumber(e.target.value)}
                        className="text-xs p-1 border border-gray-200 dark:border-gray-700 rounded bg-transparent text-gray-900 dark:text-white"
                      />
                      <input
                        type="text"
                        placeholder="ISO (800)"
                        value={editIso}
                        onChange={(e) => setEditIso(e.target.value)}
                        className="text-xs p-1 border border-gray-200 dark:border-gray-700 rounded bg-transparent text-gray-900 dark:text-white"
                      />
                      <input
                        type="text"
                        placeholder="Exposure (1/120)"
                        value={editExpTime}
                        onChange={(e) => setEditExpTime(e.target.value)}
                        className="text-xs p-1 border border-gray-200 dark:border-gray-700 rounded bg-transparent text-gray-900 dark:text-white"
                      />
                    </div>
                  </div>

                  <div className="pt-4 flex gap-2">
                    <button
                      onClick={() => setIsEditing(false)}
                      className="flex-1 py-2 text-xs font-semibold text-gray-500 hover:bg-gray-100 dark:hover:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-lg cursor-pointer"
                    >
                      Cancel
                    </button>
                    <button
                      onClick={handleSaveMetadata}
                      className="flex-1 py-2 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-lg cursor-pointer flex items-center justify-center gap-1"
                    >
                      <Check size={12} /> Save
                    </button>
                  </div>
                </div>
              ) : (
                /* REGULAR METADATA DISPLAY */
                <div className="space-y-6">
                  {/* Title & Description */}
                  <div>
                    <h2 className="text-lg font-bold text-gray-900 dark:text-white">
                      {photo.title}
                    </h2>
                    {photo.description ? (
                      <p className="text-sm text-gray-600 dark:text-gray-400 mt-2 leading-relaxed">
                        {photo.description}
                      </p>
                    ) : (
                      <p className="text-xs italic text-gray-400 dark:text-gray-500 mt-2">
                        No description provided
                      </p>
                    )}
                  </div>

                  {/* Metadata Icons lists */}
                  <div className="space-y-4 border-t border-b border-gray-100 dark:border-gray-700/60 py-4">
                    {/* Capture Date */}
                    <div className="flex items-start gap-3">
                      <Calendar className="text-gray-400 shrink-0 mt-0.5" size={16} />
                      <div>
                        <span className="block text-xs font-semibold text-gray-500">
                          Date Captured
                        </span>
                        <span className="text-sm text-gray-800 dark:text-gray-200">
                          {photo.captureDate
                            ? new Date(photo.captureDate).toLocaleDateString("en-US", {
                                weekday: "long",
                                year: "numeric",
                                month: "long",
                                day: "numeric",
                              })
                            : "Unknown date"}
                        </span>
                      </div>
                    </div>

                    {/* Album */}
                    <div className="flex items-start gap-3">
                      <Folder className="text-gray-400 shrink-0 mt-0.5" size={16} />
                      <div>
                        <span className="block text-xs font-semibold text-gray-500">
                          Album Location
                        </span>
                        <span className="text-sm text-gray-800 dark:text-gray-200">
                          {photo.albumId
                            ? albums.find((a) => a.id === photo.albumId)?.name || "Private Album"
                            : "Root / No Album"}
                        </span>
                      </div>
                    </div>

                    {/* Location */}
                    {photo.location && (
                      <div className="flex items-start gap-3">
                        <MapPin className="text-gray-400 shrink-0 mt-0.5" size={16} />
                        <div>
                          <span className="block text-xs font-semibold text-gray-500">
                            Location
                          </span>
                          <span className="text-sm text-gray-850 dark:text-gray-200">
                            {photo.location}
                          </span>
                        </div>
                      </div>
                    )}
                  </div>

                  {/* EXIF Details */}
                  <div className="space-y-3">
                    <h4 className="text-xs font-bold text-gray-400 uppercase tracking-wider flex items-center gap-1">
                      <Camera size={14} /> Camera Details
                    </h4>
                    {photo.exif?.model || photo.exif?.make ? (
                      <div className="bg-gray-50 dark:bg-gray-900/40 p-3 rounded-xl space-y-2 border border-gray-100 dark:border-gray-800 text-xs">
                        <div className="flex justify-between">
                          <span className="text-gray-500">Camera</span>
                          <span className="font-semibold text-gray-800 dark:text-gray-200">
                            {photo.exif.make || ""} {photo.exif.model || ""}
                          </span>
                        </div>
                        {photo.exif.fNumber && (
                          <div className="flex justify-between">
                            <span className="text-gray-500">Aperture</span>
                            <span className="font-mono">{photo.exif.fNumber}</span>
                          </div>
                        )}
                        {photo.exif.iso && (
                          <div className="flex justify-between">
                            <span className="text-gray-500">ISO</span>
                            <span className="font-mono">{photo.exif.iso}</span>
                          </div>
                        )}
                        {photo.exif.exposureTime && (
                          <div className="flex justify-between">
                            <span className="text-gray-500">Shutter Speed</span>
                            <span className="font-mono">{photo.exif.exposureTime}</span>
                          </div>
                        )}
                      </div>
                    ) : (
                      <p className="text-xs text-gray-400 dark:text-gray-500 italic">
                        No camera EXIF metadata stored
                      </p>
                    )}
                  </div>

                  {/* Tags */}
                  <div className="space-y-2">
                    <h4 className="text-xs font-bold text-gray-400 uppercase tracking-wider flex items-center gap-1">
                      <Tag size={14} /> Tags
                    </h4>
                    {photo.tags.length > 0 ? (
                      <div className="flex flex-wrap gap-1.5 pt-1">
                        {photo.tags.map((tag) => (
                          <span
                            key={tag}
                            className="text-[10px] font-bold bg-gray-100 dark:bg-gray-800 text-gray-600 dark:text-gray-400 px-2.5 py-1 rounded-full border border-gray-200 dark:border-gray-700"
                          >
                            #{tag}
                          </span>
                        ))}
                      </div>
                    ) : (
                      <p className="text-xs text-gray-400 dark:text-gray-500 italic">
                        No tags attached
                      </p>
                    )}
                  </div>
                </div>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
