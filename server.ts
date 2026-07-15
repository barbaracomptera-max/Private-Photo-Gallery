import express from "express";
import path from "path";
import fs from "fs";
import crypto from "crypto";
import jwt from "jsonwebtoken";
import multer from "multer";
import { createServer as createViteServer } from "vite";
import {
  loadDB,
  saveDB,
  logActivity,
  verifyPassword,
  hashPassword,
  getPhotoPath,
  getThumbnailPath,
  savePhotoFile,
  saveThumbnailFile,
  deletePhotoFiles,
  createBackup,
  listBackups,
  restoreBackup,
  deleteBackup,
  getStorageUsage,
  User,
  Album,
  Photo,
} from "./server/db";

const app = express();
const PORT = 3000;

// Body parsers
app.use(express.json({ limit: "50mb" }));
app.use(express.urlencoded({ limit: "50mb", extended: true }));

// Setup secure JWT secret from DB settings
const db = loadDB();
if (!(db.settings as any).jwtSecret) {
  (db.settings as any).jwtSecret = crypto.randomBytes(32).toString("hex");
  saveDB(db);
}
const JWT_SECRET = (db.settings as any).jwtSecret;

// Multer for upload
const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 50 * 1024 * 1024, // 50MB limit
  },
  fileFilter: (req, file, cb) => {
    const allowedMimeTypes = [
      "image/jpeg",
      "image/jpg",
      "image/png",
      "image/webp",
      "image/gif",
      "image/heic",
      "image/avif",
    ];
    if (allowedMimeTypes.includes(file.mimetype)) {
      cb(null, true);
    } else {
      cb(new Error("Invalid file type. Supported: JPG, PNG, WEBP, GIF, HEIC, AVIF"));
    }
  },
});

// Auth Middleware
function authenticateToken(req: any, res: any, next: any) {
  const authHeader = req.headers["authorization"];
  const token = authHeader && authHeader.split(" ")[1];

  if (!token) {
    return res.status(401).json({ error: "Access denied. Token missing." });
  }

  jwt.verify(token, JWT_SECRET, (err: any, user: any) => {
    if (err) {
      return res.status(403).json({ error: "Invalid or expired token." });
    }
    
    // Check if user is still active in database
    const db = loadDB();
    const dbUser = db.users.find((u) => u.id === user.id);
    if (!dbUser || !dbUser.isActive) {
      return res.status(403).json({ error: "User account is inactive or disabled." });
    }

    req.user = dbUser;
    next();
  });
}

// Admin Role Middleware
function requireAdmin(req: any, res: any, next: any) {
  if (!req.user || req.user.role !== "admin") {
    return res.status(403).json({ error: "Access denied. Administrator privileges required." });
  }
  next();
}

// --- AUTH API ---

// Login
app.post("/api/auth/login", (req, res) => {
  const { username, password } = req.body;
  if (!username || !password) {
    return res.status(400).json({ error: "Username and password are required." });
  }

  const db = loadDB();
  const user = db.users.find((u) => u.username.toLowerCase() === username.toLowerCase());

  if (!user || !user.isActive) {
    return res.status(401).json({ error: "Invalid credentials or inactive account." });
  }

  const isValid = verifyPassword(password, user.passwordHash);
  if (!isValid) {
    return res.status(401).json({ error: "Invalid credentials." });
  }

  // Generate JWT token
  const token = jwt.sign({ id: user.id, username: user.username, role: user.role }, JWT_SECRET, {
    expiresIn: "7d",
  });

  logActivity(user.id, user.username, "LOGIN", "Successfully logged in to application.");

  res.json({
    token,
    user: {
      id: user.id,
      username: user.username,
      role: user.role,
    },
  });
});

// Get current user details
app.get("/api/auth/me", authenticateToken, (req: any, res) => {
  res.json({
    id: req.user.id,
    username: req.user.username,
    role: req.user.role,
  });
});

// --- SETTINGS API ---

// Get current public settings
app.get("/api/settings", (req, res) => {
  const db = loadDB();
  res.json({
    downloadsEnabled: db.settings.downloadsEnabled,
    sharingEnabled: db.settings.sharingEnabled,
  });
});

