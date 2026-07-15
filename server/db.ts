import fs from "fs";
import path from "path";
import crypto from "crypto";

const DATA_DIR = path.join(process.cwd(), "data");
const PHOTOS_DIR = path.join(DATA_DIR, "photos");
const THUMBNAILS_DIR = path.join(DATA_DIR, "thumbnails");
const BACKUPS_DIR = path.join(DATA_DIR, "backups");
const DB_FILE = path.join(DATA_DIR, "database.json");

// Ensure directories exist
function ensureDirectories() {
  if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
  if (!fs.existsSync(PHOTOS_DIR)) fs.mkdirSync(PHOTOS_DIR, { recursive: true });
  if (!fs.existsSync(THUMBNAILS_DIR)) fs.mkdirSync(THUMBNAILS_DIR, { recursive: true });
  if (!fs.existsSync(BACKUPS_DIR)) fs.mkdirSync(BACKUPS_DIR, { recursive: true });
}

export interface User {
  id: string;
  username: string;
  passwordHash: string;
  role: "admin" | "viewer";
  createdAt: string;
  isActive: boolean;
}

export interface Album {
  id: string;
  name: string;
  parentId: string | null;
  coverPhotoId: string | null;
  isPinned: boolean;
  isHidden: boolean;
  isFavorite: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface Photo {
  id: string;
  title: string;
  description: string;
  filename: string;
  mimeType: string;
  fileSize: number;
  resolution: string;
  albumId: string | null;
  isFavorite: boolean;
  isDeleted: boolean;
  deletedAt: string | null;
  tags: string[];
  location: string;
  captureDate: string;
  uploadDate: string;
  exif: {
    make?: string;
    model?: string;
    fNumber?: string;
    iso?: string;
    exposureTime?: string;
    focalLength?: string;
  };
  md5: string;
}

export interface ActivityLog {
  id: string;
  userId: string | null;
  username: string;
  action: string;
  details: string;
  timestamp: string;
}

export interface AppSettings {
  downloadsEnabled: boolean;
  sharingEnabled: boolean;
}

export interface DBState {
  settings: AppSettings;
  users: User[];
  albums: Album[];
  photos: Photo[];
  activityLogs: ActivityLog[];
}

// Generate secure password hash
export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString("hex");
  const hash = crypto.pbkdf2Sync(password, salt, 1000, 64, "sha512").toString("hex");
  return `${salt}:${hash}`;
}

// Verify password
export function verifyPassword(password: string, storedHash: string): boolean {
  const [salt, originalHash] = storedHash.split(":");
  if (!salt || !originalHash) return false;
  const hash = crypto.pbkdf2Sync(password, salt, 1000, 64, "sha512").toString("hex");
  return hash === originalHash;
}

// Default state
const defaultState: DBState = {
  settings: {
    downloadsEnabled: true,
    sharingEnabled: true,
  },
  users: [
    {
      id: "admin-id",
      username: "admin",
      passwordHash: hashPassword("admin123"), // Default admin password (overridden by env below if specified)
      role: "admin",
      createdAt: new Date().toISOString(),
      isActive: true,
    }
  ],
  albums: [
    {
      id: "family-album",
      name: "Family Holidays",
      parentId: null,
      coverPhotoId: null,
      isPinned: true,
      isHidden: false,
      isFavorite: true,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    },
    {
      id: "nature-album",
      name: "Nature & Landscapes",
      parentId: null,
      coverPhotoId: null,
      isPinned: false,
      isHidden: false,
      isFavorite: false,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    }
  ],
  photos: [],
  activityLogs: [
    {
      id: "initial-log",
      userId: null,
      username: "System",
      action: "SYSTEM_INIT",
      details: "Private Photo Gallery system initialized successfully.",
      timestamp: new Date().toISOString(),
    }
  ],
};

// Global DB variable
let cachedDB: DBState | null = null;

// Enforces admin credentials from environment variables if present
function syncAdminCredentials(state: DBState) {
  const envAdminUsername = process.env.ADMIN_USERNAME;
  const envAdminPassword = process.env.ADMIN_PASSWORD;

  if (envAdminUsername && envAdminPassword) {
    const adminIndex = state.users.findIndex((u) => u.role === "admin");
    if (adminIndex >= 0) {
      // Synchronize existing admin
      state.users[adminIndex].username = envAdminUsername.trim();
      state.users[adminIndex].passwordHash = hashPassword(envAdminPassword);
    } else {
      // Create new admin if none exists
      state.users.push({
        id: "admin-id",
        username: envAdminUsername.trim(),
        passwordHash: hashPassword(envAdminPassword),
        role: "admin",
        createdAt: new Date().toISOString(),
        isActive: true,
      });
    }
  }
}

