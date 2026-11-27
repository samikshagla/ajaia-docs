import { useCallback, useEffect, useRef, useState } from 'react';
import { EditorContent, useEditor } from '@tiptap/react';
import StarterKit from '@tiptap/starter-kit';
import Underline from '@tiptap/extension-underline';
import {
  Bold,
  Italic,
  Underline as UnderlineIcon,
  Heading1,
  Heading2,
  Heading3,
  List,
  ListOrdered,
  Save,
  Share2,
  Lock,
  Check,
  Loader2,
  AlertCircle,
} from 'lucide-react';
import type { DocumentRecord, DocumentRole, DocumentShareItem } from '../types';

export type SaveStatus = 'saved' | 'saving' | 'unsaved' | 'error';

interface DocumentEditorProps {
  document: DocumentRecord;
  role: DocumentRole;
  shares: DocumentShareItem[];
  onSave: (
    documentId: string,
    payload: { title: string; contentHtml: string },
  ) => Promise<void>;
  onOpenShare: () => void;
}

const AUTO_SAVE_DELAY_MS = 1200;

interface ToolbarButtonProps {
  active: boolean;
  disabled?: boolean;
  onClick: () => void;
  label: string;
  children: React.ReactNode;
}

function ToolbarButton({
  active,
  disabled = false,
  onClick,
  label,
  children,
}: ToolbarButtonProps) {
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onClick}
      title={label}
      aria-label={label}
      aria-pressed={active}
      className={`inline-flex items-center justify-center h-8 min-w-8 px-2 rounded-md text-xs font-semibold transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${
        active
          ? 'bg-indigo-100 text-indigo-700 ring-1 ring-indigo-300'
          : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
      }`}
    >
      {children}
    </button>
  );
}

