import * as React from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Activity,
  Bell,
  Check,
  Copy,
  KeyRound,
  LayoutDashboard,
  LogOut,
  MoreHorizontal,
  Pencil,
  RotateCcw,
  Shield,
  ShieldAlert,
  UserCheck,
  UserX,
  Users,
  X,
} from 'lucide-react';
import { apiJson, requestStepUpToken } from '@/lib/api';
import type { AdminUser, UserRole } from '@/types/api';
import {
  AdaptiveTable,
  Avatar,
  Badge,
  Button,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
  EmptyState,
  ErrorState,
  Field,
  Input,
  KpiStrip,
  Modal,
  NoteBox,
  PageHeader,
  SearchInput,
  Select,
  useConfirm,
  useToast,
} from '@/components/ui';
import { formatDate } from '@/lib/format';
import { cn } from '@/lib/cn';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type AnyRec = Record<string, any>;

const ADMIN_MODULES = [
  { id: 'resumo', label: 'Visão geral', icon: LayoutDashboard },
  { id: 'usuarios', label: 'Usuários & Pedidos', icon: Users },
  { id: 'auditoria', label: 'Auditoria', icon: Activity },
  { id: 'seguranca', label: 'Segurança & Rotinas', icon: Shield },
] as const;

type AdminModuleId = (typeof ADMIN_MODULES)[number]['id'];

function useDebouncedValue<T>(value: T, ms = 300): T {
  const [debounced, setDebounced] = React.useState(value);
  React.useEffect(() => {
    const t = window.setTimeout(() => setDebounced(value), ms);
    return () => window.clearTimeout(t);
  }, [value, ms]);
  return debounced;
}

