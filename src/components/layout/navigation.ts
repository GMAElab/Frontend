import type * as React from 'react';
import {
  CheckSquare,
  Calendar,
  CalendarClock,
  Microscope,
  Package,
  FileText,
  FlaskConical,
  Lightbulb,
  BookOpen,
  Layers,
  Shield,
} from 'lucide-react';

export interface NavEntry {
  to: string;
  label: string;
  keyHint?: string;
  icon: React.ComponentType<{ className?: string }>;
  countKey?: 'tarefas' | 'pta';
  tag?: string;
  guestAllowed?: boolean;
}

export interface NavGroup {
  title: string;
  adminOnly?: boolean;
  items: NavEntry[];
}

export const NAV_GROUPS: NavGroup[] = [
  {
    title: 'Rotina & Equipe',
    items: [
      { to: '/tarefas', label: 'Tarefas', keyHint: 't', icon: CheckSquare, countKey: 'tarefas' },
      { to: '/pta', label: 'Planejamento mensal', keyHint: 'm', icon: Calendar, countKey: 'pta' },
      { to: '/agenda', label: 'Agenda do Lab', keyHint: 'g', icon: CalendarClock, guestAllowed: true },
    ],
  },
  {
    title: 'Laboratório',
    items: [
      { to: '/equipamentos', label: 'Equipamentos', keyHint: 'e', icon: Microscope, guestAllowed: true },
      { to: '/insumos', label: 'Insumos', keyHint: 'n', icon: Package },
      { to: '/pops', label: 'POPs', keyHint: 'o', icon: FileText },
    ],
  },
  {
    title: 'Ciência & Pesquisa',
    items: [
      { to: '/processos', label: 'Processos de P&D', keyHint: 'p', icon: FlaskConical },
      { to: '/licoes', label: 'Lições aprendidas', keyHint: 'l', icon: Lightbulb },
      { to: '/artigos', label: 'Artigos', keyHint: 'a', icon: BookOpen },
      { to: '/rspace', label: 'RSpace ELN', keyHint: 'r', icon: Layers, tag: 'Beta' },
    ],
  },
  {
    title: 'Sistema',
    adminOnly: true,
    items: [{ to: '/admin', label: 'Administração', keyHint: 'd', icon: Shield }],
  },
];

export function resolveCrumb(pathname: string): { group?: string; title: string } {
  if (pathname === '/' || pathname === '') return { title: 'Início' };
  for (const g of NAV_GROUPS) {
    for (const item of g.items) {
      if (pathname === item.to || pathname.startsWith(`${item.to}/`)) {
        return { group: g.title, title: item.label };
      }
    }
  }
  return { title: 'SGCI' };
}