// Update settings (Admin only)
app.put("/api/admin/settings", authenticateToken, requireAdmin, (req: any, res) => {
  const { downloadsEnabled, sharingEnabled } = req.body;
  const db = loadDB();

  if (typeof downloadsEnabled === "boolean") db.settings.downloadsEnabled = downloadsEnabled;
  if (typeof sharingEnabled === "boolean") db.settings.sharingEnabled = sharingEnabled;

  saveDB(db);
  logActivity(
    req.user.id,
    req.user.username,
    "UPDATE_SETTINGS",
    `Updated settings: downloadsEnabled=${db.settings.downloadsEnabled}, sharingEnabled=${db.settings.sharingEnabled}`
  );

  res.json(db.settings);
});

// --- USERS API (Admin only) ---

// List users
app.get("/api/users", authenticateToken, requireAdmin, (req, res) => {
  const db = loadDB();
  const sanitizedUsers = db.users.map((u) => ({
    id: u.id,
    username: u.username,
    role: u.role,
    createdAt: u.createdAt,
    isActive: u.isActive,
  }));
  res.json(sanitizedUsers);
});

// Create user
app.post("/api/users", authenticateToken, requireAdmin, (req: any, res) => {
  const { username, password, role } = req.body;
  if (!username || !password || !role) {
    return res.status(400).json({ error: "Username, password, and role are required." });
  }

  if (role !== "admin" && role !== "viewer") {
    return res.status(400).json({ error: "Invalid role. Must be 'admin' or 'viewer'." });
  }

  const db = loadDB();
  const exists = db.users.some((u) => u.username.toLowerCase() === username.toLowerCase());
  if (exists) {
    return res.status(400).json({ error: "Username already exists." });
  }

  const newUser: User = {
    id: crypto.randomUUID(),
    username: username.trim(),
    passwordHash: hashPassword(password),
    role,
    createdAt: new Date().toISOString(),
    isActive: true,
  };

  db.users.push(newUser);
  saveDB(db);

  logActivity(
    req.user.id,
    req.user.username,
    "USER_CREATE",
    `Created new user '${newUser.username}' with role '${newUser.role}'.`
  );

  res.status(201).json({
    id: newUser.id,
    username: newUser.username,
    role: newUser.role,
    createdAt: newUser.createdAt,
    isActive: newUser.isActive,
  });
});

// Update user details (e.g. role or status)
app.put("/api/users/:id", authenticateToken, requireAdmin, (req: any, res) => {
  const { id } = req.params;
  const { role, isActive } = req.body;

  const db = loadDB();
  const user = db.users.find((u) => u.id === id);

  if (!user) {
    return res.status(404).json({ error: "User not found." });
  }

  // Protect current admin from self-disabling or de-classifying
  if (user.id === req.user.id) {
    if (isActive === false) {
      return res.status(400).json({ error: "You cannot disable your own admin account." });
    }
    if (role && role !== "admin") {
      return res.status(400).json({ error: "You cannot remove admin privileges from yourself." });
    }
  }

  if (role === "admin" || role === "viewer") {
    user.role = role;
  }
  if (typeof isActive === "boolean") {
    user.isActive = isActive;
  }

  saveDB(db);
  logActivity(
    req.user.id,
    req.user.username,
    "USER_UPDATE",
    `Updated user '${user.username}': role=${user.role}, active=${user.isActive}`
  );

  res.json({
    id: user.id,
    username: user.username,
    role: user.role,
    createdAt: user.createdAt,
    isActive: user.isActive,
  });
});

// Reset user password
app.post("/api/users/:id/reset-password", authenticateToken, requireAdmin, (req: any, res) => {
  const { id } = req.params;
  const { password } = req.body;

  if (!password || password.trim().length < 6) {
    return res.status(400).json({ error: "Password must be at least 6 characters long." });
  }

  const db = loadDB();
  const user = db.users.find((u) => u.id === id);

  if (!user) {
    return res.status(404).json({ error: "User not found." });
  }

  user.passwordHash = hashPassword(password);
  saveDB(db);

  logActivity(
    req.user.id,
    req.user.username,
    "USER_PASSWORD_RESET",
    `Reset password for user '${user.username}'.`
  );

  res.json({ success: true, message: `Password for ${user.username} has been reset.` });
});

// Delete user account
app.delete("/api/users/:id", authenticateToken, requireAdmin, (req: any, res) => {
  const { id } = req.params;
  if (id === req.user.id) {
    return res.status(400).json({ error: "You cannot delete your own admin account." });
  }

  const db = loadDB();
  const userIndex = db.users.findIndex((u) => u.id === id);

  if (userIndex === -1) {
    return res.status(404).json({ error: "User not found." });
  }

  const deletedUsername = db.users[userIndex].username;
  db.users.splice(userIndex, 1);
  saveDB(db);

  logActivity(
    req.user.id,
    req.user.username,
    "USER_DELETE",
    `Deleted user account '${deletedUsername}'.`
  );

  res.json({ success: true, message: `User account deleted.` });
});

