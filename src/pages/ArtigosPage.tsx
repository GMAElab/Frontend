import * as React from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Bookmark, BookmarkCheck, Copy, ExternalLink, FileText, Search, Trash2 } from 'lucide-react';
import { apiJson } from '@/lib/api';
import type { ArtigoItem } from '@/types/api';
import {
  Badge,
  Button,
  EmptyState,
  ErrorState,
  Input,
  PageHeader,
  Select,
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
  useToast,
} from '@/components/ui';
import { normalizeText } from '@/lib/format';

export function ArtigosPage() {
  const queryClient = useQueryClient();
  const toast = useToast();

  // Estado preservado ao alternar abas (antes a busca era destruída ao trocar para Salvos!)
  const [tab, setTab] = React.useState<'buscar' | 'salvos'>('buscar');
  const [queryText, setQueryText] = React.useState('');
  const [submittedQuery, setSubmittedQuery] = React.useState('');
  const [source, setSource] = React.useState<'all' | 'scopus' | 'openalex'>('all');
  const [year, setYear] = React.useState('');
  const [sort, setSort] = React.useState<'recentes' | 'citacoes'>('recentes');
  const [onlyOa, setOnlyOa] = React.useState(false);
  const [page, setPage] = React.useState(1);
  const [expandedKeys, setExpandedKeys] = React.useState<Set<string>>(() => new Set());

  const savedQuery = useQuery({
    queryKey: ['artigos-salvos'],
    queryFn: () => apiJson<ArtigoItem[]>('/articles/saved'),
  });

  const searchQuery = useQuery({
    queryKey: ['artigos-busca', submittedQuery, source, year, sort, onlyOa, page],
    queryFn: () => {
      const p = new URLSearchParams({
        query: submittedQuery,
        page: String(page),
        source,
        sort,
        only_oa: String(onlyOa),
      });
      if (year.trim()) p.set('year', year.trim());
      return apiJson<ArtigoItem[]>(`/articles/search?${p.toString()}`);
    },
    enabled: Boolean(submittedQuery),
  });

  const savedSet = React.useMemo(() => {
    const dois = new Set<string>();
    const titles = new Set<string>();
    (savedQuery.data || []).forEach((a) => {
      if (a.doi) dois.add(normalizeText(a.doi));
      if (a.titulo) titles.add(normalizeText(a.titulo));
    });
    return { dois, titles };
  }, [savedQuery.data]);

  const isSaved = (a: ArtigoItem) =>
    Boolean((a.doi && savedSet.dois.has(normalizeText(a.doi))) || savedSet.titles.has(normalizeText(a.titulo)));

  const saveArticle = useMutation({
    mutationFn: (a: ArtigoItem) =>
      apiJson('/articles/save', {
        method: 'POST',
        body: {
          doi: a.doi,
          titulo: a.titulo,
          autores: a.autores,
          ano: a.ano ? String(a.ano) : null,
          resumo: a.resumo,
          url_artigo: a.url_artigo,
          url_pdf: a.url_pdf,
        },
      }),
    onSuccess: () => {
      toast.success('Artigo salvo na sua lista.');
      queryClient.invalidateQueries({ queryKey: ['artigos-salvos'] });
    },
    onError: (err) => toast.error(err),
  });

  const removeSaved = useMutation({
    mutationFn: (id: number) => apiJson(`/articles/saved/${id}`, { method: 'DELETE' }),
    onSuccess: () => {
      toast.success('Artigo removido da lista.');
      queryClient.invalidateQueries({ queryKey: ['artigos-salvos'] });
    },
    onError: (err) => toast.error(err),
  });

  const toggleExpand = (key: string) => {
    setExpandedKeys((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  };

  const renderCard = (a: ArtigoItem, idx: number, inSaved: boolean) => {
    const key = `${a.id ?? a.doi ?? a.titulo}-${idx}`;
    const expanded = expandedKeys.has(key);
    const resumo = a.resumo || '';
    const isLong = resumo.length > 320;
    const saved = inSaved || isSaved(a);

    return (
      <article key={key} className="py-5 space-y-2">
        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-2">
          <h3 className="text-[1rem] font-semibold text-fg leading-snug">{a.titulo}</h3>
          <div className="flex items-center gap-1.5 shrink-0">
            {inSaved && a.id ? (
              <Button variant="danger-outline" size="sm" onClick={() => removeSaved.mutate(a.id!)}>
                <Trash2 className="h-3.5 w-3.5" />
                Remover
              </Button>
            ) : (
              <Button
                variant={saved ? 'success' : 'secondary'}
                size="sm"
                disabled={saved || saveArticle.isPending}
                onClick={() => saveArticle.mutate(a)}
              >
                {saved ? <BookmarkCheck className="h-3.5 w-3.5" /> : <Bookmark className="h-3.5 w-3.5" />}
                {saved ? 'Salvo' : 'Salvar'}
              </Button>
            )}
          </div>
        </div>

        <p className="text-[0.8125rem] text-fg-muted">
          {[a.autores, a.revista, a.ano].filter(Boolean).join(' · ')}
        </p>

        {resumo && (
          <div className="text-[0.875rem] text-fg-secondary leading-relaxed">
            <p>{expanded || !isLong ? resumo : `${resumo.slice(0, 320)}…`}</p>
            {isLong && (
              <button
                type="button"
                onClick={() => toggleExpand(key)}
                className="mt-1 text-[0.8125rem] font-medium text-fg underline underline-offset-3 cursor-pointer"
              >
                {expanded ? 'Recolher resumo' : 'Ver resumo completo'}
              </button>
            )}
          </div>
        )}

        <div className="flex flex-wrap items-center gap-3 pt-1 text-[0.78125rem]">
          {a.open_access && <Badge tone="success">Acesso aberto</Badge>}
          {typeof a.citacoes === 'number' && (
            <span className="font-mono text-fg-muted">{a.citacoes} citações</span>
          )}
          {a.doi && (
            <button
              type="button"
              onClick={() => {
                navigator.clipboard?.writeText(a.doi!);
                toast.info(`DOI copiado: ${a.doi}`);
              }}
              className="inline-flex items-center gap-1 font-mono text-fg-muted hover:text-fg cursor-pointer"
              title="Copiar DOI"
            >
              DOI: {a.doi}
              <Copy className="h-3 w-3" />
            </button>
          )}
          {a.url_artigo && (
            <a
              href={a.url_artigo}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 font-medium text-fg underline underline-offset-3"
            >
              Artigo <ExternalLink className="h-3 w-3" />
            </a>
          )}
          {a.url_pdf && (
            <a
              href={a.url_pdf}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 font-medium text-fg underline underline-offset-3"
            >
              PDF <FileText className="h-3 w-3" />
            </a>
          )}
        </div>
      </article>
    );
  };

  const results = searchQuery.data || [];

  return (
    <div>
      <PageHeader
        eyebrow="Ciência & Pesquisa"
        title="Artigos científicos"
        description="Busca unificada nas bases Scopus e OpenAlex com deduplicação por DOI, filtros e lista pessoal."
      />

      <Tabs value={tab} onValueChange={(v) => setTab(v as typeof tab)} className="space-y-5">
        <TabsList>
          <TabsTrigger value="buscar">Buscar literatura</TabsTrigger>
          <TabsTrigger value="salvos" count={savedQuery.data?.length}>
            Minha lista salva
          </TabsTrigger>
        </TabsList>

        <TabsContent value="buscar" className="space-y-5">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!queryText.trim()) return;
              setPage(1);
              setSubmittedQuery(queryText.trim());
            }}
            className="space-y-3"
          >
            <div className="flex flex-col sm:flex-row gap-2">
              <Input
                type="search"
                data-busca="true"
                value={queryText}
                onChange={(e) => setQueryText(e.target.value)}
                placeholder="Palavras-chave, título, autor ou DOI (ex.: 10.1016/…)…"
                className="flex-1"
              />
              <Button type="submit" variant="primary" loading={searchQuery.isFetching}>
                <Search className="h-4 w-4" />
                Buscar
              </Button>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <Select aria-label="Base científica" value={source} onChange={(e) => setSource(e.target.value as typeof source)} className="w-44">
                <option value="all">Scopus + OpenAlex</option>
                <option value="openalex">Somente OpenAlex</option>
                <option value="scopus">Somente Scopus</option>
              </Select>
              <Input
                aria-label="Ano"
                type="number"
                min={1950}
                max={2030}
                placeholder="Ano (ex.: 2024)"
                value={year}
                onChange={(e) => setYear(e.target.value)}
                className="w-36 font-mono"
              />
              <Select aria-label="Ordenação" value={sort} onChange={(e) => setSort(e.target.value as typeof sort)} className="w-40">
                <option value="recentes">Mais recentes</option>
                <option value="citacoes">Mais citados</option>
              </Select>
              <label className="inline-flex items-center gap-2 px-2 text-[0.84375rem] text-fg-secondary cursor-pointer">
                <input
                  type="checkbox"
                  checked={onlyOa}
                  onChange={(e) => setOnlyOa(e.target.checked)}
                  className="h-4 w-4 accent-primary"
                />
                Somente acesso aberto
              </label>
            </div>
          </form>

          {!submittedQuery ? (
            <EmptyState
              title="Pesquise na literatura científica"
              description="Digite um tema, autor ou DOI acima para consultar Scopus e OpenAlex simultaneamente."
            />
          ) : searchQuery.isLoading ? (
            <p className="text-fg-muted py-8">
              Consultando {source === 'all' ? 'Scopus e OpenAlex' : source === 'scopus' ? 'Scopus' : 'OpenAlex'}…
            </p>
          ) : searchQuery.error ? (
            <ErrorState onRetry={() => searchQuery.refetch()} />
          ) : results.length === 0 ? (
            <EmptyState title="Nenhum artigo encontrado" description="Tente termos em inglês ou amplie o filtro de ano." />
          ) : (
            <>
              <div className="divide-y divide-border-soft border-y border-border-soft">
                {results.map((a, idx) => renderCard(a, idx, false))}
              </div>
              <div className="flex items-center justify-between font-mono text-[0.78125rem] text-fg-muted">
                <span>Página {page} · {results.length} resultado(s)</span>
                <div className="flex gap-2">
                  <Button
                    variant="secondary"
                    size="sm"
                    disabled={page <= 1}
                    onClick={() => {
                      setPage((p) => p - 1);
                      window.scrollTo({ top: 0, behavior: 'smooth' });
                    }}
                  >
                    Anterior
                  </Button>
                  <Button
                    variant="secondary"
                    size="sm"
                    disabled={results.length < 10}
                    onClick={() => {
                      setPage((p) => p + 1);
                      window.scrollTo({ top: 0, behavior: 'smooth' });
                    }}
                  >
                    Próxima
                  </Button>
                </div>
              </div>
            </>
          )}
        </TabsContent>

        <TabsContent value="salvos">
          {savedQuery.isLoading ? (
            <p className="text-fg-muted py-6">Carregando artigos salvos…</p>
          ) : (savedQuery.data || []).length === 0 ? (
            <EmptyState
              title="Sua lista está vazia"
              description="Salve artigos relevantes na busca para consultá-los rapidamente."
            />
          ) : (
            <div className="divide-y divide-border-soft border-y border-border-soft">
              {(savedQuery.data || []).map((a, idx) => renderCard(a, idx, true))}
            </div>
          )}
        </TabsContent>
      </Tabs>
    </div>
  );
}
