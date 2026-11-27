import { useRef, useState, type DragEvent } from 'react';
import { FileUp, Upload, X, AlertCircle } from 'lucide-react';

interface ImportModalProps {
  open: boolean;
  onClose: () => void;
  onImport: (file: File, title?: string) => Promise<void>;
}

export function ImportModal({ open, onClose, onImport }: ImportModalProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [title, setTitle] = useState('');
  const [dragging, setDragging] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  if (!open) {
    return null;
  }

  function resetAndClose() {
    if (uploading) return;
    setSelectedFile(null);
    setTitle('');
    setErrorMessage(null);
    setDragging(false);
    onClose();
  }

  function handleFilePicked(file: File | undefined) {
    if (!file) return;
    setSelectedFile(file);
    setErrorMessage(null);
  }

  function handleDrop(e: DragEvent<HTMLDivElement>) {
    e.preventDefault();
    setDragging(false);
    const file = e.dataTransfer.files?.[0];
    handleFilePicked(file);
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedFile) {
      setErrorMessage('Please select a file to import.');
      return;
    }

    setUploading(true);
    setErrorMessage(null);
    try {
      await onImport(selectedFile, title);
      setSelectedFile(null);
      setTitle('');
      onClose();
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Failed to import document.');
    } finally {
      setUploading(false);
    }
  }

  const formattedSize = selectedFile
    ? selectedFile.size < 1024
      ? `${selectedFile.size} B`
      : selectedFile.size < 1024 * 1024
        ? `${(selectedFile.size / 1024).toFixed(1)} KB`
        : `${(selectedFile.size / (1024 * 1024)).toFixed(2)} MB`
    : null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="import-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 backdrop-blur-[1px] p-4"
    >
      <div className="w-full max-w-lg rounded-xl bg-white border border-slate-200 shadow-xl overflow-hidden">
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-100">
          <div className="flex items-center gap-2">
            <Upload className="h-4 w-4 text-indigo-600" />
            <h3 id="import-modal-title" className="text-base font-semibold text-slate-900">
              Import File
            </h3>
          </div>
          <button
            type="button"
            disabled={uploading}
            onClick={resetAndClose}
            aria-label="Close modal"
            className="text-slate-400 hover:text-slate-600 cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit}>
          <div className="p-5 space-y-4">
            <div
              onDragOver={(e) => {
                e.preventDefault();
                setDragging(true);
              }}
              onDragLeave={() => setDragging(false)}
              onDrop={handleDrop}
              onClick={() => fileInputRef.current?.click()}
              className={`rounded-xl border-2 border-dashed p-6 text-center transition-colors cursor-pointer ${
                dragging
                  ? 'border-indigo-500 bg-indigo-50/70'
                  : 'border-slate-300 bg-slate-50/60 hover:border-indigo-400 hover:bg-slate-50'
              }`}
            >
              <input
                ref={fileInputRef}
                type="file"
                accept=".txt,.md,.docx"
                className="hidden"
                onChange={(e) => handleFilePicked(e.target.files?.[0])}
              />
              <FileUp className="mx-auto h-8 w-8 text-indigo-500 mb-2" />
              {selectedFile ? (
                <div>
                  <p className="text-sm font-medium text-slate-900">{selectedFile.name}</p>
                  <p className="text-xs text-slate-500 mt-0.5">{formattedSize} — Click to change</p>
                </div>
              ) : (
                <div>
                  <p className="text-sm font-medium text-slate-700">
                    Drag and drop a file here, or <span className="text-indigo-600">browse</span>
                  </p>
                  <p className="text-xs text-slate-500 mt-1">
                    Supported formats: .txt, .md, .docx (Max 5 MB)
                  </p>
                </div>
              )}
            </div>

            {selectedFile && (
              <p className="text-xs text-slate-500 text-center">
                Supported formats: .txt, .md, .docx (Max 5 MB)
              </p>
            )}

            <div>
              <label
                htmlFor="import-doc-title"
                className="block text-xs font-medium text-slate-700 mb-1"
              >
                Document Title <span className="text-slate-400 font-normal">(optional)</span>
              </label>
              <input
                id="import-doc-title"
                type="text"
                value={title}
                maxLength={200}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Defaults to uploaded filename"
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500/30 focus:border-indigo-500"
              />
            </div>

            {errorMessage && (
              <div
                role="alert"
                className="flex items-start gap-2 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2.5 text-xs text-rose-700"
              >
                <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
                <span>{errorMessage}</span>
              </div>
            )}
          </div>

          <div className="px-5 py-3.5 bg-slate-50 border-t border-slate-100 flex items-center justify-end gap-2">
            <button
              type="button"
              disabled={uploading}
              onClick={resetAndClose}
              className="rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={uploading || !selectedFile}
              className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700 disabled:opacity-50 cursor-pointer"
            >
              <Upload className="h-4 w-4" />
              <span>{uploading ? 'Importing...' : 'Import Document'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
