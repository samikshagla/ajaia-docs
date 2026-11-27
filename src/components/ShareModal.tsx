import { useEffect, useState } from 'react';
import { Users, X, AlertCircle, UserPlus } from 'lucide-react';
import type { DocumentShareItem, ShareRole, User } from '../types';

interface ShareModalProps {
  open: boolean;
  documentTitle: string;
  ownerId: string;
  allUsers: User[];
  shares: DocumentShareItem[];
  onClose: () => void;
  onShare: (targetUserId: string, role: ShareRole) => Promise<void>;
  onRevoke: (targetUserId: string) => Promise<void>;
}

export function ShareModal({
  open,
  documentTitle,
  ownerId,
  allUsers,
  shares,
  onClose,
  onShare,
  onRevoke,
}: ShareModalProps) {
  const candidateUsers = allUsers.filter((user) => user.id !== ownerId);
  const [selectedUserId, setSelectedUserId] = useState<string>('');
  const [selectedRole, setSelectedRole] = useState<ShareRole>('viewer');
  const [busy, setBusy] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setErrorMessage(null);
    const unsharedUser = candidateUsers.find(
      (candidate) => !shares.some((share) => share.userId === candidate.id),
    );
    setSelectedUserId(unsharedUser?.id ?? candidateUsers[0]?.id ?? '');
    setSelectedRole('viewer');
  }, [open, ownerId]);

  if (!open) {
    return null;
  }

  async function handleShareSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedUserId) return;

    setBusy(true);
    setErrorMessage(null);
    try {
      await onShare(selectedUserId, selectedRole);
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Failed to share document.');
    } finally {
      setBusy(false);
    }
  }

  async function handleRoleChange(userId: string, nextRole: ShareRole) {
    setBusy(true);
    setErrorMessage(null);
    try {
      await onShare(userId, nextRole);
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Failed to update role.');
    } finally {
      setBusy(false);
    }
  }

  async function handleRevokeClick(userId: string) {
    setBusy(true);
    setErrorMessage(null);
    try {
      await onRevoke(userId);
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Failed to revoke access.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="share-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 backdrop-blur-[1px] p-4"
    >
      <div className="w-full max-w-lg rounded-xl bg-white border border-slate-200 shadow-xl overflow-hidden">
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-100">
          <div className="min-w-0 flex items-center gap-2">
            <Users className="h-4 w-4 text-indigo-600 shrink-0" />
            <h3 id="share-modal-title" className="text-base font-semibold text-slate-900 truncate">
              Share &ldquo;{documentTitle}&rdquo;
            </h3>
          </div>
          <button
            type="button"
            disabled={busy}
            onClick={onClose}
            aria-label="Close modal"
            className="text-slate-400 hover:text-slate-600 cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="p-5 space-y-5">
          <form onSubmit={handleShareSubmit} className="space-y-2">
            <label className="block text-xs font-medium text-slate-700">
              Add or update collaborator
            </label>
            <div className="flex flex-wrap sm:flex-nowrap items-center gap-2">
              <select
                aria-label="Select user to share with"
                value={selectedUserId}
                disabled={busy || candidateUsers.length === 0}
                onChange={(e) => setSelectedUserId(e.target.value)}
                className="flex-1 min-w-[160px] rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500/30 focus:border-indigo-500"
              >
                {candidateUsers.map((user) => (
                  <option key={user.id} value={user.id}>
                    {user.name} ({user.email})
                  </option>
                ))}
              </select>

              <select
                aria-label="Select role"
                value={selectedRole}
                disabled={busy}
                onChange={(e) => setSelectedRole(e.target.value as ShareRole)}
                className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500/30 focus:border-indigo-500"
              >
                <option value="viewer">Viewer</option>
                <option value="editor">Editor</option>
              </select>

              <button
                type="submit"
                disabled={busy || !selectedUserId}
                className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3.5 py-2 text-sm font-medium text-white hover:bg-indigo-700 disabled:opacity-50 cursor-pointer"
              >
                <UserPlus className="h-4 w-4" />
                <span>Share</span>
              </button>
            </div>
          </form>

          {errorMessage && (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2.5 text-xs text-rose-700"
            >
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
              <span>{errorMessage}</span>
            </div>
          )}

          <div>
            <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-500 mb-2">
              Current Collaborators
            </h4>
            {shares.length === 0 ? (
              <p className="rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-3 text-xs text-slate-500">
                Not shared with anyone yet. Only you can view and edit this document.
              </p>
            ) : (
              <ul className="divide-y divide-slate-100 rounded-lg border border-slate-200">
                {shares.map((share) => (
                  <li
                    key={share.userId}
                    className="flex items-center justify-between gap-3 px-3.5 py-2.5"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span
                        className="h-3 w-3 rounded-full shrink-0"
                        style={{ backgroundColor: share.avatarColor }}
                      />
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-slate-900 truncate">
                          {share.name}
                        </p>
                        <p className="text-xs text-slate-500 truncate">{share.email}</p>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <select
                        aria-label={`Role for ${share.name}`}
                        value={share.role}
                        disabled={busy}
                        onChange={(e) =>
                          handleRoleChange(share.userId, e.target.value as ShareRole)
                        }
                        className="rounded-md border border-slate-200 bg-white px-2 py-1 text-xs font-medium text-slate-700 focus:outline-none focus:ring-2 focus:ring-indigo-500/30"
                      >
                        <option value="viewer">Viewer</option>
                        <option value="editor">Editor</option>
                      </select>

                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => handleRevokeClick(share.userId)}
                        className="rounded-md border border-rose-200 bg-rose-50 px-2.5 py-1 text-xs font-medium text-rose-700 hover:bg-rose-100 disabled:opacity-50 cursor-pointer"
                      >
                        Revoke
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>

        <div className="px-5 py-3.5 bg-slate-50 border-t border-slate-100 flex justify-end">
          <button
            type="button"
            disabled={busy}
            onClick={onClose}
            className="rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
}
