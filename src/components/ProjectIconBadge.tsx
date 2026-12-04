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
  { id: 'blue', label: 'آبی', bg: 'bg-blue-600 text-white', ring: 'ring-blue-500' },
  { id: 'slate', label: 'سرمه‌ای تیره', bg: 'bg-slate-900 text-white', ring: 'ring-slate-800' },
  { id: 'rose', label: 'قرمز مرجانی', bg: 'bg-rose-500 text-white', ring: 'ring-rose-500' },
  { id: 'emerald', label: 'سبز', bg: 'bg-emerald-600 text-white', ring: 'ring-emerald-500' },
  { id: 'amber', label: 'نارنجی کهربایی', bg: 'bg-amber-500 text-white', ring: 'ring-amber-500' },
  { id: 'violet', label: 'بنفش', bg: 'bg-violet-600 text-white', ring: 'ring-violet-500' },
];

const COLOR_THEME_MAP: Record<ColorTheme, { bg: string; ring: string }> = {
  blue: COLOR_THEMES[0],
  slate: COLOR_THEMES[1],
  rose: COLOR_THEMES[2],
  emerald: COLOR_THEMES[3],
  amber: COLOR_THEMES[4],
  violet: COLOR_THEMES[5],
};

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
  const theme = COLOR_THEME_MAP[color] ?? COLOR_THEMES[0];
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
