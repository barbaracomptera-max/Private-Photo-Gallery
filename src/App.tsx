import React, { useState, useEffect } from "react";
import {
  Search,
  Image as ImageIcon,
  Folder,
  Star,
  Trash2,
  Grid,
  Sun,
  Moon,
  LogOut,
  Upload,
  Settings,
  RefreshCw,
  X,
  SlidersHorizontal,
  FolderOpen,
} from "lucide-react";
import { motion, AnimatePresence } from "motion/react";
import LoginScreen from "./components/LoginScreen";
import PhotoUploader from "./components/PhotoUploader";
import PhotoViewer from "./components/PhotoViewer";
import AlbumManager from "./components/AlbumManager";
import PhotoGrid from "./components/PhotoGrid";
import AdminDashboard from "./components/AdminDashboard";
import { Photo, Album, GridSize, AppSettings } from "./types";

export default function App() {
  // Auth state
  const [token, setToken] = useState<string | null>(localStorage.getItem("authToken"));
  const [user, setUser] = useState<{ id: string; username: string; role: "admin" | "viewer" } | null>(
    localStorage.getItem("authUser") ? JSON.parse(localStorage.getItem("authUser")!) : null
  );

  // Layout states
  const [activeView, setActiveView] = useState<"photos" | "albums" | "favorites" | "trash" | "dashboard">(
    "photos"
  );
  const [gridSize, setGridSize] = useState<GridSize>("normal");
  const [theme, setTheme] = useState<"light" | "dark">((localStorage.getItem("appTheme") as any) || "light");
  const [showFilters, setShowFilters] = useState(false);

  // Data states
  const [photos, setPhotos] = useState<Photo[]>([]);
  const [albums, setAlbums] = useState<Album[]>([]);
  const [selectedAlbumId, setSelectedAlbumId] = useState<string | null>(null);
  const [activePhoto, setActivePhoto] = useState<Photo | null>(null);
  const [isUploading, setIsUploading] = useState(false);
  const [globalSettings, setGlobalSettings] = useState<AppSettings>({
    downloadsEnabled: true,
    sharingEnabled: true,
  });

  // Query & Filters states
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedTag, setSelectedTag] = useState("");
  const [selectedCamera, setSelectedCamera] = useState("");
  const [selectedLocation, setSelectedLocation] = useState("");
  const [metaFilters, setMetaFilters] = useState<{ tags: string[]; cameras: string[]; locations: string[] }>({
    tags: [],
    cameras: [],
    locations: [],
  });

  const [isLoading, setIsLoading] = useState(false);

  // Theme Toggler
  useEffect(() => {
    const root = window.document.documentElement;
    if (theme === "dark") {
      root.classList.add("dark");
    } else {
      root.classList.remove("dark");
    }
    localStorage.setItem("appTheme", theme);
  }, [theme]);

  // Load photos and albums when token or relevant view state changes
  const fetchPhotosAndAlbums = async () => {
    if (!token) return;
    setIsLoading(true);

    try {
      // Build search params
      const params = new URLSearchParams();
      if (activeView === "trash") params.append("isDeleted", "true");
      if (activeView === "favorites") params.append("isFavorite", "true");
      if (activeView === "photos" && selectedAlbumId) params.append("albumId", selectedAlbumId);
      if (searchQuery) params.append("search", searchQuery);
      if (selectedTag) params.append("tag", selectedTag);

      // Fetch Photos
      const photoRes = await fetch(`/api/photos?${params.toString()}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      const photoData = await photoRes.json();
      
      // Secondary client-side filters (Camera, Location)
      let filteredPhotos = photoData.photos || [];
      if (selectedCamera) {
        filteredPhotos = filteredPhotos.filter((p: Photo) => p.exif?.model === selectedCamera);
      }
      if (selectedLocation) {
        filteredPhotos = filteredPhotos.filter((p: Photo) => p.location === selectedLocation);
      }

      setPhotos(filteredPhotos);

      // Fetch Albums
      const albumRes = await fetch("/api/albums", {
        headers: { Authorization: `Bearer ${token}` },
      });
      const albumData = await albumRes.json();
      setAlbums(albumData);

      // Fetch Settings
      const settingsRes = await fetch("/api/settings");
      const settingsData = await settingsRes.json();
      setGlobalSettings(settingsData);

      // Fetch filter metadata values
      const metaRes = await fetch("/api/photos/meta-filters", {
        headers: { Authorization: `Bearer ${token}` },
      });
      const metaData = await metaRes.json();
      setMetaFilters(metaData);
    } catch (err) {
      console.error("Failed to load gallery feeds:", err);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchPhotosAndAlbums();
  }, [token, activeView, selectedAlbumId, searchQuery, selectedTag, selectedCamera, selectedLocation]);

  // Auth Handling
  const handleLoginSuccess = (authToken: string, authUser: typeof user) => {
    localStorage.setItem("authToken", authToken);
    localStorage.setItem("authUser", JSON.stringify(authUser));
    setToken(authToken);
    setUser(authUser);
    setActiveView("photos");
  };

  const handleSignOut = () => {
    localStorage.removeItem("authToken");
    localStorage.removeItem("authUser");
    setToken(null);
    setUser(null);
    setPhotos([]);
    setAlbums([]);
  };

  const handleClearFilters = () => {
    setSearchQuery("");
    setSelectedTag("");
    setSelectedCamera("");
    setSelectedLocation("");
  };

  // Photo state update helpers (triggered when details are updated in lightbox)
  const handlePhotoUpdated = (updatedPhoto: Photo) => {
    setPhotos((prev) => prev.map((p) => (p.id === updatedPhoto.id ? updatedPhoto : p)));
    if (activePhoto?.id === updatedPhoto.id) {
      setActivePhoto(updatedPhoto);
    }
  };

  const handlePhotoDeleted = (photoId: string) => {
    setPhotos((prev) => prev.filter((p) => p.id !== photoId));
    if (activePhoto?.id === photoId) {
      setActivePhoto(null);
    }
    fetchPhotosAndAlbums();
  };

  // Lightbox arrow keys navigation helpers
  const handleNextPhoto = () => {
    if (photos.length <= 1 || !activePhoto) return;
    const idx = photos.findIndex((p) => p.id === activePhoto.id);
    const nextIdx = (idx + 1) % photos.length;
    setActivePhoto(photos[nextIdx]);
  };

  const handlePrevPhoto = () => {
    if (photos.length <= 1 || !activePhoto) return;
    const idx = photos.findIndex((p) => p.id === activePhoto.id);
    const prevIdx = (idx - 1 + photos.length) % photos.length;
    setActivePhoto(photos[prevIdx]);
  };

  // If user is not authenticated, show elegant login card screen
  if (!token || !user) {
    return <LoginScreen onLoginSuccess={handleLoginSuccess} />;
  }

  return (
    <div className="min-h-screen bg-gray-50 dark:bg-gray-900 flex text-gray-950 dark:text-gray-150 transition-colors duration-300">
      {/* LEFT NAVIGATION DRAWER (Desktop sidebar) */}
      <aside className="hidden md:flex flex-col w-64 bg-white dark:bg-gray-850 border-r border-gray-100 dark:border-gray-800 p-5 shrink-0 select-none">
        {/* Branding Title */}
        <div className="flex items-center gap-3 px-2 mb-8 mt-2">
          <div className="w-10 h-10 bg-blue-100 dark:bg-blue-900/30 text-blue-600 dark:text-blue-400 rounded-xl flex items-center justify-center shadow-inner shrink-0">
            <ImageIcon size={20} />
          </div>
          <div>
            <h1 className="text-sm font-bold text-gray-950 dark:text-white tracking-tight truncate leading-tight">
              Family Album
            </h1>
            <span className="text-[10px] text-gray-400 dark:text-gray-500 font-mono tracking-wider font-semibold uppercase">
              Secure Cloud
            </span>
          </div>
        </div>

        {/* Navigation items list */}
        <nav className="flex-1 space-y-1.5">
          <button
            onClick={() => {
              setActiveView("photos");
              setSelectedAlbumId(null);
            }}
            className={`w-full flex items-center gap-3 px-3.5 py-3 rounded-xl text-xs font-bold uppercase tracking-wider transition-all cursor-pointer ${
              activeView === "photos" && !selectedAlbumId
                ? "bg-blue-50 dark:bg-blue-900/20 text-blue-600 dark:text-blue-400"
                : "text-gray-500 hover:text-gray-900 dark:hover:text-gray-200 hover:bg-gray-50 dark:hover:bg-gray-800/25"
            }`}
          >
            <ImageIcon size={16} /> Photos Feed
          </button>

          <button
            onClick={() => {
              setActiveView("favorites");
              setSelectedAlbumId(null);
            }}
            className={`w-full flex items-center gap-3 px-3.5 py-3 rounded-xl text-xs font-bold uppercase tracking-wider transition-all cursor-pointer ${
              activeView === "favorites"
                ? "bg-blue-50 dark:bg-blue-900/20 text-blue-600 dark:text-blue-400"
                : "text-gray-500 hover:text-gray-900 dark:hover:text-gray-200 hover:bg-gray-50 dark:hover:bg-gray-800/25"
            }`}
          >
            <Star size={16} /> Pinned Favorites
          </button>

          <button
            onClick={() => {
              setActiveView("albums");
              setSelectedAlbumId(null);
            }}
            className={`w-full flex items-center gap-3 px-3.5 py-3 rounded-xl text-xs font-bold uppercase tracking-wider transition-all cursor-pointer ${
              activeView === "albums" || selectedAlbumId
                ? "bg-blue-50 dark:bg-blue-900/20 text-blue-600 dark:text-blue-400"
                : "text-gray-500 hover:text-gray-900 dark:hover:text-gray-200 hover:bg-gray-50 dark:hover:bg-gray-800/25"
            }`}
          >
            <Folder size={16} /> Folder Tree
          </button>

          {/* Admin specific views */}
          {user.role === "admin" && (
            <>
              <button
                onClick={() => {
                  setActiveView("trash");
                  setSelectedAlbumId(null);
                }}
                className={`w-full flex items-center gap-3 px-3.5 py-3 rounded-xl text-xs font-bold uppercase tracking-wider transition-all cursor-pointer ${
                  activeView === "trash"
                    ? "bg-blue-50 dark:bg-blue-900/20 text-blue-600 dark:text-blue-400"
                    : "text-gray-500 hover:text-gray-900 dark:hover:text-gray-200 hover:bg-gray-50 dark:hover:bg-gray-800/25"
                }`}
              >
                <Trash2 size={16} /> Trash / Recycler
              </button>

              <button
                onClick={() => {
                  setActiveView("dashboard");
                  setSelectedAlbumId(null);
                }}
                className={`w-full flex items-center gap-3 px-3.5 py-3 rounded-xl text-xs font-bold uppercase tracking-wider transition-all cursor-pointer ${
                  activeView === "dashboard"
                    ? "bg-blue-50 dark:bg-blue-900/20 text-blue-600 dark:text-blue-400"
                    : "text-gray-500 hover:text-gray-900 dark:hover:text-gray-200 hover:bg-gray-50 dark:hover:bg-gray-800/25"
                }`}
              >
                <Settings size={16} /> Admin Panel
              </button>
            </>
          )}
        </nav>

        {/* Sidebar Footer with Session Control */}
        <div className="pt-4 border-t border-gray-150 dark:border-gray-800">
          <div className="flex items-center gap-3 px-2 mb-4">
            <div className="w-8.5 h-8.5 bg-gray-100 dark:bg-gray-800 text-gray-600 dark:text-gray-400 rounded-lg flex items-center justify-center font-bold text-xs uppercase shadow-inner shrink-0">
              {user.username.charAt(0)}
            </div>
            <div className="min-w-0">
              <span className="block text-xs font-bold text-gray-900 dark:text-white truncate">
                {user.username}
              </span>
              <span className="block text-[9px] text-gray-400 capitalize font-medium">
                {user.role} role
              </span>
            </div>
          </div>

          <button
            onClick={handleSignOut}
            className="w-full flex items-center gap-2 px-3 py-2 text-xs font-semibold text-red-500 hover:bg-red-50 dark:hover:bg-red-950/20 rounded-xl transition-all cursor-pointer"
          >
            <LogOut size={14} /> Log Out
          </button>
        </div>
      </aside>

      {/* MOBILE BOTTOM NAVIGATION (Google Photos Style) */}
      <nav className="md:hidden fixed bottom-0 inset-x-0 bg-white/95 dark:bg-gray-850/95 border-t border-gray-150 dark:border-gray-800 p-2.5 flex justify-around items-center z-40 select-none backdrop-blur-md">
        <button
          onClick={() => {
            setActiveView("photos");
            setSelectedAlbumId(null);
          }}
          className={`flex flex-col items-center gap-1 p-1 focus:outline-none ${
            activeView === "photos" && !selectedAlbumId
              ? "text-blue-500 font-bold"
              : "text-gray-400"
          }`}
        >
          <ImageIcon size={18} />
          <span className="text-[9px] font-bold">Photos</span>
        </button>

        <button
          onClick={() => {
            setActiveView("favorites");
            setSelectedAlbumId(null);
          }}
          className={`flex flex-col items-center gap-1 p-1 focus:outline-none ${
            activeView === "favorites" ? "text-blue-500 font-bold" : "text-gray-400"
          }`}
        >
          <Star size={18} />
          <span className="text-[9px] font-bold">Favorites</span>
        </button>

        <button
          onClick={() => {
            setActiveView("albums");
            setSelectedAlbumId(null);
          }}
          className={`flex flex-col items-center gap-1 p-1 focus:outline-none ${
            activeView === "albums" || selectedAlbumId ? "text-blue-500 font-bold" : "text-gray-400"
          }`}
        >
          <Folder size={18} />
          <span className="text-[9px] font-bold">Folders</span>
        </button>

        {user.role === "admin" && (
          <button
            onClick={() => {
              setActiveView("dashboard");
              setSelectedAlbumId(null);
            }}
            className={`flex flex-col items-center gap-1 p-1 focus:outline-none ${
              activeView === "dashboard" ? "text-blue-500 font-bold" : "text-gray-400"
            }`}
          >
            <Settings size={18} />
            <span className="text-[9px] font-bold">Admin</span>
          </button>
        )}

        <button
          onClick={handleSignOut}
          className="flex flex-col items-center gap-1 p-1 text-red-400 focus:outline-none"
        >
          <LogOut size={18} />
          <span className="text-[9px] font-bold">Exit</span>
        </button>
      </nav>

      {/* MAIN VIEWPORT BODY */}
      <main className="flex-1 flex flex-col h-screen overflow-hidden pb-18 md:pb-0">
        {/* TOP HEADER CONTROLS (Google Photos inspired Search + settings + layout) */}
        <header className="px-6 py-4.5 bg-white dark:bg-gray-850 border-b border-gray-100 dark:border-gray-800 flex items-center justify-between flex-wrap gap-4 select-none shrink-0">
          <div className="flex items-center gap-4 w-full lg:w-auto lg:max-w-md flex-1">
            {/* Search Input bar */}
            <div className="relative flex-1">
              <span className="absolute inset-y-0 left-0 pl-3 flex items-center text-gray-400 pointer-events-none">
                <Search size={16} />
              </span>
              <input
                type="text"
                placeholder="Search by photo title, tags, description, locations..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full text-xs pl-9.5 pr-8 py-2.5 bg-gray-50 dark:bg-gray-900 border border-gray-150 dark:border-gray-750 text-gray-950 dark:text-white rounded-xl focus:outline-none focus:ring-1 focus:ring-blue-500/30 focus:border-blue-500 transition-colors"
              />
              {searchQuery && (
                <button
                  onClick={() => setSearchQuery("")}
                  className="absolute inset-y-0 right-0 pr-2.5 flex items-center text-gray-400 hover:text-gray-600"
                >
                  <X size={14} />
                </button>
              )}
            </div>

            {/* Filters Toggler */}
            <button
              onClick={() => setShowFilters(!showFilters)}
              className={`p-2.5 rounded-xl border border-gray-150 dark:border-gray-750 flex items-center justify-center transition-colors hover:bg-gray-50 dark:hover:bg-gray-900 cursor-pointer text-gray-500 ${
                showFilters ? "bg-blue-50/50 dark:bg-blue-900/10 border-blue-200 text-blue-500" : ""
              }`}
              title="Show Filters Dashboard"
            >
              <SlidersHorizontal size={15} />
            </button>
          </div>

          {/* Quick actions right */}
          <div className="flex items-center gap-2.5 w-full sm:w-auto justify-end">
            {/* Grid Size Selection icons */}
            <div className="flex bg-gray-50 dark:bg-gray-900 border border-gray-150 dark:border-gray-750 p-1 rounded-xl">
              {(["small", "normal", "large", "masonry"] as GridSize[]).map((size) => (
                <button
                  key={size}
                  onClick={() => setGridSize(size)}
                  className={`px-2 py-1.5 rounded-lg text-[10px] uppercase font-bold tracking-wider transition-colors focus:outline-none cursor-pointer ${
                    gridSize === size
                      ? "bg-white dark:bg-gray-800 text-blue-500 shadow-sm font-bold"
                      : "text-gray-400 hover:text-gray-600 dark:hover:text-gray-300"
                  }`}
                  title={`${size} layout`}
                >
                  {size === "masonry" ? "Flow" : size.charAt(0)}
                </button>
              ))}
            </div>

            {/* Dark/Light mode button */}
            <button
              onClick={() => setTheme(theme === "light" ? "dark" : "light")}
              className="p-2.5 bg-gray-50 hover:bg-gray-100 dark:bg-gray-900 dark:hover:bg-gray-800/80 text-gray-500 dark:text-gray-400 rounded-xl border border-gray-150 dark:border-gray-750 transition-colors cursor-pointer"
              title="Change UI Theme"
            >
              {theme === "light" ? <Moon size={15} /> : <Sun size={15} />}
            </button>

            {/* Upload Button (Admin only) */}
            {user.role === "admin" && (
              <button
                onClick={() => setIsUploading(true)}
                className="py-2.5 px-4 bg-blue-600 hover:bg-blue-700 text-white font-semibold text-xs rounded-xl shadow-lg shadow-blue-500/10 hover:shadow-blue-500/20 hover:scale-[1.01] active:scale-[0.99] transition-all flex items-center gap-1.5 cursor-pointer shrink-0"
              >
                <Upload size={14} /> Upload Photos
              </button>
            )}
          </div>
        </header>

        {/* ADVANCED FILTER PANEL DRAWER */}
        <AnimatePresence>
          {showFilters && (
            <motion.div
              initial={{ height: 0, opacity: 0 }}
              animate={{ height: "auto", opacity: 1 }}
              exit={{ height: 0, opacity: 0 }}
              className="bg-white dark:bg-gray-850 border-b border-gray-100 dark:border-gray-800 px-6 overflow-hidden shrink-0 select-none"
            >
              <div className="py-4 grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs font-semibold">
                {/* Camera Filter */}
                <div className="space-y-1.5">
                  <label className="text-[10px] font-bold text-gray-400 uppercase tracking-wider block">
                    Filter by Camera Model
                  </label>
                  <select
                    value={selectedCamera}
                    onChange={(e) => setSelectedCamera(e.target.value)}
                    className="w-full text-xs p-2.5 bg-gray-50 dark:bg-gray-900 border border-gray-150 dark:border-gray-750 rounded-xl text-gray-950 dark:text-white"
                  >
                    <option value="">(All Cameras)</option>
                    {metaFilters.cameras.map((cam) => (
                      <option key={cam} value={cam}>
                        {cam}
                      </option>
                    ))}
                  </select>
                </div>

                {/* Location Filter */}
                <div className="space-y-1.5">
                  <label className="text-[10px] font-bold text-gray-400 uppercase tracking-wider block">
                    Filter by Location
                  </label>
                  <select
                    value={selectedLocation}
                    onChange={(e) => setSelectedLocation(e.target.value)}
                    className="w-full text-xs p-2.5 bg-gray-50 dark:bg-gray-900 border border-gray-150 dark:border-gray-750 rounded-xl text-gray-950 dark:text-white"
                  >
                    <option value="">(All Locations)</option>
                    {metaFilters.locations.map((loc) => (
                      <option key={loc} value={loc}>
                        {loc}
                      </option>
                    ))}
                  </select>
                </div>

                {/* Tags Filter */}
                <div className="space-y-1.5">
                  <label className="text-[10px] font-bold text-gray-400 uppercase tracking-wider block">
                    Filter by Tag
                  </label>
                  <select
                    value={selectedTag}
                    onChange={(e) => setSelectedTag(e.target.value)}
                    className="w-full text-xs p-2.5 bg-gray-50 dark:bg-gray-900 border border-gray-150 dark:border-gray-750 rounded-xl text-gray-950 dark:text-white"
                  >
                    <option value="">(All Tags)</option>
                    {metaFilters.tags.map((tag) => (
                      <option key={tag} value={tag}>
                        #{tag}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Clear badge indicators */}
              {(selectedTag || selectedCamera || selectedLocation || searchQuery) && (
                <div className="pb-4 flex justify-between items-center border-t border-gray-50 dark:border-gray-800 pt-3">
                  <div className="flex items-center gap-1.5 flex-wrap text-[10px] font-mono text-gray-400">
                    <span className="font-sans font-bold text-gray-500 uppercase mr-1">Active:</span>
                    {searchQuery && <span className="bg-blue-50/70 dark:bg-blue-900/20 px-2 py-0.5 rounded text-blue-500 border border-blue-100">Query="{searchQuery}"</span>}
                    {selectedCamera && <span className="bg-blue-50/70 dark:bg-blue-900/20 px-2 py-0.5 rounded text-blue-500 border border-blue-100">Camera={selectedCamera}</span>}
                    {selectedLocation && <span className="bg-blue-50/70 dark:bg-blue-900/20 px-2 py-0.5 rounded text-blue-500 border border-blue-100">Location={selectedLocation}</span>}
                    {selectedTag && <span className="bg-blue-50/70 dark:bg-blue-900/20 px-2 py-0.5 rounded text-blue-500 border border-blue-100">Tag=#{selectedTag}</span>}
                  </div>
                  <button
                    onClick={handleClearFilters}
                    className="text-[11px] font-bold text-red-500 hover:underline"
                  >
                    Clear All Filters
                  </button>
                </div>
              )}
            </motion.div>
          )}
        </AnimatePresence>

        {/* FEED DISPLAY WRAPPER CONTAINER */}
        <div className="flex-1 overflow-y-auto p-6">
          {isLoading && photos.length === 0 ? (
            /* Loading skeletons while initializing feed */
            <div className="space-y-6">
              <div className="h-14 bg-gray-200 dark:bg-gray-800 rounded-2xl animate-pulse" />
              <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-6 gap-4">
                {[...Array(12)].map((_, idx) => (
                  <div key={idx} className="aspect-square bg-gray-200 dark:bg-gray-800 rounded-2xl animate-pulse" />
                ))}
              </div>
            </div>
          ) : (
            <div>
              {/* ALBUMS SPLIT VIEW Traversal */}
              {activeView === "albums" && !selectedAlbumId ? (
                <div className="grid grid-cols-1 md:grid-cols-3 gap-6 items-start">
                  <div className="md:col-span-1 bg-white dark:bg-gray-850 p-5 rounded-2xl border border-gray-100 dark:border-gray-800 shadow-xs">
                    <AlbumManager
                      albums={albums}
                      selectedAlbumId={selectedAlbumId}
                      userRole={user.role}
                      token={token}
                      onAlbumSelected={(id) => setSelectedAlbumId(id)}
                      onAlbumsUpdated={fetchPhotosAndAlbums}
                    />
                  </div>
                  
                  <div className="md:col-span-2 space-y-6">
                    {/* album selection grid */}
                    <div className="flex items-center gap-2 mb-4 text-xs font-bold text-gray-400 uppercase tracking-widest px-1">
                      <FolderOpen size={15} /> All Saved Albums
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      {albums.map((album) => {
                        const albumPhotosCount = photos.filter((p) => p.albumId === album.id && !p.isDeleted).length;
                        return (
                          <div
                            key={album.id}
                            onClick={() => setSelectedAlbumId(album.id)}
                            className="bg-white dark:bg-gray-850 p-4 rounded-2xl border border-gray-100 dark:border-gray-800/80 hover:scale-[1.01] active:scale-[0.99] transition-all duration-200 shadow-xs hover:shadow-md cursor-pointer flex gap-4 items-center"
                          >
                            <div className="w-14 h-14 bg-blue-50 dark:bg-blue-900/10 border border-blue-100/50 dark:border-blue-800/30 text-blue-500 rounded-xl flex items-center justify-center shrink-0">
                              <Folder size={24} />
                            </div>
                            <div className="min-w-0 flex-1">
                              <h4 className="font-bold text-sm text-gray-900 dark:text-white truncate">
                                {album.name}
                              </h4>
                              <p className="text-[10px] text-gray-400 mt-1 font-mono">
                                {album.photosCount || 0} photos &bull; Updated {new Date(album.updatedAt).toLocaleDateString()}
                              </p>
                            </div>
                          </div>
                        );
                      })}
                      {albums.length === 0 && (
                        <p className="text-xs italic text-gray-400 dark:text-gray-500 py-6 text-center sm:col-span-2">
                          No folders created yet. Use the sidebar manager to create your first album folder.
                        </p>
                      )}
                    </div>
                  </div>
                </div>
              ) : activeView === "dashboard" && user.role === "admin" ? (
                /* ADMIN DASHBOARD COMPONENT */
                <AdminDashboard
                  token={token}
                  onSettingsUpdated={() => {
                    fetchPhotosAndAlbums();
                  }}
                />
              ) : (
                /* REGULAR PHOTO GRID VIEWER FEED */
                <div className="space-y-6">
                  {/* Title Banner for selected album */}
                  {selectedAlbumId && (
                    <AlbumManager
                      albums={albums}
                      selectedAlbumId={selectedAlbumId}
                      userRole={user.role}
                      token={token}
                      onAlbumSelected={(id) => setSelectedAlbumId(id)}
                      onAlbumsUpdated={fetchPhotosAndAlbums}
                    />
                  )}

                  {/* Standard feed header */}
                  {!selectedAlbumId && (
                    <div className="flex items-center gap-2 text-xs font-bold text-gray-400 uppercase tracking-widest px-1">
                      {activeView === "photos" && <ImageIcon size={15} />}
                      {activeView === "favorites" && <Star size={15} />}
                      {activeView === "trash" && <Trash2 size={15} />}
                      <span className="font-sans text-[11px] font-bold">
                        {activeView === "photos" && "Your Photo Gallery"}
                        {activeView === "favorites" && "Pinned Favorites Feed"}
                        {activeView === "trash" && "Recover Deleted Photos (30 Days)"}
                      </span>
                    </div>
                  )}

                  {/* Core Photo Grid component rendering photos */}
                  <PhotoGrid
                    photos={photos}
                    albums={albums}
                    selectedAlbumId={selectedAlbumId}
                    gridSize={gridSize}
                    token={token}
                    userRole={user.role}
                    downloadsEnabled={globalSettings.downloadsEnabled}
                    onPhotoClick={(photo) => setActivePhoto(photo)}
                    onPhotosUpdated={fetchPhotosAndAlbums}
                  />
                </div>
              )}
            </div>
          )}
        </div>
      </main>

      {/* FULLSCREEN PHOTO DETAIL MODAL LIGHTBOX */}
      <AnimatePresence>
        {activePhoto && (
          <PhotoViewer
            photo={activePhoto}
            token={token}
            userRole={user.role}
            downloadsEnabled={globalSettings.downloadsEnabled}
            albums={albums}
            onNext={handleNextPhoto}
            onPrev={handlePrevPhoto}
            onClose={() => setActivePhoto(null)}
            onPhotoUpdated={handlePhotoUpdated}
            onPhotoDeleted={handlePhotoDeleted}
          />
        )}
      </AnimatePresence>

      {/* MULTI PHOTO DRAG & DROP UPLOADER MODAL (Admin only!) */}
      <AnimatePresence>
        {isUploading && user.role === "admin" && (
          <PhotoUploader
            token={token}
            albums={albums}
            selectedAlbumId={selectedAlbumId}
            onUploadComplete={fetchPhotosAndAlbums}
            onClose={() => setIsUploading(false)}
          />
        )}
      </AnimatePresence>
    </div>
  );
}
