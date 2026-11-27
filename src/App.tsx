import { useCallback, useEffect, useRef, useState } from 'react';
import { FileText, FilePlus2, Upload } from 'lucide-react';
import {
  ApiClientError,
  createDocument,
  deleteDocument,
  fetchDocument,
  fetchDocuments,
  fetchUsers,
  importDocument,
  revokeShare,
  updateDocument,
  upsertShare,
} from './api/client';
import { DeleteConfirmModal } from './components/DeleteConfirmModal';
import { DocumentEditor } from './components/DocumentEditor';
import { Header } from './components/Header';
import { ImportModal } from './components/ImportModal';
import { ShareModal } from './components/ShareModal';
import { Sidebar } from './components/Sidebar';
import { ToastContainer } from './components/Toast';
import type {
  DocumentListItem,
  DocumentRecord,
  DocumentRole,
  DocumentShareItem,
  ShareRole,
  ToastMessage,
  User,
} from './types';

export function App() {
  const [users, setUsers] = useState<User[]>([]);
  const [currentUser, setCurrentUser] = useState<User | null>(null);
  const [ownedDocs, setOwnedDocs] = useState<DocumentListItem[]>([]);
  const [sharedDocs, setSharedDocs] = useState<DocumentListItem[]>([]);
  const [loadingDocs, setLoadingDocs] = useState(true);
  const [creatingDoc, setCreatingDoc] = useState(false);

  const [activeDoc, setActiveDoc] = useState<DocumentRecord | null>(null);
  const [activeRole, setActiveRole] = useState<DocumentRole | null>(null);
  const [activeShares, setActiveShares] = useState<DocumentShareItem[]>([]);

  const [importOpen, setImportOpen] = useState(false);
  const [shareOpen, setShareOpen] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<DocumentListItem | null>(null);
  const [deleting, setDeleting] = useState(false);

  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  const currentUserRef = useRef<User | null>(null);
  currentUserRef.current = currentUser;

  const pushToast = useCallback((type: ToastMessage['type'], message: string) => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    setToasts((prev) => [...prev, { id, type, message }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((item) => item.id !== id));
    }, 4000);
  }, []);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((item) => item.id !== id));
  }, []);

  const loadDocumentList = useCallback(
    async (userId: string, preferredDocId?: string | null) => {
      setLoadingDocs(true);
      try {
        const list = await fetchDocuments(userId);
        if (currentUserRef.current?.id !== userId) return;

        setOwnedDocs(list.owned);
        setSharedDocs(list.shared);

        const targetDocId =
          preferredDocId ?? list.owned[0]?.id ?? list.shared[0]?.id ?? null;

        if (!targetDocId) {
          setActiveDoc(null);
          setActiveRole(null);
          setActiveShares([]);
          return;
        }

        const hasAccess =
          list.owned.some((d) => d.id === targetDocId) ||
          list.shared.some((d) => d.id === targetDocId);

        if (!hasAccess) {
          setActiveDoc(null);
          setActiveRole(null);
          setActiveShares([]);
          return;
        }

        try {
          const detail = await fetchDocument(userId, targetDocId);
          if (currentUserRef.current?.id !== userId) return;
          setActiveDoc(detail.document);
          setActiveRole(detail.role);
          setActiveShares(detail.shares ?? []);
        } catch (err) {
          if (err instanceof ApiClientError && (err.status === 403 || err.status === 404)) {
            setActiveDoc(null);
            setActiveRole(null);
            setActiveShares([]);
            return;
          }
          throw err;
        }
      } catch (err) {
        pushToast('error', err instanceof Error ? err.message : 'Failed to load documents.');
      } finally {
        if (currentUserRef.current?.id === userId) {
          setLoadingDocs(false);
        }
      }
    },
    [pushToast],
  );

  // Bootstrap users on mount
  useEffect(() => {
    let cancelled = false;
    async function bootstrap() {
      try {
        const fetchedUsers = await fetchUsers();
        if (cancelled) return;
        setUsers(fetchedUsers);
        const defaultUser =
          fetchedUsers.find((u) => u.id === 'user-samiksha') ?? fetchedUsers[0] ?? null;
        if (defaultUser) {
          currentUserRef.current = defaultUser;
          setCurrentUser(defaultUser);
          await loadDocumentList(defaultUser.id);
        } else {
          setLoadingDocs(false);
        }
      } catch (err) {
        if (!cancelled) {
          setLoadingDocs(false);
          pushToast('error', err instanceof Error ? err.message : 'Failed to load demo accounts.');
        }
      }
    }
    void bootstrap();
    return () => {
      cancelled = true;
    };
  }, [loadDocumentList, pushToast]);

  async function handleSwitchUser(user: User) {
    if (currentUser?.id === user.id) return;
    setShareOpen(false);
    setDeleteTarget(null);
    currentUserRef.current = user;
    setCurrentUser(user);
    await loadDocumentList(user.id, activeDoc?.id ?? null);
  }

  async function handleSelectDocument(docId: string) {
    if (!currentUser) return;
    try {
      const detail = await fetchDocument(currentUser.id, docId);
      if (currentUserRef.current?.id !== currentUser.id) return;
      setActiveDoc(detail.document);
      setActiveRole(detail.role);
      setActiveShares(detail.shares ?? []);
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'Unable to open document.');
    }
  }

  async function handleCreateDocument() {
    if (!currentUser) return;
    setCreatingDoc(true);
    try {
      const created = await createDocument(currentUser.id, {
        title: 'Untitled Document',
        contentHtml: '<p></p>',
      });
      setActiveDoc(created.document);
      setActiveRole(created.role);
      setActiveShares([]);
      setOwnedDocs((prev) => [{ ...created.document, role: 'owner' }, ...prev]);
      pushToast('success', 'Created new document.');
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'Failed to create document.');
    } finally {
      setCreatingDoc(false);
    }
  }

  const handleSaveDocument = useCallback(
    async (documentId: string, payload: { title: string; contentHtml: string }) => {
      const user = currentUserRef.current;
      if (!user) return;
      const updated = await updateDocument(user.id, documentId, payload);

      setOwnedDocs((prev) =>
        prev.map((doc) =>
          doc.id === documentId ? { ...doc, ...updated.document, role: 'owner' } : doc,
        ),
      );
      setSharedDocs((prev) =>
        prev.map((doc) =>
          doc.id === documentId ? { ...doc, ...updated.document } : doc,
        ),
      );
      setActiveDoc((prev) => (prev && prev.id === documentId ? updated.document : prev));
    },
    [],
  );

  async function handleConfirmDelete() {
    if (!currentUser || !deleteTarget) return;
    setDeleting(true);
    try {
      await deleteDocument(currentUser.id, deleteTarget.id);
      const remainingOwned = ownedDocs.filter((d) => d.id !== deleteTarget.id);
      setOwnedDocs(remainingOwned);

      if (activeDoc?.id === deleteTarget.id) {
        const nextDocId = remainingOwned[0]?.id ?? sharedDocs[0]?.id ?? null;
        if (nextDocId) {
          await handleSelectDocument(nextDocId);
        } else {
          setActiveDoc(null);
          setActiveRole(null);
          setActiveShares([]);
        }
      }

      pushToast('success', `Deleted "${deleteTarget.title}".`);
      setDeleteTarget(null);
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'Failed to delete document.');
    } finally {
      setDeleting(false);
    }
  }

  async function handleImportFile(file: File, title?: string) {
    if (!currentUser) return;
    const imported = await importDocument(currentUser.id, file, title);
    setOwnedDocs((prev) => [{ ...imported.document, role: 'owner' }, ...prev]);
    setActiveDoc(imported.document);
    setActiveRole(imported.role);
    setActiveShares([]);
    pushToast('success', `Imported "${imported.document.title}".`);
  }

  async function handleUpsertShare(targetUserId: string, role: ShareRole) {
    if (!currentUser || !activeDoc) return;
    const updatedShares = await upsertShare(currentUser.id, activeDoc.id, targetUserId, role);
    setActiveShares(updatedShares);
    const targetUser = users.find((u) => u.id === targetUserId);
    pushToast(
      'success',
      `Updated access for ${targetUser?.name ?? 'collaborator'} (${role}).`,
    );
  }

  async function handleRevokeShare(targetUserId: string) {
    if (!currentUser || !activeDoc) return;
    const updatedShares = await revokeShare(currentUser.id, activeDoc.id, targetUserId);
    setActiveShares(updatedShares);
    const targetUser = users.find((u) => u.id === targetUserId);
    pushToast('success', `Revoked access for ${targetUser?.name ?? 'collaborator'}.`);
  }

  return (
    <div className="h-screen flex flex-col bg-slate-50 text-slate-900 overflow-hidden">
      <Header
        users={users}
        currentUser={currentUser}
        onSwitchUser={(user) => void handleSwitchUser(user)}
        switching={loadingDocs && users.length === 0}
      />

      <div className="flex-1 flex min-h-0">
        <Sidebar
          owned={ownedDocs}
          shared={sharedDocs}
          activeDocumentId={activeDoc?.id ?? null}
          loading={loadingDocs}
          creating={creatingDoc}
          onSelectDocument={(id) => void handleSelectDocument(id)}
          onCreateDocument={() => void handleCreateDocument()}
          onOpenImport={() => setImportOpen(true)}
          onRequestDelete={(doc) => setDeleteTarget(doc)}
        />

        <main className="flex-1 flex flex-col min-w-0 min-h-0">
          {activeDoc && activeRole ? (
            <DocumentEditor
              document={activeDoc}
              role={activeRole}
              shares={activeShares}
              onSave={handleSaveDocument}
              onOpenShare={() => setShareOpen(true)}
            />
          ) : (
            <div className="flex-1 flex items-center justify-center p-8 bg-slate-50">
              <div className="max-w-md w-full rounded-2xl bg-white border border-slate-200 p-8 text-center shadow-xs">
                <div className="mx-auto h-12 w-12 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center mb-4">
                  <FileText className="h-6 w-6" />
                </div>
                <h2 className="text-lg font-semibold text-slate-900">
                  No document selected
                </h2>
                <p className="mt-1.5 text-sm text-slate-500">
                  Select a document from the sidebar, create a blank document, or import an existing
                  .txt, .md, or .docx file.
                </p>
                <div className="mt-6 flex items-center justify-center gap-2.5">
                  <button
                    type="button"
                    disabled={creatingDoc || !currentUser}
                    onClick={() => void handleCreateDocument()}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700 disabled:opacity-50 cursor-pointer"
                  >
                    <FilePlus2 className="h-4 w-4" />
                    <span>New Document</span>
                  </button>
                  <button
                    type="button"
                    disabled={!currentUser}
                    onClick={() => setImportOpen(true)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
                  >
                    <Upload className="h-4 w-4" />
                    <span>Import File</span>
                  </button>
                </div>
              </div>
            </div>
          )}
        </main>
      </div>

      <ImportModal
        open={importOpen}
        onClose={() => setImportOpen(false)}
        onImport={handleImportFile}
      />

      {activeDoc && activeRole === 'owner' && (
        <ShareModal
          open={shareOpen}
          documentTitle={activeDoc.title}
          ownerId={activeDoc.ownerId}
          allUsers={users}
          shares={activeShares}
          onClose={() => setShareOpen(false)}
          onShare={handleUpsertShare}
          onRevoke={handleRevokeShare}
        />
      )}

      <DeleteConfirmModal
        document={deleteTarget}
        deleting={deleting}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={() => void handleConfirmDelete()}
      />

      <ToastContainer toasts={toasts} onDismiss={dismissToast} />
    </div>
  );
}

export default App;
