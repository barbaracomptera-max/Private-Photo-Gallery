export interface User {
  id: string;
  username: string;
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
  photosCount?: number;
}

export interface EXIFData {
  make?: string;
  model?: string;
  fNumber?: string;
  iso?: string;
  exposureTime?: string;
  focalLength?: string;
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
  exif?: EXIFData;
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

export interface Backup {
  id: string;
  date: string;
  size: number;
}

export interface StorageUsage {
  photosSize: number;
  thumbnailsSize: number;
  totalSize: number;
}

export interface DashboardStats {
  totalAlbums: number;
  totalPhotos: number;
  trashPhotos: number;
  activeUsersCount: number;
  storageUsage: StorageUsage;
  activityLogs: ActivityLog[];
}

export interface AppSettings {
  downloadsEnabled: boolean;
  sharingEnabled: boolean;
}

export type GridSize = "small" | "normal" | "large" | "masonry";