// --- ALBUMS API ---

// List albums (All users)
app.get("/api/albums", authenticateToken, (req: any, res) => {
  const db = loadDB();
  // Filter out hidden albums if the user is a viewer
  const isViewer = req.user.role === "viewer";
  const albums = db.albums.filter((a) => !isViewer || !a.isHidden);

  // Return albums with additional photo counts
  const albumsWithCounts = albums.map((album) => {
    const photosCount = db.photos.filter((p) => p.albumId === album.id && !p.isDeleted).length;
    return {
      ...album,
      photosCount,
    };
  });

  res.json(albumsWithCounts);
});

// Create album (Admin only)
app.post("/api/albums", authenticateToken, requireAdmin, (req: any, res) => {
  const { name, parentId } = req.body;
  if (!name || !name.trim()) {
    return res.status(400).json({ error: "Album name is required." });
  }

  const db = loadDB();
  const newAlbum: Album = {
    id: crypto.randomUUID(),
    name: name.trim(),
    parentId: parentId || null,
    coverPhotoId: null,
    isPinned: false,
    isHidden: false,
    isFavorite: false,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };

  db.albums.push(newAlbum);
  saveDB(db);

  logActivity(
    req.user.id,
    req.user.username,
    "ALBUM_CREATE",
    `Created album '${newAlbum.name}'.`
  );

  res.status(201).json(newAlbum);
});

// Update album properties (Admin only)
app.put("/api/albums/:id", authenticateToken, requireAdmin, (req: any, res) => {
  const { id } = req.params;
  const { name, parentId, coverPhotoId, isPinned, isHidden, isFavorite } = req.body;

  const db = loadDB();
  const album = db.albums.find((a) => a.id === id);

  if (!album) {
    return res.status(404).json({ error: "Album not found." });
  }

  if (name !== undefined) album.name = name.trim();
  if (parentId !== undefined) album.parentId = parentId || null;
  if (coverPhotoId !== undefined) album.coverPhotoId = coverPhotoId || null;
  if (isPinned !== undefined) album.isPinned = !!isPinned;
  if (isHidden !== undefined) album.isHidden = !!isHidden;
  if (isFavorite !== undefined) album.isFavorite = !!isFavorite;

  album.updatedAt = new Date().toISOString();
  saveDB(db);

  logActivity(
    req.user.id,
    req.user.username,
    "ALBUM_UPDATE",
    `Updated album properties for '${album.name}'.`
  );

  res.json(album);
});

// Delete album (Admin only)
app.delete("/api/albums/:id", authenticateToken, requireAdmin, (req: any, res) => {
  const { id } = req.params;
  const db = loadDB();
  const albumIndex = db.albums.findIndex((a) => a.id === id);

  if (albumIndex === -1) {
    return res.status(404).json({ error: "Album not found." });
  }

  const album = db.albums[albumIndex];

  // Orphan photos from deleted album (move them to root)
  db.photos.forEach((photo) => {
    if (photo.albumId === id) {
      photo.albumId = null;
    }
  });

  // Re-parent sub-albums of this album to this album's parent to avoid broken chains
  db.albums.forEach((alb) => {
    if (alb.parentId === id) {
      alb.parentId = album.parentId;
    }
  });

  db.albums.splice(albumIndex, 1);
  saveDB(db);

  logActivity(
    req.user.id,
    req.user.username,
    "ALBUM_DELETE",
    `Deleted album '${album.name}'. Photos were moved to root.`
  );

  res.json({ success: true, message: `Album deleted successfully.` });
});

// --- PHOTOS & UPLOADS API ---

