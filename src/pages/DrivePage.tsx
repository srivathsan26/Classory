import React, { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  CheckCircle2,
  Download,
  Edit3,
  FileText,
  Folder,
  FolderPlus,
  HardDrive,
  Sparkles,
  Trash2,
  Upload,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { classifyDriveFileForAi } from '../shared/workspaceRoles';
import type { DriveFileItem, DriveFolder, DriveScope } from '../shared/types';

interface DriveResponse {
  folders: DriveFolder[];
  files: DriveFileItem[];
  storageBackend: string;
}

export const DrivePage: React.FC = () => {
  const { user, apiFetch } = useAuth();
  const [folders, setFolders] = useState<DriveFolder[]>([]);
  const [files, setFiles] = useState<DriveFileItem[]>([]);
  const [storageBackend, setStorageBackend] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [statusMsg, setStatusMsg] = useState('');

  const [scope, setScope] = useState<DriveScope>(user?.role === 'student' ? 'personal' : 'school');
  const [activeFolderId, setActiveFolderId] = useState<string>('all');

  // New folder state
  const [newFolderName, setNewFolderName] = useState('');

  // Upload state (real file picker OR quick note)
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [noteTitle, setNoteTitle] = useState('');
  const [noteBody, setNoteBody] = useState('');
  const [shareClass, setShareClass] = useState('');
  const [uploading, setUploading] = useState(false);

  // Rename / move / share modal-free inline editing
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editName, setEditName] = useState('');
  const [editFolder, setEditFolder] = useState<string>('');
  const [editShareClass, setEditShareClass] = useState('');

  const canModifySchool = user?.role !== 'student';

  const loadDrive = async () => {
    setLoading(true);
    setError('');
    try {
      const res = await apiFetch<DriveResponse>('/api/drive');
      setFolders(res.folders ?? []);
      setFiles(res.files ?? []);
      setStorageBackend(res.storageBackend ?? '');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load Drive.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadDrive();
  }, []);

  const scopedFolders = useMemo(() => folders.filter((f) => f.scope === scope), [folders, scope]);
  const scopedFiles = useMemo(() => {
    return files.filter(
      (f) => f.scope === scope && (activeFolderId === 'all' || f.folderId === activeFolderId)
    );
  }, [files, scope, activeFolderId]);

  const handleCreateFolder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newFolderName.trim()) return;
    setError('');
    setStatusMsg('');
    try {
      const res = await apiFetch<DriveResponse>('/api/drive/folders', {
        method: 'POST',
        body: JSON.stringify({ name: newFolderName.trim(), scope }),
      });
      setFolders(res.folders);
      setFiles(res.files);
      setNewFolderName('');
      setStatusMsg(`Folder "${newFolderName.trim()}" created.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not create folder.');
    }
  };

  const handleUpload = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setStatusMsg('');

    if (!selectedFile && (!noteTitle.trim() || !noteBody.trim())) {
      setError('Choose a file (PDF/image/DOC/TXT up to 5 MB) or enter a study note title & text.');
      return;
    }

    setUploading(true);
    try {
      let payload: Record<string, unknown> = {
        scope,
        folderId: activeFolderId !== 'all' ? activeFolderId : null,
        sharedToClass: shareClass.trim(),
      };

      if (selectedFile) {
        const b64 = await new Promise<string>((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () => resolve(String(reader.result || ''));
          reader.onerror = () => reject(new Error('Failed to read selected file.'));
          reader.readAsDataURL(selectedFile);
        });
        payload = {
          ...payload,
          fileName: selectedFile.name,
          mimeType: selectedFile.type || 'application/octet-stream',
          contentBase64: b64,
        };
      } else {
        const cleanFileName = noteTitle.trim().endsWith('.txt') ? noteTitle.trim() : `${noteTitle.trim()}.txt`;
        payload = {
          ...payload,
          fileName: cleanFileName,
          mimeType: 'text/plain',
          textContent: noteBody.trim(),
        };
      }

      const res = await apiFetch<DriveResponse>('/api/drive/upload', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      setFolders(res.folders);
      setFiles(res.files);
      setSelectedFile(null);
      setNoteTitle('');
      setNoteBody('');
      setShareClass('');
      setStatusMsg('File saved to per-tenant storage with signed download URL.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Upload failed.');
    } finally {
      setUploading(false);
    }
  };

  const startEdit = (file: DriveFileItem) => {
    setEditingId(file.id);
    setEditName(file.fileName);
    setEditFolder(file.folderId || '');
    setEditShareClass(file.sharedToClass || '');
  };

  const saveEdit = async (fileId: string) => {
    setError('');
    try {
      const res = await apiFetch<DriveResponse>(`/api/drive/files/${fileId}`, {
        method: 'PATCH',
        body: JSON.stringify({
          fileName: editName.trim(),
          folderId: editFolder || null,
          sharedToClass: editShareClass.trim(),
        }),
      });
      setFolders(res.folders);
      setFiles(res.files);
      setEditingId(null);
      setStatusMsg('File updated.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Update failed.');
    }
  };

  const handleDelete = async (file: DriveFileItem) => {
    setError('');
    try {
      const res = await apiFetch<DriveResponse>(`/api/drive/files/${file.id}`, { method: 'DELETE' });
      setFolders(res.folders);
      setFiles(res.files);
      setStatusMsg(`Removed "${file.fileName}".`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Delete failed.');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="eyebrow text-[var(--teal-ink)]">School Storage · Signed URLs</p>
          <h1 className="mt-1 text-2xl font-bold sm:text-3xl">Classory Drive</h1>
          <p className="mt-1 text-sm text-[var(--grey-text)]">
            Shared campus repository plus personal workspace. Enforces per-tenant paths, 5 MB file limit, and safe MIME filtering.
          </p>
        </div>
        <span className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--surface-card)] border border-[var(--grey-border)] px-3.5 py-2 text-xs font-semibold text-[var(--grey-text)]">
          <HardDrive className="h-3.5 w-3.5 text-[var(--teal-ink)]" />
          <span>{storageBackend || 'Per-tenant store'}</span>
        </span>
      </div>

      {error && (
        <div role="alert" className="rounded-2xl bg-[var(--red-50)] p-4 text-sm text-[var(--red)]">
          {error}
        </div>
      )}
      {statusMsg && (
        <div role="status" className="rounded-2xl bg-[var(--teal-surface)] p-4 text-sm font-semibold text-[var(--teal-ink)] flex items-center gap-2">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{statusMsg}</span>
        </div>
      )}

      {/* Storage Quota Meter */}
      {(() => {
        const quotaBytes = 100 * 1024 * 1024;
        const schoolBytes = files
          .filter((f) => f.scope === 'school')
          .reduce((acc, f) => acc + (f.sizeBytes || 0), 0);
        const personalBytes = files
          .filter((f) => f.scope === 'personal')
          .reduce((acc, f) => acc + (f.sizeBytes || 0), 0);
        const totalUsedBytes = schoolBytes + personalBytes;
        const usedPercent = Math.min(100, Math.round((totalUsedBytes / quotaBytes) * 100));
        const formatMb = (bytes: number) => `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
        return (
          <div className="classory-card p-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-3 text-xs">
              <div className="font-bold text-sm text-[var(--ink)]">Storage Quota Meter</div>
              <div className="font-mono-tabular font-semibold text-[var(--teal-ink)]">
                {formatMb(totalUsedBytes)} / 100.00 MB ({usedPercent}%)
              </div>
            </div>
            <div className="h-2.5 w-full rounded-full bg-[var(--grey-50)] overflow-hidden">
              <div
                className="h-2.5 rounded-full bg-[var(--teal-500)] transition-all"
                style={{ width: `${Math.max(usedPercent, totalUsedBytes > 0 ? 2 : 0)}%` }}
              />
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[var(--grey-text)]">
              <span>School Shared: {formatMb(schoolBytes)}</span>
              <span>Personal Space: {formatMb(personalBytes)}</span>
            </div>
          </div>
        );
      })()}

      {/* Scope Tabs */}
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => {
            setScope('school');
            setActiveFolderId('all');
          }}
          className={`min-h-[44px] rounded-xl px-5 py-2 text-xs font-bold cursor-pointer ${
            scope === 'school'
              ? 'bg-[var(--teal-900)] text-white'
              : 'bg-[var(--surface-card)] border border-[var(--grey-border)] text-[var(--grey-text)]'
          }`}
        >
          School shared storage
        </button>
        <button
          type="button"
          onClick={() => {
            setScope('personal');
            setActiveFolderId('all');
          }}
          className={`min-h-[44px] rounded-xl px-5 py-2 text-xs font-bold cursor-pointer ${
            scope === 'personal'
              ? 'bg-[var(--teal-900)] text-white'
              : 'bg-[var(--surface-card)] border border-[var(--grey-border)] text-[var(--grey-text)]'
          }`}
        >
          My personal space
        </button>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Left Sidebar: Folders & Upload */}
        <div className="lg:col-span-4 space-y-5">
          <div className="classory-card p-5 space-y-3">
            <h2 className="text-sm font-bold flex items-center gap-2">
              <Folder className="h-4 w-4 text-[var(--teal-ink)]" />
              <span>Folders</span>
            </h2>

            <div className="space-y-1">
              <button
                type="button"
                onClick={() => setActiveFolderId('all')}
                className={`w-full text-left rounded-xl px-3 py-2 text-xs font-semibold cursor-pointer ${
                  activeFolderId === 'all' ? 'bg-[var(--teal-surface)] text-[var(--teal-ink)]' : 'text-[var(--grey-text)] hover:bg-[var(--grey-50)]'
                }`}
              >
                All files ({files.filter((f) => f.scope === scope).length})
              </button>
              {scopedFolders.map((fld) => (
                <button
                  key={fld.id}
                  type="button"
                  onClick={() => setActiveFolderId(fld.id)}
                  className={`w-full text-left rounded-xl px-3 py-2 text-xs font-semibold cursor-pointer ${
                    activeFolderId === fld.id
                      ? 'bg-[var(--teal-surface)] text-[var(--teal-ink)]'
                      : 'text-[var(--grey-text)] hover:bg-[var(--grey-50)]'
                  }`}
                >
                  {fld.name} ({files.filter((f) => f.scope === scope && f.folderId === fld.id).length})
                </button>
              ))}
            </div>

            {(scope === 'personal' || canModifySchool) && (
              <form onSubmit={handleCreateFolder} className="pt-2 flex gap-2">
                <input
                  type="text"
                  value={newFolderName}
                  onChange={(e) => setNewFolderName(e.target.value)}
                  placeholder="New folder name…"
                  aria-label="New folder name"
                  className="flex-1 rounded-xl border border-[var(--grey-border)] px-3 py-1.5 text-xs"
                />
                <button
                  type="submit"
                  aria-label="Create folder"
                  className="rounded-xl bg-[var(--ink)] px-3 py-1.5 text-xs font-semibold text-[var(--surface-canvas)] cursor-pointer"
                >
                  <FolderPlus className="h-4 w-4" />
                </button>
              </form>
            )}
          </div>

          {(scope === 'personal' || canModifySchool) && (
            <form onSubmit={handleUpload} className="classory-card p-5 space-y-3">
              <h2 className="text-sm font-bold flex items-center gap-2">
                <Upload className="h-4 w-4 text-[var(--teal-ink)]" />
                <span>Upload to {scope === 'school' ? 'School Drive' : 'Personal Space'}</span>
              </h2>

              <div>
                <label htmlFor="drv-file-input" className="block text-xs font-semibold mb-1">
                  Pick file (PDF, image, TXT, Office · max 5 MB)
                </label>
                <input
                  id="drv-file-input"
                  type="file"
                  onChange={(e) => setSelectedFile(e.target.files?.[0] ?? null)}
                  className="w-full text-xs text-[var(--grey-text)]"
                />
              </div>

              <div className="text-[11px] font-semibold uppercase tracking-wider text-[var(--grey-text)] pt-1">
                Or create quick text handout
              </div>

              <input
                type="text"
                value={noteTitle}
                onChange={(e) => setNoteTitle(e.target.value)}
                placeholder="Handout filename (e.g. Revision_Checklist.txt)"
                className="w-full rounded-xl border border-[var(--grey-border)] px-3 py-2 text-xs"
              />
              <textarea
                rows={3}
                value={noteBody}
                onChange={(e) => setNoteBody(e.target.value)}
                placeholder="Write handout notes…"
                className="w-full rounded-xl border border-[var(--grey-border)] px-3 py-2 text-xs"
              />
              <input
                type="text"
                value={shareClass}
                onChange={(e) => setShareClass(e.target.value)}
                placeholder="Share with class (optional, e.g. Class 11)"
                className="w-full rounded-xl border border-[var(--grey-border)] px-3 py-2 text-xs"
              />

              <button
                type="submit"
                disabled={uploading}
                className="w-full rounded-xl bg-[var(--teal-900)] py-2.5 text-xs font-semibold text-white hover:opacity-95 disabled:opacity-50 cursor-pointer"
              >
                {uploading ? 'Uploading…' : 'Upload & generate signed link'}
              </button>
            </form>
          )}
        </div>

        {/* Right File List */}
        <div className="lg:col-span-8 classory-card p-6 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-bold">
              {scope === 'school' ? 'Shared school files' : 'Your personal files'} ({scopedFiles.length})
            </h2>
          </div>

          {loading ? (
            <div className="text-xs text-[var(--grey-text)]">Loading Drive files…</div>
          ) : scopedFiles.length === 0 ? (
            <div className="rounded-2xl bg-[var(--grey-50)] p-6 text-xs text-[var(--grey-text)]">
              No files inside this folder yet.
            </div>
          ) : (
            <div className="space-y-3">
              {scopedFiles.map((file) => {
                const canEdit = file.scope === 'personal' ? file.ownerUserId === user?.id : canModifySchool;
                const folderObj = folders.find((f) => f.id === file.folderId);
                return (
                  <div key={file.id} className="rounded-2xl border border-[var(--grey-border)] bg-[var(--grey-50)] p-4 space-y-2.5">
                    {editingId === file.id ? (
                      <div className="space-y-2.5">
                        <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                          <input
                            type="text"
                            value={editName}
                            onChange={(e) => setEditName(e.target.value)}
                            aria-label="Rename file"
                            className="rounded-xl border border-[var(--grey-border)] bg-[var(--surface-elevated)] px-3 py-1.5 text-xs font-semibold"
                          />
                          <select
                            value={editFolder}
                            onChange={(e) => setEditFolder(e.target.value)}
                            aria-label="Move folder"
                            className="rounded-xl border border-[var(--grey-border)] bg-[var(--surface-elevated)] px-3 py-1.5 text-xs"
                          >
                            <option value="">Root (No folder)</option>
                            {scopedFolders.map((f) => (
                              <option key={f.id} value={f.id}>
                                {f.name}
                              </option>
                            ))}
                          </select>
                          <input
                            type="text"
                            value={editShareClass}
                            onChange={(e) => setEditShareClass(e.target.value)}
                            placeholder="Share to class…"
                            aria-label="Share to class"
                            className="rounded-xl border border-[var(--grey-border)] bg-[var(--surface-elevated)] px-3 py-1.5 text-xs"
                          />
                        </div>
                        <div className="flex gap-2">
                          <button
                            type="button"
                            onClick={() => saveEdit(file.id)}
                            className="rounded-xl bg-[var(--teal-900)] px-3.5 py-1.5 text-xs font-semibold text-white cursor-pointer"
                          >
                            Save changes
                          </button>
                          <button
                            type="button"
                            onClick={() => setEditingId(null)}
                            className="rounded-xl border border-[var(--grey-border)] bg-[var(--surface-elevated)] px-3.5 py-1.5 text-xs font-semibold text-[var(--grey-text)] cursor-pointer"
                          >
                            Cancel
                          </button>
                        </div>
                      </div>
                    ) : (
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <div className="flex items-start gap-3 min-w-0">
                          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[var(--surface-card)] border border-[var(--grey-border)] text-[var(--teal-ink)]">
                            <FileText className="h-4 w-4" />
                          </div>
                          <div className="min-w-0">
                            <div className="text-sm font-bold text-[var(--ink)] truncate">{file.fileName}</div>
                            <div className="text-xs text-[var(--grey-text)]">
                              {(file.sizeBytes / 1024).toFixed(1)} KB · {file.ownerName}
                              {folderObj ? ` · ${folderObj.name}` : ''}
                              {file.sharedToClass ? ` · Shared to ${file.sharedToClass}` : ''}
                            </div>
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-2">
                          {classifyDriveFileForAi(file.mimeType, file.fileName) !== 'unsupported' && (
                            <Link
                              to={`/app/monk-ai?driveFileId=${encodeURIComponent(file.id)}`}
                              className="inline-flex items-center gap-1 rounded-xl bg-[var(--teal-surface)] border border-[var(--teal-500)]/30 px-3 py-1.5 text-xs font-semibold text-[var(--teal-ink)] hover:opacity-90 whitespace-nowrap"
                            >
                              <Sparkles className="h-3.5 w-3.5" />
                              Use in Monk AI
                            </Link>
                          )}
                          <a
                            href={file.signedUrl}
                            download={file.fileName}
                            className="inline-flex items-center gap-1 rounded-xl border border-[var(--grey-border)] bg-[var(--surface-card)] px-3 py-1.5 text-xs font-semibold text-[var(--teal-ink)] hover:bg-[var(--teal-surface)]"
                          >
                            <Download className="h-3.5 w-3.5" />
                            Signed download
                          </a>
                          {canEdit && (
                            <>
                              <button
                                type="button"
                                onClick={() => startEdit(file)}
                                aria-label={`Edit ${file.fileName}`}
                                className="inline-flex items-center gap-1 rounded-xl border border-[var(--grey-border)] bg-[var(--surface-card)] px-2.5 py-1.5 text-xs font-semibold text-[var(--ink)] cursor-pointer"
                              >
                                <Edit3 className="h-3.5 w-3.5" />
                                <span>Rename / Share</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDelete(file)}
                                aria-label={`Delete ${file.fileName}`}
                                className="rounded-xl border border-[var(--grey-border)] bg-[var(--surface-card)] p-1.5 text-[var(--grey-text)] hover:text-[var(--red)] cursor-pointer"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </>
                          )}
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
