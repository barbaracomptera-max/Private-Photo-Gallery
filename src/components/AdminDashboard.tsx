import React, { useState, useEffect } from "react";
import {
  Users,
  Settings,
  Database,
  Shield,
  Activity,
  Plus,
  RefreshCw,
  Key,
  Trash2,
  CheckCircle,
  ToggleLeft,
  ToggleRight,
  HardDrive,
  UserCheck,
  FolderMinus,
  RotateCcw,
} from "lucide-react";
import { motion } from "motion/react";
import { User, ActivityLog, Backup, DashboardStats, AppSettings } from "../types";

interface AdminDashboardProps {
  token: string;
  onSettingsUpdated: () => void;
}

export default function AdminDashboard({ token, onSettingsUpdated }: AdminDashboardProps) {
  const [activeTab, setActiveTab] = useState<"stats" | "users" | "settings" | "backups" | "logs">("stats");
  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [users, setUsers] = useState<User[]>([]);
  const [settings, setSettings] = useState<AppSettings | null>(null);
  const [backups, setBackups] = useState<Backup[]>([]);
  const [isLoading, setIsLoading] = useState(false);

  // User form states
  const [newUsername, setNewUsername] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [newRole, setNewRole] = useState<"admin" | "viewer">("viewer");
  const [resettingUserId, setResettingUserId] = useState<string | null>(null);
  const [resetPasswordVal, setResetPasswordVal] = useState("");

  const fetchStats = async () => {
    try {
      const res = await fetch("/api/admin/stats", {
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await res.json();
      setStats(data);
    } catch (err) {}
  };

  const fetchUsers = async () => {
    try {
      const res = await fetch("/api/users", {
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await res.json();
      setUsers(data);
    } catch (err) {}
  };

  const fetchSettings = async () => {
    try {
      const res = await fetch("/api/settings");
      const data = await res.json();
      setSettings(data);
    } catch (err) {}
  };

  const fetchBackups = async () => {
    try {
      const res = await fetch("/api/admin/backups", {
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await res.json();
      setBackups(data);
    } catch (err) {}
  };

  const loadAllData = async () => {
    setIsLoading(true);
    await Promise.all([fetchStats(), fetchUsers(), fetchSettings(), fetchBackups()]);
    setIsLoading(false);
  };

  useEffect(() => {
    loadAllData();
  }, []);

  // Format bytes to readable size
  const formatBytes = (bytes: number) => {
    if (bytes === 0) return "0 Bytes";
    const k = 1024;
    const sizes = ["Bytes", "KB", "MB", "GB", "TB"];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + " " + sizes[i];
  };

  // User Actions
  const handleCreateUser = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newUsername.trim() || !newPassword.trim()) return;

    try {
      const res = await fetch("/api/users", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          username: newUsername.trim(),
          password: newPassword,
          role: newRole,
        }),
      });

      if (!res.ok) {
        const err = await res.json();
        throw new Error(err.error || "Failed to create user");
      }

      setNewUsername("");
      setNewPassword("");
      setNewRole("viewer");
      fetchUsers();
      fetchStats();
      alert("User account successfully created!");
    } catch (err: any) {
      alert(err.message);
    }
  };

  const handleToggleUserStatus = async (id: string, currentStatus: boolean) => {
    try {
      const res = await fetch(`/api/users/${id}`, {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ isActive: !currentStatus }),
      });
      if (res.ok) {
        fetchUsers();
        fetchStats();
      }
    } catch (err) {}
  };

  const handleToggleUserRole = async (id: string, currentRole: "admin" | "viewer") => {
    const nextRole = currentRole === "admin" ? "viewer" : "admin";
    try {
      const res = await fetch(`/api/users/${id}`, {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ role: nextRole }),
      });
      if (res.ok) fetchUsers();
    } catch (err) {}
  };

  const handleDeleteUser = async (id: string, username: string) => {
    if (confirm(`Permanently delete user account '${username}'?`)) {
      try {
        const res = await fetch(`/api/users/${id}`, {
          method: "DELETE",
          headers: { Authorization: `Bearer ${token}` },
        });
        if (res.ok) {
          fetchUsers();
          fetchStats();
        }
      } catch (err) {}
    }
  };

  const handleResetPassword = async (id: string) => {
    if (!resetPasswordVal.trim() || resetPasswordVal.length < 6) {
      alert("Password must be at least 6 characters.");
      return;
    }

    try {
      const res = await fetch(`/api/users/${id}/reset-password`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ password: resetPasswordVal }),
      });

      if (res.ok) {
        setResettingUserId(null);
        setResetPasswordVal("");
        alert("Password successfully reset.");
      }
    } catch (err) {}
  };

  // Backup actions
  const handleCreateBackup = async () => {
    try {
      const res = await fetch("/api/admin/backups", {
        method: "POST",
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.ok) {
        fetchBackups();
        fetchStats();
        alert("System database backup generated successfully!");
      }
    } catch (err) {}
  };

  const handleRestoreBackup = async (id: string) => {
    if (confirm("Restore database from this backup? Current state will be overwritten.")) {
      try {
        const res = await fetch(`/api/admin/backups/${id}/restore`, {
          method: "POST",
          headers: { Authorization: `Bearer ${token}` },
        });
        if (res.ok) {
          loadAllData();
          alert("Database state successfully restored from backup.");
        }
      } catch (err) {}
    }
  };

  const handleDeleteBackup = async (id: string) => {
    if (confirm("Delete this backup file permanently?")) {
      try {
        const res = await fetch(`/api/admin/backups/${id}`, {
          method: "DELETE",
          headers: { Authorization: `Bearer ${token}` },
        });
        if (res.ok) {
          fetchBackups();
          fetchStats();
        }
      } catch (err) {}
    }
  };

  // Settings Actions
  const handleToggleSettings = async (field: "downloadsEnabled" | "sharingEnabled", currentValue: boolean) => {
    try {
      const body = { [field]: !currentValue };
      const res = await fetch("/api/admin/settings", {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(body),
      });

      if (res.ok) {
        fetchSettings();
        fetchStats();
        onSettingsUpdated();
      }
    } catch (err) {}
  };

  return (
    <div className="bg-white dark:bg-gray-800 rounded-2xl shadow-sm border border-gray-100 dark:border-gray-700/50 overflow-hidden transition-all duration-300">
      {/* Tab bar */}
      <div className="flex border-b border-gray-100 dark:border-gray-700/80 bg-gray-50/50 dark:bg-gray-900/10 overflow-x-auto">
        <button
          onClick={() => setActiveTab("stats")}
          className={`flex items-center gap-2 px-5 py-4 border-b-2 text-xs font-bold uppercase tracking-wider transition-colors shrink-0 ${
            activeTab === "stats"
              ? "border-blue-500 text-blue-600 dark:text-blue-400 bg-white dark:bg-gray-800/40"
              : "border-transparent text-gray-500 hover:text-gray-700 dark:hover:text-gray-300"
          }`}
        >
          <HardDrive size={15} /> System Overview
        </button>
        <button
          onClick={() => setActiveTab("users")}
          className={`flex items-center gap-2 px-5 py-4 border-b-2 text-xs font-bold uppercase tracking-wider transition-colors shrink-0 ${
            activeTab === "users"
              ? "border-blue-500 text-blue-600 dark:text-blue-400 bg-white dark:bg-gray-800/40"
              : "border-transparent text-gray-500 hover:text-gray-700 dark:hover:text-gray-300"
          }`}
        >
          <Users size={15} /> User Management
        </button>
        <button
          onClick={() => setActiveTab("settings")}
          className={`flex items-center gap-2 px-5 py-4 border-b-2 text-xs font-bold uppercase tracking-wider transition-colors shrink-0 ${
            activeTab === "settings"
              ? "border-blue-500 text-blue-600 dark:text-blue-400 bg-white dark:bg-gray-800/40"
              : "border-transparent text-gray-500 hover:text-gray-700 dark:hover:text-gray-300"
          }`}
        >
          <Settings size={15} /> Global Policies
        </button>
        <button
          onClick={() => setActiveTab("backups")}
          className={`flex items-center gap-2 px-5 py-4 border-b-2 text-xs font-bold uppercase tracking-wider transition-colors shrink-0 ${
            activeTab === "backups"
              ? "border-blue-500 text-blue-600 dark:text-blue-400 bg-white dark:bg-gray-800/40"
              : "border-transparent text-gray-500 hover:text-gray-700 dark:hover:text-gray-300"
          }`}
        >
          <Database size={15} /> Backup / Recovery
        </button>
        <button
          onClick={() => setActiveTab("logs")}
          className={`flex items-center gap-2 px-5 py-4 border-b-2 text-xs font-bold uppercase tracking-wider transition-colors shrink-0 ${
            activeTab === "logs"
              ? "border-blue-500 text-blue-600 dark:text-blue-400 bg-white dark:bg-gray-800/40"
              : "border-transparent text-gray-500 hover:text-gray-700 dark:hover:text-gray-300"
          }`}
        >
          <Activity size={15} /> Activity Logs
        </button>
      </div>

      <div className="p-6">
        {/* Loader */}
        {isLoading && (
          <div className="flex items-center justify-center py-12 text-blue-500">
            <RefreshCw size={24} className="animate-spin mr-2" />
            <span className="text-sm font-semibold">Loading system parameters...</span>
          </div>
        )}

        {!isLoading && (
          <div>
            {/* STATS TAB */}
            {activeTab === "stats" && stats && (
              <div className="space-y-6">
                {/* Stats grid */}
                <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                  <div className="bg-gray-50 dark:bg-gray-900/30 p-5 rounded-2xl border border-gray-100 dark:border-gray-800">
                    <span className="block text-[11px] font-bold text-gray-400 uppercase tracking-wider">
                      Active Photos
                    </span>
                    <span className="text-2xl font-bold text-gray-950 dark:text-white mt-1 block">
                      {stats.totalPhotos}
                    </span>
                  </div>
                  <div className="bg-gray-50 dark:bg-gray-900/30 p-5 rounded-2xl border border-gray-100 dark:border-gray-800">
                    <span className="block text-[11px] font-bold text-gray-400 uppercase tracking-wider">
                      Total Albums
                    </span>
                    <span className="text-2xl font-bold text-gray-950 dark:text-white mt-1 block">
                      {stats.totalAlbums}
                    </span>
                  </div>
                  <div className="bg-gray-50 dark:bg-gray-900/30 p-5 rounded-2xl border border-gray-100 dark:border-gray-800">
                    <span className="block text-[11px] font-bold text-gray-400 uppercase tracking-wider">
                      Storage Used
                    </span>
                    <span className="text-lg font-bold text-gray-950 dark:text-white mt-2.5 block truncate">
                      {formatBytes(stats.storageUsage.totalSize)}
                    </span>
                    <span className="text-[9px] text-gray-400 font-mono mt-0.5 block">
                      Originals: {formatBytes(stats.storageUsage.photosSize)}
                    </span>
                  </div>
                  <div className="bg-gray-50 dark:bg-gray-900/30 p-5 rounded-2xl border border-gray-100 dark:border-gray-800">
                    <span className="block text-[11px] font-bold text-gray-400 uppercase tracking-wider">
                      Auth Registry
                    </span>
                    <span className="text-2xl font-bold text-gray-950 dark:text-white mt-1 block">
                      {stats.activeUsersCount} <span className="text-xs text-gray-400 font-normal">Active</span>
                    </span>
                  </div>
                </div>

                {/* Sub layout for storage limit visual */}
                <div className="p-5 bg-blue-50/40 dark:bg-blue-950/10 border border-blue-100/50 dark:border-blue-900/20 rounded-2xl">
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-xs font-semibold text-blue-800 dark:text-blue-300">
                      Cloud Container Storage allocation
                    </span>
                    <span className="text-xs font-bold text-blue-900 dark:text-blue-400">
                      {((stats.storageUsage.totalSize / (1024 * 1024 * 1024)) * 100).toFixed(2)}% of 1 GB Free Tier
                    </span>
                  </div>
                  <div className="w-full h-2 bg-blue-100 dark:bg-blue-900/30 rounded-full overflow-hidden">
                    <div
                      className="h-full bg-blue-500 rounded-full"
                      style={{
                        width: `${Math.min(
                          (stats.storageUsage.totalSize / (1024 * 1024 * 1024)) * 100,
                          100
                        )}%`,
                      }}
                    />
                  </div>
                  <p className="text-[10px] text-gray-400 mt-2">
                    Storage resides inside the ephemeral Cloud Run sandbox container. Recommended to create backups routinely.
                  </p>
                </div>
              </div>
            )}

            {/* USERS MANAGEMENT TAB */}
            {activeTab === "users" && (
              <div className="space-y-6">
                {/* User creation form */}
                <form
                  onSubmit={handleCreateUser}
                  className="p-5 bg-gray-50/50 dark:bg-gray-900/20 border border-gray-100 dark:border-gray-800 rounded-2xl flex flex-col md:flex-row gap-4 items-end"
                >
                  <div className="flex-1 space-y-1 w-full">
                    <label className="text-[10px] font-bold text-gray-400 uppercase">
                      New Username
                    </label>
                    <input
                      type="text"
                      placeholder="e.g. grandpa_joe"
                      value={newUsername}
                      onChange={(e) => setNewUsername(e.target.value)}
                      className="w-full text-xs p-2.5 bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-750 text-gray-900 dark:text-white rounded-xl focus:outline-none focus:ring-1 focus:ring-blue-500"
                    />
                  </div>
                  <div className="flex-1 space-y-1 w-full">
                    <label className="text-[10px] font-bold text-gray-400 uppercase">
                      Password
                    </label>
                    <input
                      type="password"
                      placeholder="Min 6 chars"
                      value={newPassword}
                      onChange={(e) => setNewPassword(e.target.value)}
                      className="w-full text-xs p-2.5 bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-750 text-gray-900 dark:text-white rounded-xl focus:outline-none focus:ring-1 focus:ring-blue-500"
                    />
                  </div>
                  <div className="w-full md:w-36 space-y-1">
                    <label className="text-[10px] font-bold text-gray-400 uppercase">
                      Role
                    </label>
                    <select
                      value={newRole}
                      onChange={(e) => setNewRole(e.target.value as any)}
                      className="w-full text-xs p-2.5 bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-750 text-gray-900 dark:text-white rounded-xl focus:outline-none focus:ring-1 focus:ring-blue-500"
                    >
                      <option value="viewer">Viewer (Read Only)</option>
                      <option value="admin">Admin (Full Control)</option>
                    </select>
                  </div>
                  <button
                    type="submit"
                    className="py-2.5 px-4 bg-blue-600 hover:bg-blue-700 text-white font-semibold text-xs rounded-xl shadow-lg shadow-blue-500/10 cursor-pointer w-full md:w-auto h-[38px] flex items-center justify-center gap-1 shrink-0"
                  >
                    <Plus size={14} /> Add User
                  </button>
                </form>

                {/* Users List */}
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="border-b border-gray-150 dark:border-gray-700 text-gray-400 text-[10px] uppercase font-bold tracking-wider">
                        <th className="py-3 px-4">Username</th>
                        <th className="py-3 px-4">Role</th>
                        <th className="py-3 px-4">Registered</th>
                        <th className="py-3 px-4 text-center">Active Status</th>
                        <th className="py-3 px-4 text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="text-xs">
                      {users.map((user) => (
                        <tr
                          key={user.id}
                          className="border-b border-gray-50 dark:border-gray-800 hover:bg-gray-50/40 dark:hover:bg-gray-900/10"
                        >
                          <td className="py-3 px-4 font-semibold text-gray-900 dark:text-white">
                            {user.username}
                          </td>
                          <td className="py-3 px-4">
                            <button
                              onClick={() => handleToggleUserRole(user.id, user.role)}
                              className={`px-2.5 py-0.5 rounded-full font-bold text-[9px] uppercase tracking-wider ${
                                user.role === "admin"
                                  ? "bg-purple-50 dark:bg-purple-900/20 text-purple-600 dark:text-purple-400"
                                  : "bg-blue-50 dark:bg-blue-900/20 text-blue-600 dark:text-blue-400"
                              }`}
                            >
                              {user.role}
                            </button>
                          </td>
                          <td className="py-3 px-4 text-gray-400 font-mono">
                            {new Date(user.createdAt).toLocaleDateString()}
                          </td>
                          <td className="py-3 px-4 text-center">
                            <button
                              onClick={() => handleToggleUserStatus(user.id, user.isActive)}
                              className="focus:outline-none"
                            >
                              {user.isActive ? (
                                <span className="text-emerald-500 inline-flex items-center gap-1 font-semibold">
                                  <UserCheck size={14} /> Enabled
                                </span>
                              ) : (
                                <span className="text-gray-400 inline-flex items-center gap-1">
                                  <FolderMinus size={14} /> Disabled
                                </span>
                              )}
                            </button>
                          </td>
                          <td className="py-3 px-4 text-right space-x-2">
                            {resettingUserId === user.id ? (
                              <div className="inline-flex gap-1.5 items-center">
                                <input
                                  type="text"
                                  placeholder="New password"
                                  value={resetPasswordVal}
                                  onChange={(e) => setEditPasswordString(e.target.value)}
                                  className="p-1 border border-gray-200 dark:border-gray-700 text-[10px] rounded bg-white dark:bg-gray-900 w-28 text-gray-950 dark:text-white"
                                />
                                <button
                                  onClick={() => handleResetPassword(user.id)}
                                  className="text-[10px] font-bold text-emerald-500 hover:underline"
                                >
                                  Save
                                </button>
                                <button
                                  onClick={() => setResettingUserId(null)}
                                  className="text-[10px] text-gray-400 hover:underline"
                                >
                                  Cancel
                                </button>
                              </div>
                            ) : (
                              <button
                                onClick={() => setResettingUserId(user.id)}
                                className="p-1.5 text-gray-400 hover:text-blue-500 rounded-lg hover:bg-gray-100 dark:hover:bg-gray-700/60 transition-colors inline-flex items-center gap-1"
                                title="Reset Password"
                              >
                                <Key size={13} /> <span className="text-[10px] font-semibold">Reset</span>
                              </button>
                            )}

                            <button
                              onClick={() => handleDeleteUser(user.id, user.username)}
                              className="p-1.5 text-gray-400 hover:text-red-500 rounded-lg hover:bg-gray-100 dark:hover:bg-gray-700/60 transition-colors inline-flex items-center"
                              title="Delete Account"
                            >
                              <Trash2 size={13} />
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {/* GLOBAL POLICIES TAB */}
            {activeTab === "settings" && settings && (
              <div className="max-w-xl space-y-6">
                <div className="space-y-4">
                  {/* Photo Downloads */}
                  <div className="flex items-center justify-between p-4 bg-gray-50/50 dark:bg-gray-900/15 border border-gray-100 dark:border-gray-800 rounded-2xl">
                    <div>
                      <h4 className="text-sm font-semibold text-gray-950 dark:text-white">
                        Allow Photo Downloads
                      </h4>
                      <p className="text-xs text-gray-400 mt-1 max-w-sm">
                        Permit non-admin viewers to download full-resolution original media files.
                      </p>
                    </div>
                    <button
                      onClick={() => handleToggleSettings("downloadsEnabled", settings.downloadsEnabled)}
                      className="focus:outline-none"
                    >
                      {settings.downloadsEnabled ? (
                        <ToggleRight className="text-blue-600 dark:text-blue-400" size={38} />
                      ) : (
                        <ToggleLeft className="text-gray-300 dark:text-gray-600" size={38} />
                      )}
                    </button>
                  </div>

                  {/* Public Sharing (Placeholder constraint reminder) */}
                  <div className="flex items-center justify-between p-4 bg-gray-50/50 dark:bg-gray-900/15 border border-gray-100 dark:border-gray-800 rounded-2xl">
                    <div>
                      <h4 className="text-sm font-semibold text-gray-950 dark:text-white">
                        Enable Anonymous Sharing
                      </h4>
                      <p className="text-xs text-gray-400 mt-1 max-w-sm">
                        Enforce role checks on direct asset URLs to protect family privacy.
                      </p>
                    </div>
                    <button
                      onClick={() => handleToggleSettings("sharingEnabled", settings.sharingEnabled)}
                      className="focus:outline-none"
                    >
                      {settings.sharingEnabled ? (
                        <ToggleRight className="text-blue-600 dark:text-blue-400" size={38} />
                      ) : (
                        <ToggleLeft className="text-gray-300 dark:text-gray-600" size={38} />
                      )}
                    </button>
                  </div>
                </div>

                <div className="p-4 bg-yellow-50 dark:bg-yellow-950/20 text-yellow-800 dark:text-yellow-400/80 border border-yellow-100 dark:border-yellow-900/30 rounded-xl flex items-start gap-3 text-xs leading-relaxed">
                  <Shield size={16} className="shrink-0 mt-0.5" />
                  <div>
                    <span className="font-bold block mb-0.5">Secure Encryption Standard</span>
                    Passwords are securely salted and hashed using PBKDF2 on the server. Sessions are signed with private JSON Web Tokens. Original assets cannot be scraped directly without auth signatures.
                  </div>
                </div>
              </div>
            )}

            {/* BACKUPS TAB */}
            {activeTab === "backups" && (
              <div className="space-y-6">
                <div className="flex items-center justify-between">
                  <div>
                    <h3 className="text-sm font-bold text-gray-900 dark:text-white uppercase tracking-wider">
                      Database Backups
                    </h3>
                    <p className="text-xs text-gray-400 mt-1">
                      Save instant JSON state records of users, album configurations, photo tags, logs, and policies.
                    </p>
                  </div>
                  <button
                    onClick={handleCreateBackup}
                    className="py-2 px-3 bg-blue-600 hover:bg-blue-700 text-white font-semibold text-xs rounded-xl shadow-md shadow-blue-500/10 cursor-pointer flex items-center gap-1.5"
                  >
                    <Plus size={14} /> Capture Backup
                  </button>
                </div>

                {/* Backups Queue */}
                <div className="space-y-3">
                  {backups.length === 0 ? (
                    <p className="text-xs italic text-gray-400 text-center py-6">
                      No database backup points exist. Capture one above.
                    </p>
                  ) : (
                    backups.map((bk) => (
                      <div
                        key={bk.id}
                        className="flex items-center justify-between p-4 bg-gray-50 dark:bg-gray-900/30 border border-gray-100 dark:border-gray-800 rounded-2xl text-xs"
                      >
                        <div>
                          <span className="block font-semibold text-gray-800 dark:text-gray-200">
                            {bk.id}
                          </span>
                          <span className="text-[10px] text-gray-400 font-mono block mt-1">
                            Captured: {new Date(bk.date).toLocaleString()} &nbsp;|&nbsp; Size: {formatBytes(bk.size)}
                          </span>
                        </div>
                        <div className="flex items-center gap-2">
                          <button
                            onClick={() => handleRestoreBackup(bk.id)}
                            className="p-1.5 text-gray-500 hover:text-blue-500 hover:bg-gray-100 dark:hover:bg-gray-800 rounded-lg transition-colors inline-flex items-center gap-1"
                            title="Restore database to this state"
                          >
                            <RotateCcw size={14} /> <span className="font-semibold text-[10px]">Restore</span>
                          </button>
                          <button
                            onClick={() => handleDeleteBackup(bk.id)}
                            className="p-1.5 text-gray-400 hover:text-red-500 hover:bg-gray-100 dark:hover:bg-gray-800 rounded-lg transition-colors"
                            title="Delete Backup File"
                          >
                            <Trash2 size={14} />
                          </button>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </div>
            )}

            {/* ACTIVITY LOGS TAB */}
            {activeTab === "logs" && stats && (
              <div className="space-y-4">
                <div className="flex justify-between items-center">
                  <h3 className="text-sm font-bold text-gray-900 dark:text-white uppercase tracking-wider">
                    Recent Security Logs
                  </h3>
                  <button
                    onClick={fetchStats}
                    className="p-1.5 text-gray-400 hover:text-gray-600 dark:hover:text-gray-200"
                    title="Refresh Logs"
                  >
                    <RefreshCw size={15} />
                  </button>
                </div>

                <div className="max-h-[450px] overflow-y-auto border border-gray-100 dark:border-gray-850 rounded-2xl bg-gray-50/50 dark:bg-gray-900/10 font-mono text-[11px] p-4 space-y-2.5">
                  {stats.activityLogs.map((log) => (
                    <div
                      key={log.id}
                      className="border-b border-gray-100/50 dark:border-gray-800/40 pb-2 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-1 leading-relaxed text-gray-700 dark:text-gray-400"
                    >
                      <div>
                        <span className="text-gray-400 mr-2">
                          [{new Date(log.timestamp).toLocaleTimeString()}]
                        </span>
                        <span className="font-bold text-gray-500 uppercase mr-2 shrink-0 inline-block">
                          {log.action}
                        </span>
                        <span>{log.details}</span>
                      </div>
                      <span className="text-[10px] text-gray-400 sm:text-right shrink-0">
                        by {log.username}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );

  // Helper inside users resetting state
  function setEditPasswordString(val: string) {
    setResetPasswordVal(val);
  }
}
