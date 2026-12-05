import React, { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import { ColorTheme, IconKey } from '../types/board';
import { COLOR_THEMES, ICON_OPTIONS, renderIconByKey } from './ProjectIconBadge';

interface EntityFormModalProps {
  isOpen: boolean;
  mode: 'create' | 'edit';
  entityType: 'category' | 'board';
  initialName?: string;
  initialDescription?: string;
  initialColor?: ColorTheme;
  initialIcon?: IconKey;
  onClose: () => void;
  onSubmit: (values: {
    name: string;
    description?: string;
    color: ColorTheme;
    icon: IconKey;
  }) => string | undefined;
}

export function EntityFormModal({
  isOpen,
  mode,
  entityType,
  initialName = '',
  initialDescription = '',
  initialColor = 'blue',
  initialIcon = 'grid',
  onClose,
  onSubmit,
}: EntityFormModalProps) {
  const [name, setName] = useState(initialName);
  const [description, setDescription] = useState(initialDescription);
  const [color, setColor] = useState<ColorTheme>(initialColor);
  const [icon, setIcon] = useState<IconKey>(initialIcon);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen) {
      setName(initialName);
      setDescription(initialDescription);
      setColor(
        COLOR_THEMES.some((item) => item.id === initialColor) ? initialColor : 'blue'
      );
      setIcon(initialIcon);
      setError(null);
    }
  }, [isOpen, initialName, initialDescription, initialColor, initialIcon]);

  if (!isOpen) return null;

  const isCategory = entityType === 'category';
  const heading =
    mode === 'create'
      ? isCategory
        ? 'ایجاد دسته‌بندی جدید'
        : 'ایجاد برد / پروژه جدید'
      : isCategory
        ? 'ویرایش دسته‌بندی'
        : 'ویرایش برد / پروژه';

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const validationError = onSubmit({
      name,
      description: isCategory ? description : undefined,
      color,
      icon,
    });
    if (validationError) {
      setError(validationError);
      return;
    }
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 dark:bg-black/70 backdrop-blur-[2px] p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="entity-modal-title"
    >
      <div className="w-full max-w-md bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xl overflow-hidden">
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-100 dark:border-slate-800">
          <h2 id="entity-modal-title" className="text-base font-bold text-slate-900 dark:text-slate-100">
            {heading}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="بستن پنجره"
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4">
          <div>
            <label htmlFor="entity-name-input" className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
              {isCategory ? 'نام دسته‌بندی' : 'نام برد یا پروژه'}
            </label>
            <input
              id="entity-name-input"
              type="text"
              autoFocus
              value={name}
              onChange={(e) => {
                setName(e.target.value);
                if (error) setError(null);
              }}
              placeholder={isCategory ? 'مثلاً: پروژه‌های محصول' : 'مثلاً: طراحی وب‌سایت'}
              className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-slate-900/15 dark:focus:ring-blue-500/30 focus:border-slate-400 dark:focus:border-slate-500"
            />
            {error && (
              <p className="mt-1.5 text-xs text-rose-600 dark:text-rose-400" role="alert">
                {error}
              </p>
            )}
          </div>

          {isCategory && (
            <div>
              <label htmlFor="entity-desc-input" className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                توضیحات کوتاه (اختیاری)
              </label>
              <input
                id="entity-desc-input"
                type="text"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="توضیح مختصری درباره بردهای این دسته‌بندی..."
                className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-slate-900/15 dark:focus:ring-blue-500/30 focus:border-slate-400 dark:focus:border-slate-500"
              />
            </div>
          )}

          <div>
            <span className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-2">رنگ شاخص</span>
            <div className="grid grid-cols-10 gap-2">
              {COLOR_THEMES.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setColor(item.id)}
                  title={item.label}
                  aria-label={`رنگ ${item.label}`}
                  aria-pressed={color === item.id}
                  className={`w-full aspect-square max-w-8 mx-auto rounded-lg ${item.bg} transition-transform ${
                    color === item.id
                      ? 'ring-2 ring-offset-2 dark:ring-offset-slate-900 ring-slate-900 dark:ring-white scale-105'
                      : 'opacity-85 hover:opacity-100'
                  }`}
                />
              ))}
            </div>
          </div>

          <div>
            <span className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-2">آیکون</span>
            <div className="grid grid-cols-4 gap-2">
              {ICON_OPTIONS.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setIcon(item.id)}
                  aria-label={`آیکون ${item.label}`}
                  aria-pressed={icon === item.id}
                  className={`flex items-center justify-center gap-1.5 px-2.5 py-2 rounded-xl border text-xs transition-colors ${
                    icon === item.id
                      ? 'border-slate-900 dark:border-blue-500 bg-slate-900 dark:bg-blue-600 text-white font-medium'
                      : 'border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700'
                  }`}
                >
                  {renderIconByKey(item.id, 'w-3.5 h-3.5')}
                  <span>{item.label}</span>
                </button>
              ))}
            </div>
          </div>

          <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs font-medium text-slate-600 dark:text-slate-300 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-xl transition-colors"
            >
              انصراف
            </button>
            <button
              type="submit"
              className="px-5 py-2 text-xs font-semibold text-white bg-[#131B2E] dark:bg-blue-600 hover:bg-slate-800 dark:hover:bg-blue-500 rounded-xl transition-colors"
            >
              {mode === 'create' ? 'ایجاد' : 'ذخیره تغییرات'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