// List photos (All users)
app.get("/api/photos", authenticateToken, (req: any, res) => {
  const db = loadDB();
  const { albumId, isFavorite, isDeleted, search, tag, limit, offset } = req.query;

  let photos = db.photos;

  // Role based check: Viewer cannot see items in Trash (isDeleted) unless requested specifically?
  // Actually, trash is usually admin-only. Let's make Trash only visible to Admin.
  const isViewer = req.user.role === "viewer";
  
  if (isViewer) {
    // Viewers see regular non-deleted photos
    photos = photos.filter((p) => !p.isDeleted);
    // Viewers cannot see photos that are in hidden albums
    const hiddenAlbumIds = new Set(db.albums.filter((a) => a.isHidden).map((a) => a.id));
    photos = photos.filter((p) => !p.albumId || !hiddenAlbumIds.has(p.albumId));
  } else {
    // Admins can see deleted (Trash) photos if specified, otherwise default to active photos
    if (isDeleted === "true") {
      photos = photos.filter((p) => p.isDeleted);
    } else {
      photos = photos.filter((p) => !p.isDeleted);
    }
  }

  // Filter by Album ID
  if (albumId) {
    if (albumId === "root") {
      photos = photos.filter((p) => p.albumId === null);
    } else {
      photos = photos.filter((p) => p.albumId === albumId);
    }
  }

  // Filter by Favorites
  if (isFavorite === "true") {
    photos = photos.filter((p) => p.isFavorite);
  }

  // Filter by Tag
  if (tag) {
    photos = photos.filter((p) => p.tags.includes(String(tag)));
  }

  // Global Search
  if (search) {
    const term = String(search).toLowerCase();
    photos = photos.filter(
      (p) =>
        p.title.toLowerCase().includes(term) ||
        p.description.toLowerCase().includes(term) ||
        p.location.toLowerCase().includes(term) ||
        p.tags.some((t) => t.toLowerCase().includes(term))
    );
  }

  // Sort photos: default is uploadDate descending (newest first)
  photos = photos.sort((a, b) => new Date(b.uploadDate).getTime() - new Date(a.uploadDate).getTime());

  // Pagination
  const total = photos.length;
  const l = limit ? parseInt(String(limit)) : 100;
  const o = offset ? parseInt(String(offset)) : 0;
  const paginatedPhotos = photos.slice(o, o + l);

  res.json({
    photos: paginatedPhotos,
    total,
    limit: l,
    offset: o,
  });
});

// Get unique tags and cameras for filters
app.get("/api/photos/meta-filters", authenticateToken, (req: any, res) => {
  const db = loadDB();
  const isViewer = req.user.role === "viewer";
  const hiddenAlbumIds = new Set(db.albums.filter((a) => a.isHidden).map((a) => a.id));
  
  const activePhotos = db.photos.filter((p) => {
    if (p.isDeleted) return false;
    if (isViewer && p.albumId && hiddenAlbumIds.has(p.albumId)) return false;
    return true;
  });

  const tags = Array.from(new Set(activePhotos.flatMap((p) => p.tags)));
  const cameras = Array.from(
    new Set(activePhotos.map((p) => p.exif?.model).filter(Boolean))
  ) as string[];
  const locations = Array.from(
    new Set(activePhotos.map((p) => p.location).filter(Boolean))
  ) as string[];

  res.json({ tags, cameras, locations });
});

// Create / Upload single photo (Admin only)
app.post(
  "/api/upload",
  authenticateToken,
  requireAdmin,
  upload.fields([
    { name: "photo", maxCount: 1 },
    { name: "thumbnail", maxCount: 1 },
  ]),
  (req: any, res) => {
    try {
      const files = req.files as { [fieldname: string]: Express.Multer.File[] };
      if (!files || !files.photo || !files.photo[0]) {
        return res.status(400).json({ error: "Photo file is required." });
      }

      const photoFile = files.photo[0];
      // If thumbnail is provided, use it. Otherwise fall back to the photo file
      const thumbnailFile = files.thumbnail ? files.thumbnail[0] : photoFile;

      // Extract metadata from fields
      const metadata = req.body.metadata ? JSON.parse(req.body.metadata) : {};

      const id = crypto.randomUUID();
      const filename = photoFile.originalname;
      const mimeType = photoFile.mimetype;
      const fileSize = photoFile.size;

      // Compute MD5 hash of original file to detect duplicate
      const md5 = crypto.createHash("md5").update(photoFile.buffer).digest("hex");

      const db = loadDB();
      
      // Duplicate detection
      const duplicate = db.photos.find((p) => p.md5 === md5 && !p.isDeleted);
      if (duplicate) {
        return res.status(409).json({
          error: "Duplicate file detected.",
          photo: duplicate,
        });
      }

      // Save files to private directories
      savePhotoFile(id, photoFile.buffer);
      saveThumbnailFile(id, thumbnailFile.buffer);

      // Create photo record
      const newPhoto: Photo = {
        id,
        title: metadata.title || filename.substring(0, filename.lastIndexOf(".")) || "Untitled",
        description: metadata.description || "",
        filename,
        mimeType,
        fileSize,
        resolution: metadata.resolution || "Unknown",
        albumId: metadata.albumId || null,
        isFavorite: !!metadata.isFavorite,
        isDeleted: false,
        deletedAt: null,
        tags: metadata.tags || [],
        location: metadata.location || "",
        captureDate: metadata.captureDate || new Date().toISOString(),
        uploadDate: new Date().toISOString(),
        exif: metadata.exif || {},
        md5,
      };

      db.photos.push(newPhoto);
      
      // If this photo belongs to an album, update album's last-updated timestamp
      if (newPhoto.albumId) {
        const album = db.albums.find((a) => a.id === newPhoto.albumId);
        if (album) {
          album.updatedAt = new Date().toISOString();
          // If album doesn't have a cover photo, set this newly uploaded photo as cover photo
          if (!album.coverPhotoId) {
            album.coverPhotoId = id;
          }
        }
      }

      saveDB(db);

      logActivity(
        req.user.id,
        req.user.username,
        "PHOTO_UPLOAD",
        `Uploaded photo '${newPhoto.title}' (${newPhoto.filename}).`
      );

      res.status(201).json(newPhoto);
    } catch (err: any) {
      console.error("Upload handler failed:", err);
      res.status(500).json({ error: "Failed to upload photo.", details: err.message });
    }
  }
);

