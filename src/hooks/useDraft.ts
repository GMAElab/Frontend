import * as React from 'react';
import { getStoredUser } from '@/lib/api';

const DRAFT_PREFIX = 'sgci-draft-v2:';
const MAX_AGE_MS = 3 * 24 * 60 * 60 * 1000; // 3 dias (mais seguro em estações compartilhadas)

function draftStorageKey(formKey: string): string {
  const u = getStoredUser();
  const owner = u?.id ?? u?.email ?? 'anon';
  return `${DRAFT_PREFIX}${owner}:${formKey}`;
}

export function clearAllUserDrafts(): void {
  try {
    const keys: string[] = [];
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (k && (k.startsWith(DRAFT_PREFIX) || k.startsWith('sgci-rascunho:'))) keys.push(k);
    }
    keys.forEach((k) => localStorage.removeItem(k));
  } catch {
    // ignore storage errors
  }
}

/**
 * Auto-save de rascunho seguro com oferta explícita de restauração/descarte.
 * Limpo automaticamente no logout e após envio bem-sucedido.
 */
export function useDraft<T>(formKey: string | null, data: T, enabled = true) {
  const [savedDraft, setSavedDraft] = React.useState<{ at: number; data: T } | null>(null);

  React.useEffect(() => {
    if (!formKey || !enabled) {
      setSavedDraft(null);
      return;
    }
    try {
      const raw = localStorage.getItem(draftStorageKey(formKey));
      if (!raw) {
        setSavedDraft(null);
        return;
      }
      const parsed = JSON.parse(raw) as { at: number; data: T };
      if (!parsed || Date.now() - parsed.at > MAX_AGE_MS) {
        localStorage.removeItem(draftStorageKey(formKey));
        setSavedDraft(null);
        return;
      }
      setSavedDraft(parsed);
    } catch {
      setSavedDraft(null);
    }
  }, [formKey, enabled]);

  const save = React.useCallback(
    (nextData: T) => {
      if (!formKey || !enabled) return;
      try {
        localStorage.setItem(draftStorageKey(formKey), JSON.stringify({ at: Date.now(), data: nextData }));
      } catch {
        // ignore quota errors
      }
    },
    [formKey, enabled]
  );

  const clear = React.useCallback(() => {
    if (!formKey) return;
    try {
      localStorage.removeItem(draftStorageKey(formKey));
    } catch {
      // ignore
    }
    setSavedDraft(null);
  }, [formKey]);

  React.useEffect(() => {
    if (!formKey || !enabled) return;
    const timer = window.setTimeout(() => save(data), 700);
    return () => window.clearTimeout(timer);
  }, [data, formKey, enabled, save]);

  return {
    savedDraft,
    clearDraft: clear,
    dismissOffer: () => setSavedDraft(null),
  };
}
