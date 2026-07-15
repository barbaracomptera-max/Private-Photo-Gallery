import React, { useState, useRef } from "react";
import { Upload, X, CheckCircle, AlertTriangle, Image, Loader } from "lucide-react";
import { motion, AnimatePresence } from "motion/react";
import { Album } from "../types";

interface PhotoUploaderProps {
  token: string;
  albums: Album[];
  selectedAlbumId: string | null;
  onUploadComplete: () => void;
  onClose: () => void;
}

interface UploadTask {
  id: string;
  file: File;
  title: string;
  status: "queued" | "thumbnailing" | "uploading" | "done" | "failed";
  progress: number;
  error?: string;
  resolution?: string;
}

export default function PhotoUploader({
  token,
  albums,
  selectedAlbumId,
  onUploadComplete,
  onClose,
}: PhotoUploaderProps) {
  const [tasks, setTasks] = useState<UploadTask[]>([]);
  const [targetAlbumId, setTargetAlbumId] = useState<string>(selectedAlbumId || "");
  const [isUploading, setIsUploading] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const dragCounterRef = useRef(0);
  const [isDragging, setIsDragging] = useState(false);

  // Helper to read image resolution & generate thumbnail client-side
  const processImageFile = (task: UploadTask): Promise<{ thumbnail: Blob; resolution: string }> => {
    return new Promise((resolve, reject) => {
      const img = new window.Image();
      const objectUrl = URL.createObjectURL(task.file);
      
      img.onload = () => {
        const resolution = `${img.naturalWidth}x${img.naturalHeight}`;
        
        // Generate Thumbnail using HTML5 Canvas
        const canvas = document.createElement("canvas");
        const max_size = 400;
        let w = img.naturalWidth;
        let h = img.naturalHeight;
        
        if (w > h) {
          if (w > max_size) {
            h *= max_size / w;
            w = max_size;
          }
        } else {
          if (h > max_size) {
            w *= max_size / h;
            h = max_size;
          }
        }
        
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext("2d");
        ctx?.drawImage(img, 0, 0, w, h);
        
        canvas.toBlob(
          (blob) => {
            URL.revokeObjectURL(objectUrl);
            if (blob) {
              resolve({ thumbnail: blob, resolution });
            } else {
              reject(new Error("Thumbnail canvas extraction failed"));
            }
          },
          "image/jpeg",
          0.85
        );
      };
      
      img.onerror = () => {
        URL.revokeObjectURL(objectUrl);
        reject(new Error("Invalid image format or file corrupted."));
      };
      
      img.src = objectUrl;
    });
  };

  const handleFilesAdded = (files: FileList) => {
    const allowedMimes = [
      "image/jpeg",
      "image/jpg",
      "image/png",
      "image/webp",
      "image/gif",
      "image/heic",
      "image/avif",
    ];

    const newTasks: UploadTask[] = [];

    for (let i = 0; i < files.length; i++) {
      const file = files[i];
      if (!allowedMimes.includes(file.type)) {
        alert(`File "${file.name}" is not a supported format. Supported: JPG, PNG, WEBP, GIF, HEIC, AVIF`);
        continue;
      }
      
      // limit size to 50MB
      if (file.size > 50 * 1024 * 1024) {
        alert(`File "${file.name}" exceeds the 50MB size limit.`);
        continue;
      }

      const task: UploadTask = {
        id: Math.random().toString(36).substring(2, 9),
        file,
        title: file.name.substring(0, file.name.lastIndexOf(".")) || file.name,
        status: "queued",
        progress: 0,
      };
      newTasks.push(task);
    }

    setTasks((prev) => [...prev, ...newTasks]);
  };

  const handleDragEnter = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    dragCounterRef.current++;
    if (e.dataTransfer.items && e.dataTransfer.items.length > 0) {
      setIsDragging(true);
    }
  };

  const handleDragLeave = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    dragCounterRef.current--;
    if (dragCounterRef.current === 0) {
      setIsDragging(false);
    }
  };

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
    dragCounterRef.current = 0;
    
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      handleFilesAdded(e.dataTransfer.files);
    }
  };

  const handleRemoveTask = (id: string) => {
    setTasks((prev) => prev.filter((t) => t.id !== id));
  };

  const handleTitleChange = (id: string, newTitle: string) => {
    setTasks((prev) =>
      prev.map((t) => (t.id === id ? { ...t, title: newTitle } : t))
    );
  };

  const uploadSinglePhoto = async (task: UploadTask): Promise<void> => {
    // 1. Process thumbnail & resolution
    updateTaskStatus(task.id, "thumbnailing", 15);
    
    let processed;
    try {
      processed = await processImageFile(task);
    } catch (err: any) {
      updateTaskStatus(task.id, "failed", 0, err.message || "Failed to process image.");
      return;
    }

    // 2. Perform multipart upload
    updateTaskStatus(task.id, "uploading", 40);

    const formData = new FormData();
    formData.append("photo", task.file);
    formData.append("thumbnail", processed.thumbnail, "thumb.jpg");
    
    // Create metadata package
    const metadata = {
      title: task.title,
      albumId: targetAlbumId || null,
      resolution: processed.resolution,
      captureDate: new Date(task.file.lastModified).toISOString(),
    };
    formData.append("metadata", JSON.stringify(metadata));

    return new Promise((resolve) => {
      const xhr = new XMLHttpRequest();
      xhr.open("POST", "/api/upload", true);
      xhr.setRequestHeader("Authorization", `Bearer ${token}`);

      xhr.upload.onprogress = (event) => {
        if (event.lengthComputable) {
          const percentComplete = Math.round((event.loaded / event.total) * 50) + 40; // Scale progress from 40% to 90%
          updateTaskStatus(task.id, "uploading", percentComplete);
        }
      };

      xhr.onload = () => {
        if (xhr.status === 201) {
          updateTaskStatus(task.id, "done", 100);
          resolve();
        } else {
          let errorMsg = "Upload failed.";
          try {
            const res = JSON.parse(xhr.responseText);
            errorMsg = res.error || errorMsg;
          } catch (e) {}
          updateTaskStatus(task.id, "failed", 0, errorMsg);
          resolve();
        }
      };

      xhr.onerror = () => {
        updateTaskStatus(task.id, "failed", 0, "Network error occurred.");
        resolve();
      };

      xhr.send(formData);
    });
  };

  const updateTaskStatus = (
    id: string,
    status: UploadTask["status"],
    progress: number,
    error?: string
  ) => {
    setTasks((prev) =>
      prev.map((t) => (t.id === id ? { ...t, status, progress, error } : t))
    );
  };

  const startUploads = async () => {
    if (tasks.length === 0 || isUploading) return;
    setIsUploading(true);

    const pendingTasks = tasks.filter((t) => t.status === "queued" || t.status === "failed");
    
    // Upload sequentially to preserve order and server stability
    for (const task of pendingTasks) {
      await uploadSinglePhoto(task);
    }

    setIsUploading(false);
    onUploadComplete();
  };

  const clearDone = () => {
    setTasks((prev) => prev.filter((t) => t.status !== "done"));
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs">
      <motion.div
        initial={{ opacity: 0, scale: 0.95 }}
        animate={{ opacity: 1, scale: 1 }}
        exit={{ opacity: 0, scale: 0.95 }}
        className="bg-white dark:bg-gray-800 rounded-2xl shadow-2xl w-full max-w-2xl max-h-[90vh] flex flex-col overflow-hidden border border-gray-100 dark:border-gray-700"
      >
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-gray-100 dark:border-gray-700">
          <div>
            <h3 className="text-lg font-bold text-gray-900 dark:text-white">
              Upload Photos
            </h3>
            <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">
              Drag files here or choose a folder to assign them to
            </p>
          </div>
          <button
            onClick={onClose}
            disabled={isUploading}
            className="p-1.5 hover:bg-gray-100 dark:hover:bg-gray-700 text-gray-400 dark:text-gray-500 rounded-lg transition-colors disabled:opacity-30"
          >
            <X size={18} />
          </button>
        </div>

        {/* Album Selector & Controls */}
        <div className="px-6 py-4 bg-gray-50 dark:bg-gray-900/40 border-b border-gray-100 dark:border-gray-700 flex flex-col sm:flex-row gap-4 items-center justify-between">
          <div className="w-full sm:w-auto flex items-center gap-2">
            <span className="text-xs font-semibold text-gray-500 dark:text-gray-400">
              Upload to Album:
            </span>
            <select
              value={targetAlbumId}
              onChange={(e) => setTargetAlbumId(e.target.value)}
              disabled={isUploading}
              className="bg-white dark:bg-gray-800 text-sm border border-gray-200 dark:border-gray-700 rounded-lg px-3 py-1.5 focus:outline-none focus:border-blue-500 text-gray-900 dark:text-white"
            >
              <option value="">(None - Root Gallery)</option>
              {albums.map((album) => (
                <option key={album.id} value={album.id}>
                  {album.name}
                </option>
              ))}
            </select>
          </div>

          <div className="flex items-center gap-2 w-full sm:w-auto justify-end">
            {tasks.some((t) => t.status === "done") && (
              <button
                onClick={clearDone}
                className="text-xs font-medium text-gray-500 dark:text-gray-400 hover:text-gray-700 dark:hover:text-gray-200 px-3 py-1.5 border border-gray-200 dark:border-gray-700 rounded-lg bg-white dark:bg-gray-850 hover:bg-gray-50 transition-colors"
              >
                Clear Completed
              </button>
            )}
            <button
              onClick={() => fileInputRef.current?.click()}
              disabled={isUploading}
              className="text-xs font-medium text-blue-600 dark:text-blue-400 hover:text-blue-700 dark:hover:text-blue-300 bg-blue-50 dark:bg-blue-900/20 px-3.5 py-1.5 rounded-lg transition-colors cursor-pointer disabled:opacity-35"
            >
              Browse Files
            </button>
          </div>
        </div>

        {/* File Input */}
        <input
          type="file"
          ref={fileInputRef}
          multiple
          accept="image/jpeg,image/jpg,image/png,image/webp,image/gif,image/heic,image/avif"
          onChange={(e) => {
            if (e.target.files) handleFilesAdded(e.target.files);
          }}
          className="hidden"
        />

        {/* Upload Zone */}
        <div
          onDragEnter={handleDragEnter}
          onDragOver={handleDragOver}
          onDragLeave={handleDragLeave}
          onDrop={handleDrop}
          className={`flex-1 overflow-y-auto min-h-[300px] max-h-[50vh] p-6 flex flex-col relative transition-colors duration-200 ${
            isDragging
              ? "bg-blue-50/70 dark:bg-blue-950/20 border-2 border-dashed border-blue-400 dark:border-blue-800"
              : "bg-white dark:bg-gray-800"
          }`}
        >
          {tasks.length === 0 ? (
            <div className="flex-1 flex flex-col items-center justify-center text-center p-8">
              <div className="w-16 h-16 rounded-full bg-gray-50 dark:bg-gray-900/60 text-gray-400 dark:text-gray-500 flex items-center justify-center mb-4 border border-gray-100 dark:border-gray-700/50">
                <Upload size={24} />
              </div>
              <p className="text-sm font-semibold text-gray-700 dark:text-gray-300">
                Drag and Drop Photos Here
              </p>
              <p className="text-xs text-gray-400 mt-1 max-w-sm leading-relaxed">
                Supports JPG, PNG, WEBP, GIF, HEIC, and AVIF up to 50MB per file. Original files are kept secure.
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              <AnimatePresence initial={false}>
                {tasks.map((task) => (
                  <motion.div
                    key={task.id}
                    layout
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0 }}
                    className="flex items-center gap-4 bg-gray-50 dark:bg-gray-900/40 border border-gray-100 dark:border-gray-700 p-3 rounded-xl relative overflow-hidden"
                  >
                    {/* Background progress bar */}
                    {task.status !== "queued" && task.status !== "failed" && task.status !== "done" && (
                      <div
                        className="absolute bottom-0 left-0 h-1 bg-blue-500/10 transition-all duration-300"
                        style={{ width: `${task.progress}%` }}
                      />
                    )}

                    <div className="w-10 h-10 rounded-lg bg-gray-200 dark:bg-gray-800 flex items-center justify-center overflow-hidden shrink-0">
                      <Image className="text-gray-400" size={18} />
                    </div>

                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between mb-1">
                        <input
                          type="text"
                          value={task.title}
                          onChange={(e) => handleTitleChange(task.id, e.target.value)}
                          disabled={isUploading || task.status === "done"}
                          className="text-xs font-semibold text-gray-800 dark:text-gray-200 bg-transparent border-b border-transparent hover:border-gray-300 dark:hover:border-gray-600 focus:border-blue-500 focus:outline-none truncate w-3/4 py-0.5"
                        />
                        <span className="text-[10px] text-gray-400 shrink-0">
                          {(task.file.size / (1024 * 1024)).toFixed(2)} MB
                        </span>
                      </div>

                      {/* Status indicator */}
                      <div className="flex items-center justify-between text-[10px]">
                        {task.status === "queued" && (
                          <span className="text-gray-400">Waiting in queue</span>
                        )}
                        {task.status === "thumbnailing" && (
                          <span className="text-indigo-500 flex items-center gap-1">
                            <Loader size={10} className="animate-spin" /> Optimizing thumbnail...
                          </span>
                        )}
                        {task.status === "uploading" && (
                          <span className="text-blue-500 flex items-center gap-1 font-medium">
                            <Loader size={10} className="animate-spin" /> Uploading ({task.progress}%)
                          </span>
                        )}
                        {task.status === "done" && (
                          <span className="text-emerald-500 font-medium flex items-center gap-1">
                            <CheckCircle size={10} /> Finished
                          </span>
                        )}
                        {task.status === "failed" && (
                          <span
                            className="text-red-500 font-semibold flex items-center gap-1 max-w-[90%] truncate"
                            title={task.error}
                          >
                            <AlertTriangle size={10} /> Error: {task.error}
                          </span>
                        )}
                      </div>
                    </div>

                    <button
                      onClick={() => handleRemoveTask(task.id)}
                      disabled={isUploading && task.status !== "failed" && task.status !== "queued"}
                      className="p-1 hover:bg-gray-200 dark:hover:bg-gray-800 text-gray-400 hover:text-gray-600 dark:hover:text-gray-300 rounded-lg transition-colors shrink-0 disabled:opacity-30"
                    >
                      <X size={14} />
                    </button>
                  </motion.div>
                ))}
              </AnimatePresence>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-6 py-4 border-t border-gray-100 dark:border-gray-700 flex justify-between items-center bg-gray-50 dark:bg-gray-900/20">
          <div className="text-xs text-gray-400">
            {tasks.length > 0 && (
              <span>
                {tasks.filter((t) => t.status === "done").length} of {tasks.length} uploaded
              </span>
            )}
          </div>
          <div className="flex gap-3">
            <button
              onClick={onClose}
              disabled={isUploading}
              className="px-4 py-2 text-sm font-semibold text-gray-600 dark:text-gray-400 hover:bg-gray-100 dark:hover:bg-gray-700 rounded-xl transition-all disabled:opacity-50"
            >
              Cancel
            </button>
            <button
              onClick={startUploads}
              disabled={tasks.length === 0 || isUploading}
              className="px-5 py-2 text-sm font-semibold text-white bg-blue-600 hover:bg-blue-700 disabled:bg-gray-300 dark:disabled:bg-gray-700 rounded-xl shadow-md shadow-blue-500/10 active:scale-[0.98] transition-all flex items-center gap-1.5 cursor-pointer"
            >
              {isUploading ? (
                <>
                  <Loader size={14} className="animate-spin" /> Uploading...
                </>
              ) : (
                <>
                  <Upload size={14} /> Start Upload
                </>
              )}
            </button>
          </div>
        </div>
      </motion.div>
    </div>
  );
}