// Update photo metadata (Admin only)
app.put("/api/photos/:id", authenticateToken, requireAdmin, (req: any, res) => {
  const { id } = req.params;
  const { title, description, albumId, isFavorite, location, captureDate, tags, exif } = req.body;

  const db = loadDB();
  const photo = db.photos.find((p) => p.id === id);

  if (!photo) {
    return res.status(404).json({ error: "Photo not found." });
  }

  if (title !== undefined) photo.title = title.trim();
  if (description !== undefined) photo.description = description.trim();
  if (albumId !== undefined) photo.albumId = albumId || null;
  if (isFavorite !== undefined) photo.isFavorite = !!isFavorite;
  if (location !== undefined) photo.location = location.trim();
  if (captureDate !== undefined) photo.captureDate = captureDate;
  if (tags !== undefined) photo.tags = tags;
  if (exif !== undefined) photo.exif = { ...photo.exif, ...exif };

  saveDB(db);

  logActivity(
    req.user.id,
    req.user.username,
    "PHOTO_UPDATE",
    `Updated photo details for '${photo.title}'.`
  );

  res.json(photo);
});

// Delete photo (Trash / Permanent) (Admin only)
app.delete("/api/photos/:id", authenticateToken, requireAdmin, (req: any, res) => {
  const { id } = req.params;
  const db = loadDB();
  const photoIndex = db.photos.findIndex((p) => p.id === id);

  if (photoIndex === -1) {
    return res.status(404).json({ error: "Photo not found." });
  }

  const photo = db.photos[photoIndex];

  if (!photo.isDeleted) {
    // Soft delete -> move to trash
    photo.isDeleted = true;
    photo.deletedAt = new Date().toISOString();
    saveDB(db);

    logActivity(
      req.user.id,
      req.user.username,
      "PHOTO_TRASH",
      `Moved photo '${photo.title}' to Trash.`
    );
    res.json({ success: true, message: "Moved to Trash.", photo });
  } else {
    // Permanent delete
    deletePhotoFiles(id);
    db.photos.splice(photoIndex, 1);
    
    // Check if album cover photo was this deleted photo
    db.albums.forEach((alb) => {
      if (alb.coverPhotoId === id) {
        alb.coverPhotoId = null;
      }
    });

    saveDB(db);

    logActivity(
      req.user.id,
      req.user.username,
      "PHOTO_DELETE_PERM",
      `Permanently deleted photo '${photo.title}'.`
    );
    res.json({ success: true, message: "Permanently deleted photo." });
  }
});

// Bulk move photos (Admin only)
app.post("/api/photos/bulk-move", authenticateToken, requireAdmin, (req: any, res) => {
  const { photoIds, albumId } = req.body;
  if (!Array.isArray(photoIds) || photoIds.length === 0) {
    return res.status(400).json({ error: "photoIds array is required." });
  }

  const db = loadDB();
  let count = 0;

  db.photos.forEach((photo) => {
    if (photoIds.includes(photo.id) && !photo.isDeleted) {
      photo.albumId = albumId || null;
      count++;
    }
  });

  if (count > 0 && albumId) {
    const album = db.albums.find((a) => a.id === albumId);
    if (album) {
      album.updatedAt = new Date().toISOString();
      if (!album.coverPhotoId && photoIds.length > 0) {
        album.coverPhotoId = photoIds[0];
      }
    }
  }

  saveDB(db);
  logActivity(
    req.user.id,
    req.user.username,
    "PHOTO_BULK_MOVE",
    `Moved ${count} photos to album '${albumId || "Root"}'.`
  );

  res.json({ success: true, count });
});