export function DocumentEditor({
  document,
  role,
  shares,
  onSave,
  onOpenShare,
}: DocumentEditorProps) {
  const canEdit = role === 'owner' || role === 'editor';
  const [title, setTitle] = useState(document.title);
  const [saveStatus, setSaveStatus] = useState<SaveStatus>('saved');
  const [, setSelectionTick] = useState(0);

  const docIdRef = useRef(document.id);
  const canEditRef = useRef(canEdit);
  const titleRef = useRef(document.title);
  const contentRef = useRef(document.contentHtml);
  const debounceTimerRef = useRef<number | null>(null);
  const isSyncingRef = useRef(false);
  const dirtyRef = useRef(false);

  canEditRef.current = canEdit;

  const clearDebounce = useCallback(() => {
    if (debounceTimerRef.current !== null) {
      window.clearTimeout(debounceTimerRef.current);
      debounceTimerRef.current = null;
    }
  }, []);

  const performSave = useCallback(async () => {
    clearDebounce();
    if (!canEditRef.current) return;

    const targetDocId = docIdRef.current;
    const trimmedTitle = titleRef.current.trim();
    if (!trimmedTitle) {
      setSaveStatus('error');
      return;
    }

    setSaveStatus('saving');
    try {
      await onSave(targetDocId, {
        title: trimmedTitle,
        contentHtml: contentRef.current,
      });
      if (docIdRef.current === targetDocId) {
        dirtyRef.current = false;
        setSaveStatus('saved');
      }
    } catch {
      if (docIdRef.current === targetDocId) {
        setSaveStatus('error');
      }
    }
  }, [clearDebounce, onSave]);

  const scheduleAutoSave = useCallback(() => {
    clearDebounce();
    if (!canEditRef.current) return;
    dirtyRef.current = true;
    setSaveStatus('unsaved');
    debounceTimerRef.current = window.setTimeout(() => {
      void performSave();
    }, AUTO_SAVE_DELAY_MS);
  }, [clearDebounce, performSave]);

  const editor = useEditor({
    extensions: [
      StarterKit.configure({
        heading: { levels: [1, 2, 3] },
        underline: false,
      }),
      Underline,
    ],
    content: document.contentHtml,
    editable: canEdit,
    onUpdate: ({ editor: instance }) => {
      if (isSyncingRef.current || !canEditRef.current) {
        return;
      }
      contentRef.current = instance.getHTML();
      scheduleAutoSave();
    },
    onTransaction: () => {
      setSelectionTick((tick) => tick + 1);
    },
  });

  // Sync document changes (new document opened or account switched)
  useEffect(() => {
    const docChanged = docIdRef.current !== document.id;
    docIdRef.current = document.id;

    if (docChanged) {
      clearDebounce();
      dirtyRef.current = false;
      setSaveStatus('saved');
    }

    if (docChanged || !dirtyRef.current) {
      isSyncingRef.current = true;
      setTitle(document.title);
      titleRef.current = document.title;
      contentRef.current = document.contentHtml;
      if (editor) {
        editor.commands.setContent(document.contentHtml, { emitUpdate: false });
      }
      isSyncingRef.current = false;
    }
  }, [document.id, document.title, document.contentHtml, editor, clearDebounce]);

  // Keep TipTap editable flag synchronized with role changes
  useEffect(() => {
    if (editor) {
      editor.setEditable(canEdit);
    }
    if (!canEdit) {
      clearDebounce();
    }
  }, [editor, canEdit, clearDebounce]);

  // Cleanup timer on unmount
  useEffect(() => {
    return () => clearDebounce();
  }, [clearDebounce]);

  function handleTitleChange(nextTitle: string) {
    if (!canEdit) return;
    setTitle(nextTitle);
    titleRef.current = nextTitle;
    scheduleAutoSave();
  }

  return (
    <div className="flex-1 flex flex-col min-w-0 min-h-0 bg-slate-50">
      {!canEdit && (
        <div
          role="status"
          className="shrink-0 bg-amber-50 border-b border-amber-200 px-4 sm:px-6 py-2.5 flex items-center gap-2 text-xs sm:text-sm font-medium text-amber-900"
        >
          <Lock className="h-4 w-4 text-amber-600 shrink-0" />
          <span>View-only access — contact the owner for edit permissions.</span>
        </div>
      )}

      {/* Document Header Bar */}
      <div className="shrink-0 bg-white border-b border-slate-200 px-4 sm:px-6 py-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex-1 min-w-[200px] flex items-center gap-3">
          <input
            type="text"
            aria-label="Document title"
            value={title}
            disabled={!canEdit}
            maxLength={200}
            onChange={(e) => handleTitleChange(e.target.value)}
            placeholder="Untitled Document"
            className="w-full max-w-xl rounded-md px-2 py-1 text-lg font-semibold text-slate-900 bg-transparent border border-transparent hover:border-slate-200 focus:border-indigo-400 focus:bg-white focus:outline-none disabled:text-slate-700 disabled:hover:border-transparent disabled:cursor-default"
          />
        </div>

        <div className="flex items-center gap-2.5 shrink-0">
          {canEdit && (
            <>
              <div className="inline-flex items-center gap-1.5 text-xs font-medium px-2 py-1 rounded-md">
                {saveStatus === 'saved' && (
                  <span className="inline-flex items-center gap-1 text-emerald-700">
                    <Check className="h-3.5 w-3.5" />
                    Saved
                  </span>
                )}
                {saveStatus === 'saving' && (
                  <span className="inline-flex items-center gap-1 text-slate-500">
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    Saving...
                  </span>
                )}
                {saveStatus === 'unsaved' && (
                  <span className="text-amber-700">Unsaved changes</span>
                )}
                {saveStatus === 'error' && (
                  <span className="inline-flex items-center gap-1 text-rose-600">
                    <AlertCircle className="h-3.5 w-3.5" />
                    {title.trim() ? 'Save failed' : 'Title required'}
                  </span>
                )}
              </div>

              <button
                type="button"
                disabled={saveStatus === 'saving' || !title.trim()}
                onClick={() => void performSave()}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 hover:border-slate-300 disabled:opacity-50 transition-colors cursor-pointer"
              >
                <Save className="h-3.5 w-3.5" />
                <span>Save</span>
              </button>
            </>
          )}

          {role === 'owner' && (
            <button
              type="button"
              onClick={onOpenShare}
              className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3.5 py-1.5 text-xs font-medium text-white shadow-xs hover:bg-indigo-700 transition-colors cursor-pointer"
            >
              <Share2 className="h-3.5 w-3.5" />
              <span>Share</span>
              {shares.length > 0 && (
                <span className="ml-0.5 rounded-full bg-indigo-500 px-1.5 py-0.2 text-[10px] font-semibold">
                  {shares.length}
                </span>
              )}
            </button>
          )}
        </div>
      </div>

      {/* Formatting Toolbar (hidden for viewers) */}
      {canEdit && editor && (
        <div
          role="toolbar"
          aria-label="Formatting toolbar"
          className="shrink-0 bg-white border-b border-slate-200 px-4 sm:px-6 py-2 flex flex-wrap items-center gap-1"
        >
          <ToolbarButton
            label="Bold"
            active={editor.isActive('bold')}
            onClick={() => editor.chain().focus().toggleBold().run()}
          >
            <Bold className="h-4 w-4" />
          </ToolbarButton>

          <ToolbarButton
            label="Italic"
            active={editor.isActive('italic')}
            onClick={() => editor.chain().focus().toggleItalic().run()}
          >
            <Italic className="h-4 w-4" />
          </ToolbarButton>

          <ToolbarButton
            label="Underline"
            active={editor.isActive('underline')}
            onClick={() => editor.chain().focus().toggleUnderline().run()}
          >
            <UnderlineIcon className="h-4 w-4" />
          </ToolbarButton>

          <div className="h-5 w-px bg-slate-200 mx-1.5" />

          <ToolbarButton
            label="Heading 1"
            active={editor.isActive('heading', { level: 1 })}
            onClick={() => editor.chain().focus().toggleHeading({ level: 1 }).run()}
          >
            <Heading1 className="h-4 w-4" />
          </ToolbarButton>

          <ToolbarButton
            label="Heading 2"
            active={editor.isActive('heading', { level: 2 })}
            onClick={() => editor.chain().focus().toggleHeading({ level: 2 }).run()}
          >
            <Heading2 className="h-4 w-4" />
          </ToolbarButton>

          <ToolbarButton
            label="Heading 3"
            active={editor.isActive('heading', { level: 3 })}
            onClick={() => editor.chain().focus().toggleHeading({ level: 3 }).run()}
          >
            <Heading3 className="h-4 w-4" />
          </ToolbarButton>

          <div className="h-5 w-px bg-slate-200 mx-1.5" />

          <ToolbarButton
            label="Bullet List"
            active={editor.isActive('bulletList')}
            onClick={() => editor.chain().focus().toggleBulletList().run()}
          >
            <List className="h-4 w-4" />
          </ToolbarButton>

          <ToolbarButton
            label="Numbered List"
            active={editor.isActive('orderedList')}
            onClick={() => editor.chain().focus().toggleOrderedList().run()}
          >
            <ListOrdered className="h-4 w-4" />
          </ToolbarButton>
        </div>
      )}

      {/* Document Paper Canvas */}
      <div className="flex-1 overflow-y-auto px-4 sm:px-8 py-6 sm:py-8">
        <div className="mx-auto max-w-3xl bg-white border border-slate-200/90 rounded-xl shadow-xs px-6 sm:px-12 py-8 sm:py-10 min-h-[640px]">
          <EditorContent editor={editor} />
        </div>
      </div>
    </div>
  );
}
