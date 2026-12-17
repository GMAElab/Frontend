export function formatDate(value?: string | Date | null, withTime = false): string {
  if (!value) return '—';
  const d = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleString(
    'pt-BR',
    withTime
      ? { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' }
      : { day: '2-digit', month: '2-digit', year: 'numeric' }
  );
}

export function formatShortDateTime(value?: string | Date | null): string {
  if (!value) return 'sem prazo';
  const d = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(d.getTime())) return 'sem prazo';
  return d.toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
}

export function normalizeText(str?: string | null): string {
  return String(str || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

export function initials(name?: string | null): string {
  const parts = String(name || '').trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return '·';
  return (parts[0][0] + (parts.length > 1 ? parts[parts.length - 1][0] : '')).toUpperCase();
}

export function pluralize(n: number, singular: string, plural: string): string {
  return `${n} ${n === 1 ? singular : plural}`;
}

export function youtubeEmbedUrl(url?: string | null): string | null {
  const m = String(url || '')
    .trim()
    .match(/(?:youtube(?:-nocookie)?\.com\/(?:watch\?(?:.*&)?v=|embed\/|shorts\/|live\/|v\/)|youtu\.be\/)([\w-]{11})/i);
  return m ? `https://www.youtube.com/embed/${m[1]}` : null;
}

export function youtubeThumbUrl(url?: string | null): string | null {
  const embed = youtubeEmbedUrl(url);
  if (!embed) return null;
  const id = embed.split('/').pop();
  return id ? `https://img.youtube.com/vi/${id}/default.jpg` : null;
}

export function isSafeHttpUrl(url?: string | null): boolean {
  return /^https?:\/\//i.test(String(url || '').trim());
}

export function readableApiError(err: unknown): string {
  if (!err) return 'Algo deu errado. Tente novamente.';
  let raw: unknown = err;
  if (err instanceof Error) raw = err.message;
  if (Array.isArray(raw)) {
    raw = raw.map((d) => (d && typeof d === 'object' && 'msg' in d ? String((d as { msg: string }).msg) : String(d))).join(' ');
  } else if (typeof raw === 'object' && raw !== null) {
    const o = raw as Record<string, unknown>;
    raw = o.detail ?? o.msg ?? o.message ?? '';
  }

  const text = String(raw || '').replace(/^Value error,\s*/i, '').trim();
  const map: Array<[RegExp, string | ((m: string, ...args: string[]) => string)]> = [
    [/^(failed to fetch|load failed)$|networkerror/i, 'Sem conexão com o servidor. Verifique a internet e tente de novo.'],
    [/^internal server error$/i, 'Erro no servidor. Tente de novo em instantes.'],
    [/^not authenticated$|could not validate credentials/i, 'Sua sessão expirou. Entre novamente.'],
    [/^(forbidden|not enough permissions)$/i, 'Você não tem permissão para esta ação.'],
    [/^not found$/i, 'Registro não encontrado. Ele pode ter sido excluído.'],
    [/^field required$/i, 'Preencha os campos obrigatórios.'],
    [/^string should have at least (\d+) characters?$/i, (_m, n) => `O texto precisa ter pelo menos ${n} caracteres.`],
    [/^input should be a valid integer/i, 'Use apenas números inteiros.'],
    [/value is not a valid email/i, 'E-mail inválido.'],
    [/^\[object object\]$/i, 'Algo deu errado. Tente novamente.'],
  ];

  for (const [pattern, replacement] of map) {
    if (pattern.test(text)) {
      return typeof replacement === 'function' ? text.replace(pattern, replacement) : replacement;
    }
  }
  return text || 'Algo deu errado. Tente novamente.';
}

export const MONTHS_PT = [
  'Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho',
  'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro',
];

export const MONTHS_SHORT_PT = [
  'Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun',
  'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez',
];

export async function compressImage(file: File): Promise<File> {
  if (!file || !['image/jpeg', 'image/png'].includes(file.type)) return file;
  if (file.size < 500 * 1024) return file;

  const objectUrl = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = objectUrl;
    await img.decode();

    const scale = Math.min(1, 2000 / Math.max(img.naturalWidth, img.naturalHeight));
    const w = Math.round(img.naturalWidth * scale);
    const h = Math.round(img.naturalHeight * scale);

    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (!ctx) return file;
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, w, h);
    ctx.drawImage(img, 0, 0, w, h);

    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.82));
    if (!blob || blob.size >= file.size) return file;

    const base = (file.name || 'imagem').replace(/\.[^.]+$/, '');
    return new File([blob], `${base}.jpg`, { type: 'image/jpeg', lastModified: Date.now() });
  } catch {
    return file;
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}
