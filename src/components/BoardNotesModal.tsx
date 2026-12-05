import React, { memo, useState } from 'react';
import { Check, Pencil, Plus, StickyNote, Trash2, X } from 'lucide-react';
import { Board, BoardNote } from '../types/board';
import { toPersianDigits } from '../utils/boardLogic';
import { ProjectIconBadge } from './ProjectIconBadge';

interface BoardNotesModalProps {
  board: Board | null;
  onClose: () => void;
  onAddNote: (boardId: string, title: string, content: string) => string | undefined;
  onUpdateNote: (boardId: string, noteId: string, title: string, content: string) => string | undefined;
  onDeleteNote: (boardId: string, noteId: string) => void;
}

let cachedNoteDateFormatter: Intl.DateTimeFormat | null = null;
function formatNoteDate(iso: string): string {
  try {
    if (!cachedNoteDateFormatter) {
      cachedNoteDateFormatter = new Intl.DateTimeFormat('fa-IR', {
        month: 'short',
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      });
    }
    return cachedNoteDateFormatter.format(new Date(iso));
  } catch {
    return '';
  }
}

export const BoardNotesModal = memo(function BoardNotesModal({
  board,
  onClose,
  onAddNote,
  onUpdateNote,
  onDeleteNote,
}: BoardNotesModalProps) {
  const [newTitle, setNewTitle] = useState('');
  const [newContent, setNewContent] = useState('');
  const [addError, setAddError] = useState<string | null>(null);

  const [editingNoteId, setEditingNoteId] = useState<string | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [editContent, setEditContent] = useState('');
  const [editError, setEditError] = useState<string | null>(null);

  if (!board) return null;

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    const err = onAddNote(board.id, newTitle, newContent);
    if (err) {
      setAddError(err);
      return;
    }
    setNewTitle('');
    setNewContent('');
    setAddError(null);
  };

  const startEditing = (note: BoardNote) => {
    setEditingNoteId(note.id);
    setEditTitle(note.title ?? '');
    setEditContent(note.content);
    setEditError(null);
  };

  const saveEdit = (noteId: string) => {
    const err = onUpdateNote(board.id, noteId, editTitle, editContent);
    if (err) {
      setEditError(err);
      return;
    }
    setEditingNoteId(null);
    setEditError(null);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 dark:bg-black/70 backdrop-blur-[2px] p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="board-notes-title"
    >
      <div className="w-full max-w-xl bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xl flex flex-col max-h-[85vh] overflow-hidden">
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-100 dark:border-slate-800 shrink-0">
          <div className="flex items-center gap-2.5">
            <ProjectIconBadge color={board.color} icon={board.icon} size="md" />
            <div>
              <h2 id="board-notes-title" className="text-base font-bold text-slate-900 dark:text-slate-100">
                یادداشت‌های برد «{board.name}»
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                {board.notes.length > 0
                  ? `${toPersianDigits(board.notes.length)} یادداشت ثبت شده`
                  : 'هنوز یادداشتی ثبت نشده است'}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="بستن یادداشت‌ها"
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 overflow-y-auto board-scroll space-y-5">
          {/* Add Note Form */}
          <form
            onSubmit={handleCreate}
            className="bg-amber-50/50 dark:bg-amber-950/25 border border-amber-200/80 dark:border-amber-800/60 rounded-xl p-4 space-y-3"
          >
            <div className="flex items-center gap-2 text-xs font-semibold text-amber-900 dark:text-amber-300">
              <StickyNote className="w-4 h-4 text-amber-600 dark:text-amber-400" />
              <span>افزودن یادداشت جدید</span>
            </div>

            <input
              type="text"
              value={newTitle}
              onChange={(e) => setNewTitle(e.target.value)}
              placeholder="عنوان یادداشت (اختیاری)"
              aria-label="عنوان یادداشت جدید"
              className="w-full px-3 py-2 text-sm rounded-lg border border-amber-200/80 dark:border-amber-800/60 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-amber-400/30"
            />

            <textarea
              rows={3}
              value={newContent}
              onChange={(e) => {
                setNewContent(e.target.value);
                if (addError) setAddError(null);
              }}
              placeholder="متن یادداشت، نکات جلسه یا لینک‌های مرتبط با این برد را اینجا بنویسید..."
              aria-label="متن یادداشت جدید"
              className="w-full px-3 py-2 text-sm rounded-lg border border-amber-200/80 dark:border-amber-800/60 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-amber-400/30 resize-y"
            />

            {addError && (
              <p className="text-xs text-rose-600 dark:text-rose-400" role="alert">
                {addError}
              </p>
            )}

            <div className="flex justify-end">
              <button
                type="submit"
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#131B2E] dark:bg-blue-600 hover:bg-slate-800 dark:hover:bg-blue-500 rounded-lg transition-colors"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>ثبت یادداشت</span>
              </button>
            </div>
          </form>

          {/* Existing Notes List */}
          <div className="space-y-3">
            {board.notes.length === 0 ? (
              <div className="text-center py-8 text-sm text-slate-400 dark:text-slate-500">
                هیچ یادداشتی برای این برد وجود ندارد. از کادر بالا اولین یادداشت را بنویسید.
              </div>
            ) : (
              board.notes.map((note) => {
                const isEditing = editingNoteId === note.id;
                return (
                  <div
                    key={note.id}
                    className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-800/60 p-4 transition-colors hover:border-slate-300 dark:hover:border-slate-700"
                  >
                    {isEditing ? (
                      <div className="space-y-2.5">
                        <input
                          type="text"
                          value={editTitle}
                          onChange={(e) => setEditTitle(e.target.value)}
                          placeholder="عنوان یادداشت (اختیاری)"
                          aria-label="ویرایش عنوان یادداشت"
                          className="w-full px-3 py-1.5 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-slate-900/15 dark:focus:ring-blue-500/30"
                        />
                        <textarea
                          rows={3}
                          value={editContent}
                          onChange={(e) => {
                            setEditContent(e.target.value);
                            if (editError) setEditError(null);
                          }}
                          aria-label="ویرایش متن یادداشت"
                          className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-slate-900/15 dark:focus:ring-blue-500/30 resize-y"
                        />
                        {editError && (
                          <p className="text-xs text-rose-600 dark:text-rose-400" role="alert">
                            {editError}
                          </p>
                        )}
                        <div className="flex items-center justify-end gap-2">
                          <button
                            type="button"
                            onClick={() => setEditingNoteId(null)}
                            className="px-3 py-1.5 text-xs font-medium text-slate-600 dark:text-slate-300 bg-slate-100 dark:bg-slate-700 hover:bg-slate-200 dark:hover:bg-slate-600 rounded-lg"
                          >
                            انصراف
                          </button>
                          <button
                            type="button"
                            onClick={() => saveEdit(note.id)}
                            className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-lg"
                          >
                            <Check className="w-3.5 h-3.5" />
                            <span>ذخیره</span>
                          </button>
                        </div>
                      </div>
                    ) : (
                      <div>
                        <div className="flex items-start justify-between gap-2 mb-1.5">
                          <div>
                            {note.title && (
                              <h3 className="text-sm font-bold text-slate-800 dark:text-slate-100">{note.title}</h3>
                            )}
                            <span className="text-[11px] text-slate-400 dark:text-slate-500 tabular-nums">
                              {formatNoteDate(note.updatedAt)}
                            </span>
                          </div>
                          <div className="flex items-center gap-1 shrink-0">
                            <button
                              type="button"
                              onClick={() => startEditing(note)}
                              aria-label={`ویرایش یادداشت ${note.title || note.content.slice(0, 15)}`}
                              className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 transition-colors"
                            >
                              <Pencil className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => onDeleteNote(board.id, note.id)}
                              aria-label={`حذف یادداشت ${note.title || note.content.slice(0, 15)}`}
                              className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/50 transition-colors"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                        <p className="text-sm text-slate-700 dark:text-slate-200 whitespace-pre-wrap leading-relaxed">
                          {note.content}
                        </p>
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>
        </div>
      </div>
    </div>
  );
});