// Bulk copy photos (Admin only)
app.post("/api/photos/bulk-copy", authenticateToken, requireAdmin, (req: any, res) => {
  const { photoIds, albumId } = req.body;
  if (!Array.isArray(photoIds) || photoIds.length === 0) {
    return res.status(400).json({ error: "photoIds array is required." });
  }

  const db = loadDB();
  let count = 0;

  const photosToCopy = db.photos.filter((p) => photoIds.includes(p.id) && !p.isDeleted);
  
  photosToCopy.forEach((photo) => {
    const newId = crypto.randomUUID();
    
    // Copy file buffers on disk
    try {
      const origPath = getPhotoPath(photo.id);
      const thumbPath = getThumbnailPath(photo.id);
      
      if (fs.existsSync(origPath)) {
        fs.copyFileSync(origPath, getPhotoPath(newId));
      }
      if (fs.existsSync(thumbPath)) {
        fs.copyFileSync(thumbPath, getThumbnailPath(newId));
      }

      // Add duplicate photo record
      const copy: Photo = {
        ...photo,
        id: newId,
        title: `${photo.title} (Copy)`,
        albumId: albumId || null,
        uploadDate: new Date().toISOString(),
      };
      
      db.photos.push(copy);
      count++;
    } catch (err) {
      console.error(`Bulk copy failed for photo ${photo.id}:`, err);
    }
  });

  saveDB(db);
  logActivity(
    req.user.id,
    req.user.username,
    "PHOTO_BULK_COPY",
    `Copied ${count} photos into album '${albumId || "Root"}'.`
  );

  res.json({ success: true, count });
});

// Bulk trash / delete photos (Admin only)
app.post("/api/photos/bulk-delete", authenticateToken, requireAdmin, (req: any, res) => {
  const { photoIds, permanent } = req.body;
  if (!Array.isArray(photoIds) || photoIds.length === 0) {
    return res.status(400).json({ error: "photoIds array is required." });
  }

  const db = loadDB();
  let trashCount = 0;
  let permCount = 0;

  if (permanent) {
    // Delete permanently from disk and database
    for (const id of photoIds) {
      const index = db.photos.findIndex((p) => p.id === id);
      if (index !== -1) {
        deletePhotoFiles(id);
        db.photos.splice(index, 1);
        permCount++;
      }
    }
    // Clean cover photos
    db.albums.forEach((alb) => {
      if (photoIds.includes(alb.coverPhotoId || "")) {
        alb.coverPhotoId = null;
      }
    });
  } else {
    // Move to trash
    db.photos.forEach((photo) => {
      if (photoIds.includes(photo.id) && !photo.isDeleted) {
        photo.isDeleted = true;
        photo.deletedAt = new Date().toISOString();
        trashCount++;
      }
    });
  }

  saveDB(db);

  if (permanent) {
    logActivity(
      req.user.id,
      req.user.username,
      "PHOTO_BULK_DELETE_PERM",
      `Permanently deleted ${permCount} photos in bulk.`
    );
    res.json({ success: true, count: permCount, type: "permanent" });
  } else {
    logActivity(
      req.user.id,
      req.user.username,
      "PHOTO_BULK_TRASH",
      `Moved ${trashCount} photos in bulk to Trash.`
    );
    res.json({ success: true, count: trashCount, type: "trash" });
  }
});

// Bulk restore from trash (Admin only)
app.post("/api/photos/bulk-restore", authenticateToken, requireAdmin, (req: any, res) => {
  const { photoIds } = req.body;
  if (!Array.isArray(photoIds) || photoIds.length === 0) {
    return res.status(400).json({ error: "photoIds array is required." });
  }

  const db = loadDB();
  let count = 0;

  db.photos.forEach((photo) => {
    if (photoIds.includes(photo.id) && photo.isDeleted) {
      photo.isDeleted = false;
      photo.deletedAt = null;
      count++;
    }
  });

  saveDB(db);
  logActivity(
    req.user.id,
    req.user.username,
    "PHOTO_BULK_RESTORE",
    `Restored ${count} photos in bulk from Trash.`
  );

  res.json({ success: true, count });
});

