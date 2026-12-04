import { memo } from 'react';
import {
  Briefcase,
  Code2,
  Cpu,
  Layers,
  LayoutGrid,
  Megaphone,
  Rocket,
  Sparkles,
} from 'lucide-react';
import { ColorTheme, IconKey } from '../types/board';

export const COLOR_THEMES: { id: ColorTheme; label: string; bg: string; ring: string }[] = [
  { id: 'red', label: 'قرمز', bg: 'bg-red-600 text-white', ring: 'ring-red-500' },
  { id: 'rose', label: 'رز', bg: 'bg-rose-500 text-white', ring: 'ring-rose-500' },
  { id: 'pink', label: 'صورتی', bg: 'bg-pink-500 text-white', ring: 'ring-pink-500' },
  { id: 'fuchsia', label: 'سرخابی', bg: 'bg-fuchsia-600 text-white', ring: 'ring-fuchsia-500' },
  { id: 'purple', label: 'ارغوانی', bg: 'bg-purple-800 text-white', ring: 'ring-purple-700' },
  { id: 'violet', label: 'بنفش', bg: 'bg-violet-600 text-white', ring: 'ring-violet-500' },
  { id: 'indigo', label: 'نیلی', bg: 'bg-indigo-600 text-white', ring: 'ring-indigo-500' },
  { id: 'cobalt', label: 'لاجوردی', bg: 'bg-blue-800 text-white', ring: 'ring-blue-700' },
  { id: 'blue', label: 'آبی', bg: 'bg-blue-600 text-white', ring: 'ring-blue-500' },
  { id: 'sky', label: 'آبی آسمانی', bg: 'bg-sky-500 text-white', ring: 'ring-sky-500' },
  { id: 'cyan', label: 'فیروزه‌ای', bg: 'bg-cyan-500 text-white', ring: 'ring-cyan-500' },
  { id: 'teal', label: 'سبز آبی', bg: 'bg-teal-600 text-white', ring: 'ring-teal-500' },
  { id: 'mint', label: 'نعنایی', bg: 'bg-emerald-400 text-slate-900', ring: 'ring-emerald-400' },
  { id: 'emerald', label: 'زمردی', bg: 'bg-emerald-600 text-white', ring: 'ring-emerald-500' },
  { id: 'green', label: 'سبز', bg: 'bg-green-600 text-white', ring: 'ring-green-500' },
  { id: 'lime', label: 'لیمویی', bg: 'bg-lime-500 text-slate-900', ring: 'ring-lime-500' },
  { id: 'yellow', label: 'زرد', bg: 'bg-yellow-400 text-slate-900', ring: 'ring-yellow-500' },
  { id: 'amber', label: 'کهربایی', bg: 'bg-amber-500 text-white', ring: 'ring-amber-500' },
  { id: 'orange', label: 'نارنجی', bg: 'bg-orange-500 text-white', ring: 'ring-orange-500' },
  { id: 'brown', label: 'قهوه‌ای', bg: 'bg-amber-800 text-white', ring: 'ring-amber-700' },
];

const COLOR_THEME_MAP = new Map<ColorTheme, { bg: string; ring: string }>(
  COLOR_THEMES.map((item) => [item.id, item])
);

export const ICON_OPTIONS: { id: IconKey; label: string }[] = [
  { id: 'grid', label: 'شبکه' },
  { id: 'rocket', label: 'موشک' },
  { id: 'code', label: 'کد' },
  { id: 'megaphone', label: 'مارکتینگ' },
  { id: 'briefcase', label: 'کسب‌وکار' },
  { id: 'sparkles', label: 'ایده' },
  { id: 'cpu', label: 'سیستم' },
  { id: 'layers', label: 'لایه' },
];

export function renderIconByKey(icon: IconKey, className = 'w-4 h-4') {
  switch (icon) {
    case 'rocket':
      return <Rocket className={className} />;
    case 'code':
      return <Code2 className={className} />;
    case 'megaphone':
      return <Megaphone className={className} />;
    case 'briefcase':
      return <Briefcase className={className} />;
    case 'sparkles':
      return <Sparkles className={className} />;
    case 'cpu':
      return <Cpu className={className} />;
    case 'layers':
      return <Layers className={className} />;
    case 'grid':
    default:
      return <LayoutGrid className={className} />;
  }
}

interface ProjectIconBadgeProps {
  color: ColorTheme;
  icon: IconKey;
  size?: 'sm' | 'md' | 'lg';
}

export const ProjectIconBadge = memo(function ProjectIconBadge({
  color,
  icon,
  size = 'sm',
}: ProjectIconBadgeProps) {
  const theme =
    COLOR_THEME_MAP.get(color) ?? COLOR_THEME_MAP.get('blue') ?? COLOR_THEMES[0];
  const sizeClass =
    size === 'lg'
      ? 'w-11 h-11 rounded-xl'
      : size === 'md'
        ? 'w-8 h-8 rounded-lg'
        : 'w-7 h-7 rounded-lg';
  const iconSize =
    size === 'lg' ? 'w-5 h-5' : size === 'md' ? 'w-4 h-4' : 'w-3.5 h-3.5';

  return (
    <span
      className={`inline-flex items-center justify-center shrink-0 shadow-xs ${sizeClass} ${theme.bg}`}
      aria-hidden="true"
    >
      {renderIconByKey(icon, iconSize)}
    </span>
  );
});
