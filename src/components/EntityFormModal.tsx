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
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 backdrop-blur-[2px] p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="entity-modal-title"
    >
      <div className="w-full max-w-md bg-white rounded-2xl border border-slate-200 shadow-xl overflow-hidden">
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-100">
          <h2 id="entity-modal-title" className="text-base font-bold text-slate-900">
            {heading}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="بستن پنجره"
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4">
          <div>
            <label htmlFor="entity-name-input" className="block text-xs font-semibold text-slate-700 mb-1.5">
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
              className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-slate-200 bg-white text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-slate-900/15 focus:border-slate-400"
            />
            {error && (
              <p className="mt-1.5 text-xs text-rose-600" role="alert">
                {error}
              </p>
            )}
          </div>

          {isCategory && (
            <div>
              <label htmlFor="entity-desc-input" className="block text-xs font-semibold text-slate-700 mb-1.5">
                توضیحات کوتاه (اختیاری)
              </label>
              <input
                id="entity-desc-input"
                type="text"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="توضیح مختصری درباره بردهای این دسته‌بندی..."
                className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-slate-200 bg-white text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-slate-900/15 focus:border-slate-400"
              />
            </div>
          )}

          <div>
            <span className="block text-xs font-semibold text-slate-700 mb-2">رنگ شاخص</span>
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
                      ? 'ring-2 ring-offset-2 ring-slate-900 scale-105'
                      : 'opacity-85 hover:opacity-100'
                  }`}
                />
              ))}
            </div>
          </div>

          <div>
            <span className="block text-xs font-semibold text-slate-700 mb-2">آیکون</span>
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
                      ? 'border-slate-900 bg-slate-900 text-white font-medium'
                      : 'border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100'
                  }`}
                >
                  {renderIconByKey(item.id, 'w-3.5 h-3.5')}
                  <span>{item.label}</span>
                </button>
              ))}
            </div>
          </div>

          <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs font-medium text-slate-600 bg-slate-100 hover:bg-slate-200 rounded-xl transition-colors"
            >
              انصراف
            </button>
            <button
              type="submit"
              className="px-5 py-2 text-xs font-semibold text-white bg-[#131B2E] hover:bg-slate-800 rounded-xl transition-colors"
            >
              {mode === 'create' ? 'ایجاد' : 'ذخیره تغییرات'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