// Bulk rename (Admin only)
app.post("/api/photos/bulk-rename", authenticateToken, requireAdmin, (req: any, res) => {
  const { photoIds, baseTitle } = req.body;
  if (!Array.isArray(photoIds) || photoIds.length === 0 || !baseTitle || !baseTitle.trim()) {
    return res.status(400).json({ error: "photoIds and baseTitle are required." });
  }

  const db = loadDB();
  let count = 0;

  // Rename photos sequentially (e.g. "Summer Holiday - 1", "Summer Holiday - 2")
  const photosToRename = db.photos
    .filter((p) => photoIds.includes(p.id) && !p.isDeleted)
    .sort((a, b) => new Date(a.uploadDate).getTime() - new Date(b.uploadDate).getTime());

  photosToRename.forEach((photo, idx) => {
    photo.title = `${baseTitle.trim()} - ${idx + 1}`;
    count++;
  });

  saveDB(db);
  logActivity(
    req.user.id,
    req.user.username,
    "PHOTO_BULK_RENAME",
    `Renamed ${count} photos with base title '${baseTitle}'.`
  );

  res.json({ success: true, count });
});

// --- MEDIA SERVING ENDPOINTS (SECURED!) ---

// View Full Size Photo
app.get("/api/photos/:id/view", (req, res) => {
  // 1. Get token from authorization header OR query parameter (for standard img src tags!)
  const authHeader = req.headers["authorization"];
  let token = authHeader && authHeader.split(" ")[1];
  
  if (!token && req.query.token) {
    token = String(req.query.token);
  }

  if (!token) {
    return res.status(401).json({ error: "Access token required to view media." });
  }

  jwt.verify(token, JWT_SECRET, (err: any, user: any) => {
    if (err) {
      return res.status(403).json({ error: "Invalid token." });
    }

    const db = loadDB();
    const dbUser = db.users.find((u) => u.id === user.id);
    if (!dbUser || !dbUser.isActive) {
      return res.status(403).json({ error: "Inactive user account." });
    }

    const { id } = req.params;
    const photo = db.photos.find((p) => p.id === id);

    if (!photo) {
      return res.status(404).json({ error: "Photo not found." });
    }

    // Security block: Viewer role cannot view deleted (Trash) photos or hidden album photos
    const isViewer = dbUser.role === "viewer";
    if (isViewer) {
      if (photo.isDeleted) {
        return res.status(403).json({ error: "Permission denied." });
      }
      if (photo.albumId) {
        const album = db.albums.find((a) => a.id === photo.albumId);
        if (album && album.isHidden) {
          return res.status(403).json({ error: "Permission denied." });
        }
      }
    }

    const filePath = getPhotoPath(id);
    if (!fs.existsSync(filePath)) {
      return res.status(404).json({ error: "Media file missing from storage." });
    }

    // Set MIME type and stream file
    res.setHeader("Content-Type", photo.mimeType);
    res.setHeader("Cache-Control", "private, max-age=86400"); // Cache secure photos for 1 day
    fs.createReadStream(filePath).pipe(res);
  });
});

// View Thumbnail
app.get("/api/photos/:id/thumbnail", (req, res) => {
  const authHeader = req.headers["authorization"];
  let token = authHeader && authHeader.split(" ")[1];
  
  if (!token && req.query.token) {
    token = String(req.query.token);
  }

  if (!token) {
    return res.status(401).json({ error: "Access token required." });
  }

  jwt.verify(token, JWT_SECRET, (err: any, user: any) => {
    if (err) {
      return res.status(403).json({ error: "Invalid token." });
    }

    const db = loadDB();
    const dbUser = db.users.find((u) => u.id === user.id);
    if (!dbUser || !dbUser.isActive) {
      return res.status(403).json({ error: "Inactive user." });
    }

    const { id } = req.params;
    const photo = db.photos.find((p) => p.id === id);

    if (!photo) {
      return res.status(404).json({ error: "Photo not found." });
    }

    // Check Viewer constraints on hidden/trash
    if (dbUser.role === "viewer") {
      if (photo.isDeleted) return res.status(403).json({ error: "Access denied." });
      if (photo.albumId) {
        const album = db.albums.find((a) => a.id === photo.albumId);
        if (album && album.isHidden) return res.status(403).json({ error: "Access denied." });
      }
    }

    const filePath = getThumbnailPath(id);
    if (!fs.existsSync(filePath)) {
      // Fallback to original photo if thumbnail is somehow missing
      const origPath = getPhotoPath(id);
      if (fs.existsSync(origPath)) {
        res.setHeader("Content-Type", photo.mimeType);
        return fs.createReadStream(origPath).pipe(res);
      }
      return res.status(404).json({ error: "Thumbnail file missing." });
    }

    res.setHeader("Content-Type", photo.mimeType);
    res.setHeader("Cache-Control", "private, max-age=2592000"); // Cache thumbnails for 30 days
    fs.createReadStream(filePath).pipe(res);
  });
});