export function AdminPage() {
  const navigate = useNavigate();
  const { modulo } = useParams();
  const queryClient = useQueryClient();
  const toast = useToast();
  const confirm = useConfirm();

  const activeMod: AdminModuleId = (ADMIN_MODULES.some((m) => m.id === modulo) ? modulo : 'resumo') as AdminModuleId;

  // Usuários — busca controlada fora da tabela para NUNCA roubar o foco ao digitar!
  const [userSearch, setUserSearch] = React.useState('');
  const debouncedUserSearch = useDebouncedValue(userSearch, 300);
  const [userRole, setUserRole] = React.useState('todos');
  const [userStatus, setUserStatus] = React.useState('todos');
  const [userPage, setUserPage] = React.useState(1);

  // Auditoria — zero listener leaks!
  const [auditSearch, setAuditSearch] = React.useState('');
  const debouncedAuditSearch = useDebouncedValue(auditSearch, 300);
  const [auditAction, setAuditAction] = React.useState('todos');
  const [auditPage, setAuditPage] = React.useState(1);
  const [diffLog, setDiffLog] = React.useState<AnyRec | null>(null);

  // Aprovação de pedido de cadastro
  const [approvalRoles, setApprovalRoles] = React.useState<Record<number, UserRole>>({});

  // Edição tipada de usuário (aposenta openDeepView!)
  const [editUser, setEditUser] = React.useState<AdminUser | null>(null);
  const [editUserForm, setEditUserForm] = React.useState({ nome: '', email: '', role: 'pesquisador' as UserRole, motivo: '' });
  const [tempPassModal, setTempPassModal] = React.useState<{ nome: string; senha: string } | null>(null);

  // Queries
  const overviewQuery = useQuery({
    queryKey: ['admin-resumo'],
    queryFn: () => apiJson<AnyRec>('/admin/resumo'),
    enabled: activeMod === 'resumo' || activeMod === 'seguranca',
  });

  const requestsQuery = useQuery({
    queryKey: ['admin-pedidos'],
    queryFn: () => apiJson<Array<{ id: number; nome: string; email: string; status: string; requested_role: UserRole }>>('/admin/pedidos-cadastro'),
    enabled: activeMod === 'usuarios' || activeMod === 'resumo',
  });

  const usersQuery = useQuery({
    queryKey: ['admin-usuarios', debouncedUserSearch, userRole, userStatus, userPage],
    queryFn: () => {
      const p = new URLSearchParams({
        q: debouncedUserSearch,
        role: userRole,
        status: userStatus,
        page: String(userPage),
        limit: '25',
      });
      return apiJson<{ items: AdminUser[]; total: number; page: number; pages: number }>(`/admin/usuarios/paginado?${p.toString()}`);
    },
    enabled: activeMod === 'usuarios',
  });

  const auditQuery = useQuery({
    queryKey: ['admin-logs', debouncedAuditSearch, auditAction, auditPage],
    queryFn: () => {
      const p = new URLSearchParams({
        q: debouncedAuditSearch,
        action: auditAction,
        table_name: 'todos',
        page: String(auditPage),
        limit: '30',
      });
      return apiJson<{ items: AnyRec[]; total: number; page: number; pages: number }>(`/admin/logs/paginado?${p.toString()}`);
    },
    enabled: activeMod === 'auditoria',
  });

  const runStepUpAction = async (
    title: string,
    message: string,
    fn: (token: string) => Promise<unknown>,
    successMsg: string
  ) => {
    const token = await requestStepUpToken({ title, message });
    if (!token) return;
    try {
      await fn(token);
      toast.success(successMsg);
      queryClient.invalidateQueries({ queryKey: ['admin-usuarios'] });
      queryClient.invalidateQueries({ queryKey: ['admin-pedidos'] });
      queryClient.invalidateQueries({ queryKey: ['admin-resumo'] });
      queryClient.invalidateQueries({ queryKey: ['painel-resumo'] });
    } catch (err) {
      toast.error(err);
    }
  };

  const triggerReminders = useMutation({
    mutationFn: () => apiJson<{ enviados?: Record<string, unknown> }>('/lembretes/executar-agora', { method: 'POST' }),
    onSuccess: () => toast.success('Rotina de lembretes executada com sucesso.'),
    onError: (err) => toast.error(err),
  });

  const openEditUser = (u: AdminUser) => {
    setEditUser(u);
    setEditUserForm({ nome: u.nome, email: u.email, role: u.role, motivo: '' });
  };

  const ov = overviewQuery.data;

  return (
    <div>
      <PageHeader
        eyebrow="Sistema"
        title="Administração"
        description="Gestão de usuários, pedidos de acesso, trilha de auditoria e saúde operacional do portal."
      />

      {/* Rail lateral persistente (restaurando a arquitetura original do admin.css com responsividade real!) */}
      <div className="grid grid-cols-1 lg:grid-cols-[220px_minmax(0,1fr)] gap-6 items-start">
        <nav aria-label="Módulos administrativos" className="flex lg:flex-col gap-1 overflow-x-auto pb-1 lg:pb-0 lg:sticky lg:top-20">
          {ADMIN_MODULES.map((m) => {
            const Icon = m.icon;
            const active = activeMod === m.id;
            const pendingReqs = m.id === 'usuarios' ? requestsQuery.data?.length || 0 : 0;
            return (
              <button
                key={m.id}
                type="button"
                onClick={() => navigate(`/admin/${m.id}`)}
                className={cn(
                  'inline-flex lg:flex items-center gap-2.5 h-9 px-3 rounded-lg text-[0.84375rem] font-medium whitespace-nowrap cursor-pointer transition-colors',
                  active
                    ? 'bg-primary text-primary-fg'
                    : 'text-fg-secondary hover:bg-subtle hover:text-fg'
                )}
              >
                <Icon className="h-4 w-4 shrink-0" />
                <span className="flex-1 text-left">{m.label}</span>
                {pendingReqs > 0 && (
                  <span className={cn('font-mono text-[0.75rem]', active ? 'text-primary-fg' : 'text-signal-text')}>
                    {pendingReqs}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        <div className="min-w-0 space-y-6">
          {/* 1. VISÃO GERAL */}
          {activeMod === 'resumo' && (
            overviewQuery.isLoading ? (
              <p className="text-fg-muted py-6">Carregando visão geral…</p>
            ) : overviewQuery.error || !ov ? (
              <ErrorState onRetry={() => overviewQuery.refetch()} />
            ) : (
              <div className="space-y-6">
                <KpiStrip
                  items={[
                    { label: 'Usuários ativos', value: ov.usuarios?.ativos ?? 0, onClick: () => navigate('/admin/usuarios') },
                    {
                      label: 'Pedidos pendentes',
                      value: ov.usuarios?.pedidos_pendentes ?? 0,
                      tone: (ov.usuarios?.pedidos_pendentes || 0) > 0 ? 'warning' : 'default',
                      onClick: () => navigate('/admin/usuarios'),
                    },
                    {
                      label: 'Admins sem 2FA',
                      value: ov.usuarios?.admins_sem_2fa ?? 0,
                      tone: (ov.usuarios?.admins_sem_2fa || 0) > 0 ? 'danger' : 'success',
                    },
                    { label: 'Bloqueados', value: ov.usuarios?.bloqueados ?? 0 },
                  ]}
                />

                <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                  <div className="rounded-xl border border-border bg-surface p-5 space-y-3">
                    <h3 className="text-[0.9375rem] font-semibold text-fg">Saúde dos serviços</h3>
                    <dl className="divide-y divide-border-soft text-[0.84375rem]">
                      {[
                        ['API FastAPI', ov.saude?.api],
                        ['Banco PostgreSQL', ov.saude?.banco],
                        ['Serviço de E-mail', ov.saude?.integracoes?.email],
                        ['Armazenamento (Storage)', ov.saude?.integracoes?.storage],
                        ['Integração RSpace', ov.saude?.integracoes?.rspace],
                        ['IA (Google Gemini)', ov.saude?.integracoes?.ia],
                      ].map(([label, val]) => (
                        <div key={String(label)} className="py-2 flex items-center justify-between">
                          <dt className="text-fg-secondary">{label}</dt>
                          <dd>
                            <Badge tone={val === true || val === 'ok' || val === 'ativo' ? 'success' : 'warning'}>
                              {typeof val === 'boolean' ? (val ? 'Configurado' : 'Pendente') : String(val || '—')}
                            </Badge>
                          </dd>
                        </div>
                      ))}
                    </dl>
                  </div>

                  <div className="rounded-xl border border-border bg-surface p-5 space-y-3">
                    <div className="flex items-center justify-between">
                      <h3 className="text-[0.9375rem] font-semibold text-fg">Eventos recentes</h3>
                      <Button variant="link" size="sm" onClick={() => navigate('/admin/auditoria')}>
                        Ver auditoria
                      </Button>
                    </div>
                    <ul className="divide-y divide-border-soft text-[0.8125rem]">
                      {(ov.eventos_recentes || []).slice(0, 6).map((ev: AnyRec) => (
                        <li key={ev.id} className="py-2 flex items-center justify-between gap-2">
                          <span className="truncate text-fg">
                            <strong className="font-mono">{ev.action}</strong> · {ev.table_name} #{ev.record_id}
                          </span>
                          <span className="font-mono text-[0.72rem] text-fg-muted shrink-0">
                            {formatDate(ev.timestamp, true)}
                          </span>
                        </li>
                      ))}
                    </ul>
                  </div>
                </div>
              </div>
            )
          )}

          {/* 2. USUÁRIOS & PEDIDOS */}
          {activeMod === 'usuarios' && (
            <div className="space-y-6">
              {(requestsQuery.data || []).length > 0 && (
                <div className="rounded-xl border border-warning-border bg-warning-bg/40 p-4 space-y-3">
                  <h3 className="text-[0.9375rem] font-semibold text-fg">
                    Pedidos de cadastro pendentes ({requestsQuery.data?.length})
                  </h3>
                  <div className="divide-y divide-warning-border/60">
                    {(requestsQuery.data || []).map((req) => (
                      <div key={req.id} className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                        <div>
                          <p className="font-semibold text-fg">{req.nome}</p>
                          <p className="text-[0.8125rem] text-fg-muted">{req.email}</p>
                        </div>
                        <div className="flex flex-wrap items-center gap-2">
                          <Select
                            aria-label={`Perfil para ${req.nome}`}
                            value={approvalRoles[req.id] || req.requested_role || 'pesquisador'}
                            onChange={(e) => setApprovalRoles((p) => ({ ...p, [req.id]: e.target.value as UserRole }))}
                            className="w-36"
                          >
                            <option value="pesquisador">Pesquisador</option>
                            <option value="tecnico">Técnico</option>
                            <option value="coordenador">Coordenador</option>
                            <option value="admin">Admin</option>
                          </Select>
                          <Button
                            variant="success"
                            size="sm"
                            onClick={() =>
                              runStepUpAction(
                                `Aprovar ${req.nome}`,
                                'Confirme sua identidade para criar esta conta.',
                                (token) =>
                                  apiJson(`/aprovar-registro/${req.id}`, {
                                    method: 'POST',
                                    stepUpToken: token,
                                    body: { role_atribuida: approvalRoles[req.id] || req.requested_role || 'pesquisador' },
                                  }),
                                'Cadastro aprovado! Link de confirmação enviado.'
                              )
                            }
                          >
                            <Check className="h-3.5 w-3.5" /> Aprovar
                          </Button>
                          <Button
                            variant="danger-outline"
                            size="sm"
                            onClick={() =>
                              runStepUpAction(
                                `Rejeitar ${req.nome}`,
                                'Confirme sua identidade para rejeitar este pedido.',
                                (token) => apiJson(`/rejeitar-registro/${req.id}`, { method: 'POST', stepUpToken: token }),
                                'Pedido rejeitado.'
                              )
                            }
                          >
                            <X className="h-3.5 w-3.5" /> Rejeitar
                          </Button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Toolbar estável (nunca desmonta o SearchInput ao digitar!) */}
              <div className="flex flex-col sm:flex-row gap-2">
                <SearchInput
                  value={userSearch}
                  onChange={(e) => {
                    setUserSearch(e.target.value);
                    setUserPage(1);
                  }}
                  onClear={() => setUserSearch('')}
                  placeholder="Buscar por nome ou e-mail…"
                  className="flex-1"
                />
                <Select value={userRole} onChange={(e) => { setUserRole(e.target.value); setUserPage(1); }} className="sm:w-40">
                  <option value="todos">Todos perfis</option>
                  <option value="pesquisador">Pesquisador</option>
                  <option value="tecnico">Técnico</option>
                  <option value="coordenador">Coordenador</option>
                  <option value="admin">Admin</option>
                </Select>
                <Select value={userStatus} onChange={(e) => { setUserStatus(e.target.value); setUserPage(1); }} className="sm:w-36">
                  <option value="todos">Todos status</option>
                  <option value="ativo">Ativos</option>
                  <option value="bloqueado">Bloqueados</option>
                </Select>
              </div>

              <AdaptiveTable
                data={usersQuery.data?.items || []}
                rowKey={(u) => u.id}
                loading={usersQuery.isLoading}
                error={usersQuery.error}
                onRetry={() => usersQuery.refetch()}
                columns={[
                  {
                    key: 'nome',
                    header: 'Usuário',
                    render: (u) => (
                      <div className="min-w-0">
                        <Avatar name={u.nome} showName strong />
                        <p className="text-[0.78125rem] text-fg-muted pl-8 truncate">{u.email}</p>
                      </div>
                    ),
                  },
                  { key: 'role', header: 'Perfil', render: (u) => <span className="capitalize text-fg-secondary">{u.role}</span> },
                  {
                    key: 'status',
                    header: 'Conta',
                    render: (u) => (
                      <div className="flex flex-wrap gap-2">
                        <Badge tone={u.is_active ? 'success' : 'danger'}>{u.is_active ? 'Ativa' : 'Bloqueada'}</Badge>
                        {u.is_2fa_enabled && <Badge tone="info">2FA</Badge>}
                      </div>
                    ),
                  },
                  {
                    key: 'acoes',
                    header: 'Ações',
                    align: 'right',
                    render: (u) => (
                      <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                          <Button variant="ghost" size="icon" aria-label={`Ações para ${u.nome}`}>
                            <MoreHorizontal className="h-4 w-4" />
                          </Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent>
                          <DropdownMenuItem onSelect={() => openEditUser(u)}>
                            <Pencil className="h-4 w-4" /> Editar dados / perfil
                          </DropdownMenuItem>
                          <DropdownMenuItem
                            onSelect={() =>
                              runStepUpAction(
                                `Redefinir senha de ${u.nome}`,
                                'Será gerada uma senha temporária de uso único.',
                                async (token) => {
                                  const res = await apiJson<{ senha_temporaria: string }>(`/admin/usuarios/${u.id}/resetar-senha`, {
                                    method: 'POST',
                                    stepUpToken: token,
                                  });
                                  setTempPassModal({ nome: u.nome, senha: res.senha_temporaria });
                                },
                                'Senha temporária gerada.'
                              )
                            }
                          >
                            <KeyRound className="h-4 w-4" /> Gerar nova senha
                          </DropdownMenuItem>
                          {u.is_2fa_enabled && (
                            <DropdownMenuItem
                              onSelect={() =>
                                runStepUpAction(
                                  `Resetar 2FA de ${u.nome}`,
                                  'O usuário precisará configurar o Autenticador novamente.',
                                  (token) => apiJson(`/admin/usuarios/${u.id}/resetar-2fa`, { method: 'POST', stepUpToken: token }),
                                  '2FA resetado.'
                                )
                              }
                            >
                              <RotateCcw className="h-4 w-4" /> Resetar 2FA
                            </DropdownMenuItem>
                          )}
                          <DropdownMenuItem
                            onSelect={() =>
                              runStepUpAction(
                                `Revogar sessões de ${u.nome}`,
                                'Encerra todas as sessões ativas deste usuário.',
                                (token) => apiJson(`/admin/usuarios/${u.id}/revogar-sessoes`, { method: 'POST', stepUpToken: token }),
                                'Sessões revogadas.'
                              )
                            }
                          >
                            <LogOut className="h-4 w-4" /> Revogar sessões
                          </DropdownMenuItem>
                          <DropdownMenuSeparator />
                          {u.is_active ? (
                            <DropdownMenuItem
                              danger
                              onSelect={() =>
                                runStepUpAction(
                                  `Bloquear ${u.nome}`,
                                  'A conta será desativada mantendo o histórico científico.',
                                  (token) => apiJson(`/admin/usuarios/${u.id}`, { method: 'DELETE', stepUpToken: token }),
                                  'Conta bloqueada.'
                                )
                              }
                            >
                              <UserX className="h-4 w-4" /> Bloquear conta
                            </DropdownMenuItem>
                          ) : (
                            <DropdownMenuItem
                              onSelect={() =>
                                runStepUpAction(
                                  `Reativar ${u.nome}`,
                                  'Restaurar o acesso desta conta ao portal.',
                                  (token) => apiJson(`/admin/usuarios/${u.id}/reativar`, { method: 'POST', stepUpToken: token }),
                                  'Conta reativada.'
                                )
                              }
                            >
                              <UserCheck className="h-4 w-4" /> Reativar conta
                            </DropdownMenuItem>
                          )}
                        </DropdownMenuContent>
                      </DropdownMenu>
                    ),
                  },
                ]}
                renderMobileCard={(u) => (
                  <div className="space-y-2">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="font-semibold text-fg">{u.nome}</p>
                        <p className="text-[0.78125rem] text-fg-muted">{u.email}</p>
                      </div>
                      <Badge tone={u.is_active ? 'success' : 'danger'}>{u.is_active ? 'Ativa' : 'Bloqueada'}</Badge>
                    </div>
                    <div className="flex items-center justify-between text-[0.8125rem]">
                      <span className="capitalize text-fg-secondary">{u.role}{u.is_2fa_enabled ? ' · 2FA' : ''}</span>
                      <Button variant="secondary" size="sm" onClick={() => openEditUser(u)}>Editar</Button>
                    </div>
                  </div>
                )}
              />

              {(usersQuery.data?.pages || 1) > 1 && (
                <div className="flex items-center justify-between font-mono text-[0.78125rem] text-fg-muted">
                  <span>Página {userPage} de {usersQuery.data?.pages} ({usersQuery.data?.total} usuários)</span>
                  <div className="flex gap-2">
                    <Button variant="secondary" size="sm" disabled={userPage <= 1} onClick={() => setUserPage((p) => p - 1)}>Anterior</Button>
                    <Button variant="secondary" size="sm" disabled={userPage >= (usersQuery.data?.pages || 1)} onClick={() => setUserPage((p) => p + 1)}>Próxima</Button>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* 3. AUDITORIA (zero listener leaks + diff visual Antes → Depois!) */}
          {activeMod === 'auditoria' && (
            <div className="space-y-4">
              <div className="flex flex-col sm:flex-row gap-2">
                <SearchInput
                  value={auditSearch}
                  onChange={(e) => { setAuditSearch(e.target.value); setAuditPage(1); }}
                  onClear={() => setAuditSearch('')}
                  placeholder="Buscar por autor, tabela ou ID…"
                  className="flex-1"
                />
                <Select value={auditAction} onChange={(e) => { setAuditAction(e.target.value); setAuditPage(1); }} className="sm:w-44">
                  <option value="todos">Todas ações</option>
                  <option value="CREATE">Criação</option>
                  <option value="UPDATE">Alteração</option>
                  <option value="DELETE">Exclusão</option>
                </Select>
              </div>

              <AdaptiveTable
                data={auditQuery.data?.items || []}
                rowKey={(l) => l.id}
                loading={auditQuery.isLoading}
                error={auditQuery.error}
                onRetry={() => auditQuery.refetch()}
                onRowClick={(l) => setDiffLog(l)}
                columns={[
                  { key: 'quando', header: 'Data', render: (l) => <span className="font-mono text-[0.78125rem] text-fg-muted">{formatDate(l.timestamp, true)}</span> },
                  { key: 'autor', header: 'Autor', render: (l) => <span className="text-fg">{l.admin_name || `#${l.admin_id}`}</span> },
                  {
                    key: 'acao',
                    header: 'Ação',
                    render: (l) => (
                      <Badge tone={l.action === 'DELETE' ? 'danger' : l.action === 'CREATE' ? 'success' : 'info'}>
                        {l.action}
                      </Badge>
                    ),
                  },
                  { key: 'alvo', header: 'Registro', render: (l) => <span className="font-mono text-[0.8125rem]">{l.table_name} #{l.record_id}</span> },
                  {
                    key: 'ver',
                    header: '',
                    align: 'right',
                    render: (l) => (
                      <Button variant="ghost" size="sm" onClick={(e) => { e.stopPropagation(); setDiffLog(l); }}>
                        Ver diff
                      </Button>
                    ),
                  },
                ]}
                renderMobileCard={(l) => (
                  <div className="space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <Badge tone={l.action === 'DELETE' ? 'danger' : l.action === 'CREATE' ? 'success' : 'info'}>{l.action}</Badge>
                      <span className="font-mono text-[0.72rem] text-fg-muted">{formatDate(l.timestamp, true)}</span>
                    </div>
                    <p className="font-mono text-[0.8125rem] text-fg">{l.table_name} #{l.record_id}</p>
                    <p className="text-[0.78125rem] text-fg-muted">{l.admin_name || `ID ${l.admin_id}`}</p>
                  </div>
                )}
              />

              {(auditQuery.data?.pages || 1) > 1 && (
                <div className="flex items-center justify-between font-mono text-[0.78125rem] text-fg-muted">
                  <span>Página {auditPage} de {auditQuery.data?.pages}</span>
                  <div className="flex gap-2">
                    <Button variant="secondary" size="sm" disabled={auditPage <= 1} onClick={() => setAuditPage((p) => p - 1)}>Anterior</Button>
                    <Button variant="secondary" size="sm" disabled={auditPage >= (auditQuery.data?.pages || 1)} onClick={() => setAuditPage((p) => p + 1)}>Próxima</Button>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* 4. SEGURANÇA & ROTINAS */}
          {activeMod === 'seguranca' && (
            <div className="space-y-4">
              <div className="rounded-xl border border-border bg-surface p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                  <h3 className="text-[0.9375rem] font-semibold text-fg">Disparo manual de lembretes por e-mail</h3>
                  <p className="text-[0.84375rem] text-fg-muted mt-0.5">
                    Envia alertas para tarefas atrasadas/vencendo em 48h e relatos de PTA pendentes (respeitando o limite diário).
                  </p>
                </div>
                <Button
                  variant="primary"
                  loading={triggerReminders.isPending}
                  onClick={async () => {
                    const ok = await confirm({
                      title: 'Disparar lembretes agora?',
                      message: 'A rotina enviará e-mails para todos os usuários com pendências elegíveis hoje.',
                      confirmText: 'Executar rotina',
                    });
                    if (ok) triggerReminders.mutate();
                  }}
                >
                  <Bell className="h-4 w-4" />
                  Executar lembretes
                </Button>
              </div>
              <NoteBox tone="info">
                <div className="flex items-start gap-2.5">
                  <ShieldAlert className="h-4 w-4 text-info shrink-0 mt-0.5" />
                  <span>
                    Ações administrativas críticas exigem confirmação adicional de identidade (<strong>step-up auth</strong>) e ficam registradas na trilha de auditoria.
                  </span>
                </div>
              </NoteBox>
            </div>
          )}
        </div>
      </div>

      {/* Modal Editar Usuário (tipado — aposenta openDeepView!) */}
      <Modal
        open={Boolean(editUser)}
        onOpenChange={(o) => !o && setEditUser(null)}
        title={`Editar usuário · ${editUser?.nome || ''}`}
        size="sm"
        footer={
          <>
            <Button variant="secondary" onClick={() => setEditUser(null)}>Cancelar</Button>
            <Button
              variant="primary"
              onClick={() => {
                if (!editUser) return;
                runStepUpAction(
                  `Atualizar ${editUser.nome}`,
                  'Confirme sua identidade para salvar as alterações da conta.',
                  async (token) => {
                    await apiJson(`/admin/usuarios/${editUser.id}`, {
                      method: 'PUT',
                      stepUpToken: token,
                      body: {
                        nome: editUserForm.nome.trim(),
                        email: editUserForm.email.trim(),
                        role: editUserForm.role,
                        motivo: editUserForm.motivo.trim() || undefined,
                      },
                    });
                    setEditUser(null);
                  },
                  'Usuário atualizado.'
                );
              }}
            >
              Salvar alterações
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          <Field label="Nome completo">
            <Input value={editUserForm.nome} onChange={(e) => setEditUserForm((f) => ({ ...f, nome: e.target.value }))} />
          </Field>
          <Field label="E-mail">
            <Input type="email" value={editUserForm.email} onChange={(e) => setEditUserForm((f) => ({ ...f, email: e.target.value }))} />
          </Field>
          <Field label="Perfil de acesso">
            <Select value={editUserForm.role} onChange={(e) => setEditUserForm((f) => ({ ...f, role: e.target.value as UserRole }))}>
              <option value="pesquisador">Pesquisador</option>
              <option value="tecnico">Técnico</option>
              <option value="coordenador">Coordenador</option>
              <option value="admin">Administrador</option>
            </Select>
          </Field>
          <Field label="Motivo da alteração (auditoria)">
            <Input value={editUserForm.motivo} onChange={(e) => setEditUserForm((f) => ({ ...f, motivo: e.target.value }))} />
          </Field>
        </div>
      </Modal>

      {/* Modal Senha Temporária */}
      <Modal open={Boolean(tempPassModal)} onOpenChange={(o) => !o && setTempPassModal(null)} title="Senha temporária gerada" size="sm">
        {tempPassModal && (
          <div className="space-y-4">
            <p className="text-[0.875rem] text-fg-secondary">
              Envie esta senha temporária para <strong>{tempPassModal.nome}</strong>. O portal exigirá a troca no próximo login.
            </p>
            <div className="flex items-center gap-2">
              <code className="flex-1 rounded-lg border border-border bg-inset px-3 py-2.5 text-center font-mono text-[0.9375rem] select-all">
                {tempPassModal.senha}
              </code>
              <Button
                variant="secondary"
                size="icon"
                aria-label="Copiar senha"
                onClick={() => {
                  navigator.clipboard?.writeText(tempPassModal.senha).catch(() => {});
                  toast.success('Senha copiada.');
                }}
              >
                <Copy className="h-4 w-4" />
              </Button>
            </div>
          </div>
        )}
      </Modal>

      {/* Modal Diff Visual de Auditoria (Antes → Depois!) */}
      <Modal
        open={Boolean(diffLog)}
        onOpenChange={(o) => !o && setDiffLog(null)}
        eyebrow={diffLog ? `${diffLog.action} · ${diffLog.table_name} #${diffLog.record_id}` : 'auditoria'}
        title="Detalhes do evento"
        size="lg"
      >
        {diffLog && (
          <div className="space-y-4 text-[0.84375rem]">
            <p className="font-mono text-[0.78125rem] text-fg-muted">
              Autor: {diffLog.admin_name || `#${diffLog.admin_id}`} · {formatDate(diffLog.timestamp, true)}
              {diffLog.ip_address ? ` · IP ${diffLog.ip_address}` : ''}
            </p>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <p className="text-[0.78125rem] font-semibold text-danger">Antes</p>
                <pre className="max-h-72 overflow-auto rounded-lg border border-danger-border bg-danger-bg/30 p-3 font-mono text-[0.75rem] whitespace-pre-wrap break-all">
                  {diffLog.old_data ? JSON.stringify(diffLog.old_data, null, 2) : '—'}
                </pre>
              </div>
              <div className="space-y-1.5">
                <p className="text-[0.78125rem] font-semibold text-success">Depois</p>
                <pre className="max-h-72 overflow-auto rounded-lg border border-success-border bg-success-bg/30 p-3 font-mono text-[0.75rem] whitespace-pre-wrap break-all">
                  {diffLog.new_data ? JSON.stringify(diffLog.new_data, null, 2) : '—'}
                </pre>
              </div>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
