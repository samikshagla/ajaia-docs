import { FilePlus2, Trash2, Upload, FileText } from 'lucide-react';
import type { DocumentListItem, DocumentRole, SourceType } from '../types';

interface SidebarProps {
  owned: DocumentListItem[];
  shared: DocumentListItem[];
  activeDocumentId: string | null;
  loading: boolean;
  creating: boolean;
  onSelectDocument: (docId: string) => void;
  onCreateDocument: () => void;
  onOpenImport: () => void;
  onRequestDelete: (doc: DocumentListItem) => void;
}

const ROLE_BADGE_STYLES: Record<DocumentRole, { label: string; className: string }> = {
  owner: {
    label: 'Owner',
    className: 'bg-indigo-50 text-indigo-700 border-indigo-200',
  },
  editor: {
    label: 'Editor',
    className: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  },
  viewer: {
    label: 'Viewer',
    className: 'bg-amber-50 text-amber-700 border-amber-200',
  },
};

function SourceBadge({ sourceType }: { sourceType: SourceType }) {
  if (sourceType === 'created') {
    return null;
  }
  return (
    <span className="inline-flex items-center rounded px-1.5 py-0.5 text-[10px] font-medium uppercase tracking-wide bg-slate-100 text-slate-600 border border-slate-200">
      {sourceType}
    </span>
  );
}

function DocumentRowItem({
  doc,
  isActive,
  showOwner,
  onSelect,
  onRequestDelete,
}: {
  doc: DocumentListItem;
  isActive: boolean;
  showOwner: boolean;
  onSelect: () => void;
  onRequestDelete?: () => void;
}) {
  const roleBadge = ROLE_BADGE_STYLES[doc.role];

  return (
    <div
      className={`group relative flex items-start gap-2 rounded-lg border px-3 py-2.5 transition-all ${
        isActive
          ? 'bg-indigo-50/70 border-indigo-200 shadow-2xs'
          : 'bg-white border-transparent hover:border-slate-200 hover:bg-slate-50/80'
      }`}
    >
      <button
        type="button"
        onClick={onSelect}
        className="flex-1 min-w-0 text-left cursor-pointer"
      >
        <div className="flex items-center gap-1.5">
          <FileText
            className={`h-3.5 w-3.5 shrink-0 ${
              isActive ? 'text-indigo-600' : 'text-slate-400'
            }`}
          />
          <span
            className={`truncate text-sm font-medium ${
              isActive ? 'text-indigo-950' : 'text-slate-800'
            }`}
          >
            {doc.title}
          </span>
        </div>

        <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
          <span
            className={`inline-flex items-center rounded px-1.5 py-0.5 text-[10px] font-semibold border ${roleBadge.className}`}
          >
            {roleBadge.label}
          </span>
          <SourceBadge sourceType={doc.sourceType} />
          {showOwner && (
            <span className="text-[11px] text-slate-500 truncate">
              by {doc.ownerName}
            </span>
          )}
        </div>
      </button>

      {onRequestDelete && doc.role === 'owner' && (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onRequestDelete();
          }}
          title="Delete document"
          aria-label={`Delete ${doc.title}`}
          className="opacity-0 group-hover:opacity-100 focus:opacity-100 p-1 rounded text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition-all cursor-pointer"
        >
          <Trash2 className="h-3.5 w-3.5" />
        </button>
      )}
    </div>
  );
}

export function Sidebar({
  owned,
  shared,
  activeDocumentId,
  loading,
  creating,
  onSelectDocument,
  onCreateDocument,
  onOpenImport,
  onRequestDelete,
}: SidebarProps) {
  return (
    <aside className="w-72 shrink-0 bg-white border-r border-slate-200 flex flex-col min-h-0">
      <div className="p-3.5 border-b border-slate-200 flex flex-col gap-2">
        <button
          type="button"
          disabled={creating}
          onClick={onCreateDocument}
          className="w-full inline-flex items-center justify-center gap-2 rounded-lg bg-indigo-600 px-3 py-2 text-sm font-medium text-white shadow-xs hover:bg-indigo-700 disabled:opacity-60 transition-colors cursor-pointer"
        >
          <FilePlus2 className="h-4 w-4" />
          <span>{creating ? 'Creating...' : '+ New Document'}</span>
        </button>

        <button
          type="button"
          onClick={onOpenImport}
          className="w-full inline-flex items-center justify-center gap-2 rounded-lg bg-white border border-slate-200 px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 hover:border-slate-300 transition-colors cursor-pointer"
        >
          <Upload className="h-4 w-4 text-slate-500" />
          <span>Import File</span>
        </button>
      </div>

      <div className="flex-1 overflow-y-auto p-3 space-y-5">
        {loading ? (
          <div className="space-y-2 px-1">
            <div className="h-12 rounded-lg bg-slate-100 animate-pulse" />
            <div className="h-12 rounded-lg bg-slate-100 animate-pulse" />
          </div>
        ) : (
          <>
            <section>
              <div className="px-1.5 mb-1.5 flex items-center justify-between">
                <h2 className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                  My Documents
                </h2>
                <span className="text-[11px] text-slate-400">{owned.length}</span>
              </div>
              {owned.length === 0 ? (
                <p className="px-2 py-3 text-xs text-slate-400">
                  No documents yet. Create or import one above.
                </p>
              ) : (
                <div className="space-y-1">
                  {owned.map((doc) => (
                    <DocumentRowItem
                      key={doc.id}
                      doc={doc}
                      isActive={doc.id === activeDocumentId}
                      showOwner={false}
                      onSelect={() => onSelectDocument(doc.id)}
                      onRequestDelete={() => onRequestDelete(doc)}
                    />
                  ))}
                </div>
              )}
            </section>

            <section>
              <div className="px-1.5 mb-1.5 flex items-center justify-between">
                <h2 className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                  Shared with Me
                </h2>
                <span className="text-[11px] text-slate-400">{shared.length}</span>
              </div>
              {shared.length === 0 ? (
                <p className="px-2 py-3 text-xs text-slate-400">
                  No documents have been shared with this account.
                </p>
              ) : (
                <div className="space-y-1">
                  {shared.map((doc) => (
                    <DocumentRowItem
                      key={doc.id}
                      doc={doc}
                      isActive={doc.id === activeDocumentId}
                      showOwner={true}
                      onSelect={() => onSelectDocument(doc.id)}
                    />
                  ))}
                </div>
              )}
            </section>
          </>
        )}
      </div>
    </aside>
  );
}