// Download Photo
app.get("/api/photos/:id/download", (req, res) => {
  const authHeader = req.headers["authorization"];
  let token = authHeader && authHeader.split(" ")[1];
  
  if (!token && req.query.token) {
    token = String(req.query.token);
  }

  if (!token) {
    return res.status(401).json({ error: "Access token required." });
  }

  jwt.verify(token, JWT_SECRET, (err: any, user: any) => {
    if (err) {
      return res.status(403).json({ error: "Invalid token." });
    }

    const db = loadDB();
    const dbUser = db.users.find((u) => u.id === user.id);
    if (!dbUser || !dbUser.isActive) {
      return res.status(403).json({ error: "Inactive user." });
    }

    // Check downloads global flag
    if (!db.settings.downloadsEnabled && dbUser.role !== "admin") {
      return res.status(403).json({ error: "Downloads have been disabled by the Administrator." });
    }

    const { id } = req.params;
    const photo = db.photos.find((p) => p.id === id);

    if (!photo) {
      return res.status(404).json({ error: "Photo not found." });
    }

    // Check Viewer constraints on hidden/trash
    if (dbUser.role === "viewer") {
      if (photo.isDeleted) return res.status(403).json({ error: "Access denied." });
      if (photo.albumId) {
        const album = db.albums.find((a) => a.id === photo.albumId);
        if (album && album.isHidden) return res.status(403).json({ error: "Access denied." });
      }
    }

    const filePath = getPhotoPath(id);
    if (!fs.existsSync(filePath)) {
      return res.status(404).json({ error: "Media file missing from storage." });
    }

    logActivity(
      dbUser.id,
      dbUser.username,
      "PHOTO_DOWNLOAD",
      `Downloaded photo '${photo.title}' (${photo.filename}).`
    );

    res.setHeader("Content-Disposition", `attachment; filename="${photo.filename}"`);
    res.setHeader("Content-Type", photo.mimeType);
    fs.createReadStream(filePath).pipe(res);
  });
});

// --- ADMIN CONTROL & STATS ---

// Stats & logs dashboard (Admin only)
app.get("/api/admin/stats", authenticateToken, requireAdmin, (req, res) => {
  const db = loadDB();
  const storage = getStorageUsage();

  const totalAlbums = db.albums.length;
  const totalPhotos = db.photos.filter((p) => !p.isDeleted).length;
  const trashPhotos = db.photos.filter((p) => p.isDeleted).length;
  const activeUsersCount = db.users.filter((u) => u.isActive).length;

  res.json({
    totalAlbums,
    totalPhotos,
    trashPhotos,
    activeUsersCount,
    storageUsage: storage,
    activityLogs: db.activityLogs.slice(0, 50), // Send recent 50 logs
  });
});

// Backups administration (Admin only)
app.get("/api/admin/backups", authenticateToken, requireAdmin, (req, res) => {
  const backups = listBackups();
  res.json(backups);
});

// Create backup (Admin only)
app.post("/api/admin/backups", authenticateToken, requireAdmin, (req: any, res) => {
  const backupId = createBackup();
  res.status(201).json({ success: true, backupId });
});

// Restore backup (Admin only)
app.post("/api/admin/backups/:id/restore", authenticateToken, requireAdmin, (req: any, res) => {
  const { id } = req.params;
  const success = restoreBackup(id);
  if (success) {
    res.json({ success: true, message: `System state successfully restored from ${id}.` });
  } else {
    res.status(400).json({ error: `Failed to restore from backup ${id}.` });
  }
});

// Delete backup (Admin only)
app.delete("/api/admin/backups/:id", authenticateToken, requireAdmin, (req: any, res) => {
  const { id } = req.params;
  const success = deleteBackup(id);
  if (success) {
    res.json({ success: true, message: `Backup file ${id} successfully deleted.` });
  } else {
    res.status(404).json({ error: "Backup file not found." });
  }
});

// --- VITE MIDDLEWARE CONFIGURATION ---

async function startServer() {
  // Vite middleware for development
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), "dist");
    app.use(express.static(distPath));
    app.get("*", (req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Private Photo Gallery Server running on port ${PORT}`);
  });
}

startServer();