export function loadDB(): DBState {
  ensureDirectories();
  if (cachedDB) return cachedDB;

  if (!fs.existsSync(DB_FILE)) {
    // Customize defaultState with environment variables if present
    const state = JSON.parse(JSON.stringify(defaultState)) as DBState;
    syncAdminCredentials(state);
    saveDB(state);
    cachedDB = state;
    return state;
  }

  try {
    const data = fs.readFileSync(DB_FILE, "utf-8");
    const parsed = JSON.parse(data) as DBState;
    
    // Auto-migrate if any keys are missing
    if (!parsed.settings) parsed.settings = defaultState.settings;
    if (!parsed.users) parsed.users = defaultState.users;
    if (!parsed.albums) parsed.albums = defaultState.albums;
    if (!parsed.photos) parsed.photos = defaultState.photos;
    if (!parsed.activityLogs) parsed.activityLogs = defaultState.activityLogs;

    // Enforce environment variable admin credentials at runtime
    syncAdminCredentials(parsed);

    // Auto-clean trash items older than 30 days
    const now = new Date();
    const thirtyDaysAgo = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
    let modified = false;

    parsed.photos = parsed.photos.filter((p) => {
      if (p.isDeleted && p.deletedAt) {
        const delDate = new Date(p.deletedAt);
        if (delDate < thirtyDaysAgo) {
          // Permanently delete file from disk
          const origPath = path.join(PHOTOS_DIR, p.id);
          const thumbPath = path.join(THUMBNAILS_DIR, p.id);
          if (fs.existsSync(origPath)) fs.unlinkSync(origPath);
          if (fs.existsSync(thumbPath)) fs.unlinkSync(thumbPath);
          modified = true;
          return false; // Remove from database array
        }
      }
      return true;
    });

    saveDB(parsed);
    cachedDB = parsed;
    return parsed;
  } catch (err) {
    console.error("Failed to load database, falling back to default:", err);
    const fallback = JSON.parse(JSON.stringify(defaultState)) as DBState;
    syncAdminCredentials(fallback);
    return fallback;
  }
}

export function saveDB(state: DBState) {
  ensureDirectories();
  // Safe write using temp file
  const tempFile = `${DB_FILE}.tmp`;
  fs.writeFileSync(tempFile, JSON.stringify(state, null, 2), "utf-8");
  fs.renameSync(tempFile, DB_FILE);
  cachedDB = state;
}

export function logActivity(userId: string | null, username: string, action: string, details: string) {
  const db = loadDB();
  const log: ActivityLog = {
    id: crypto.randomUUID(),
    userId,
    username,
    action,
    details,
    timestamp: new Date().toISOString(),
  };
  db.activityLogs.unshift(log);
  
  // Cap logs at 1000 items to prevent unbounded file growth
  if (db.activityLogs.length > 1000) {
    db.activityLogs = db.activityLogs.slice(0, 1000);
  }
  
  saveDB(db);
}

export function getPhotoPath(photoId: string): string {
  return path.join(PHOTOS_DIR, photoId);
}

export function getThumbnailPath(photoId: string): string {
  return path.join(THUMBNAILS_DIR, photoId);
}

export function savePhotoFile(photoId: string, buffer: Buffer) {
  ensureDirectories();
  fs.writeFileSync(getPhotoPath(photoId), buffer);
}

export function saveThumbnailFile(photoId: string, buffer: Buffer) {
  ensureDirectories();
  fs.writeFileSync(getThumbnailPath(photoId), buffer);
}

export function deletePhotoFiles(photoId: string) {
  const orig = getPhotoPath(photoId);
  const thumb = getThumbnailPath(photoId);
  if (fs.existsSync(orig)) fs.unlinkSync(orig);
  if (fs.existsSync(thumb)) fs.unlinkSync(thumb);
}

export function createBackup(): string {
  ensureDirectories();
  const db = loadDB();
  const backupId = `backup_${Date.now()}_${new Date().toISOString().split("T")[0]}`;
  const backupPath = path.join(BACKUPS_DIR, `${backupId}.json`);
  
  // Backup state
  const backupContent = {
    timestamp: new Date().toISOString(),
    dbState: db,
  };
  
  fs.writeFileSync(backupPath, JSON.stringify(backupContent, null, 2), "utf-8");
  logActivity("system", "System", "BACKUP_CREATE", `Database backup ${backupId} created.`);
  return backupId;
}

export function listBackups(): { id: string; date: string; size: number }[] {
  ensureDirectories();
  const files = fs.readdirSync(BACKUPS_DIR);
  return files
    .filter((f) => f.endsWith(".json"))
    .map((f) => {
      const filePath = path.join(BACKUPS_DIR, f);
      const stat = fs.statSync(filePath);
      return {
        id: f.replace(".json", ""),
        date: stat.mtime.toISOString(),
        size: stat.size,
      };
    })
    .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
}

export function restoreBackup(backupId: string): boolean {
  ensureDirectories();
  const backupPath = path.join(BACKUPS_DIR, `${backupId}.json`);
  if (!fs.existsSync(backupPath)) return false;
  
  try {
    const content = fs.readFileSync(backupPath, "utf-8");
    const parsed = JSON.parse(content);
    if (parsed && parsed.dbState) {
      saveDB(parsed.dbState);
      logActivity("system", "System", "BACKUP_RESTORE", `Database restored from backup ${backupId}.`);
      return true;
    }
  } catch (err) {
    console.error("Backup restore failed:", err);
  }
  return false;
}

export function deleteBackup(backupId: string): boolean {
  ensureDirectories();
  const backupPath = path.join(BACKUPS_DIR, `${backupId}.json`);
  if (fs.existsSync(backupPath)) {
    fs.unlinkSync(backupPath);
    logActivity("system", "System", "BACKUP_DELETE", `Backup ${backupId} deleted.`);
    return true;
  }
  return false;
}

export function getStorageUsage(): { photosSize: number; thumbnailsSize: number; totalSize: number } {
  ensureDirectories();
  let photosSize = 0;
  let thumbnailsSize = 0;

  if (fs.existsSync(PHOTOS_DIR)) {
    const files = fs.readdirSync(PHOTOS_DIR);
    for (const f of files) {
      photosSize += fs.statSync(path.join(PHOTOS_DIR, f)).size;
    }
  }

  if (fs.existsSync(THUMBNAILS_DIR)) {
    const files = fs.readdirSync(THUMBNAILS_DIR);
    for (const f of files) {
      thumbnailsSize += fs.statSync(path.join(THUMBNAILS_DIR, f)).size;
    }
  }

  return {
    photosSize,
    thumbnailsSize,
    totalSize: photosSize + thumbnailsSize,
  };
}
