import * as React from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { QRCodeSVG } from 'qrcode.react';
import { Copy, Download, ShieldCheck, KeyRound } from 'lucide-react';
import {
  apiFetch,
  apiJson,
  clearStoredSession,
  getStoredUser,
  registerAuthHandlers,
  setStoredSession,
} from '@/lib/api';
import { readableApiError } from '@/lib/format';
import { Button, Field, Input, Modal, NoteBox, PasswordInput, useToast } from '@/components/ui';
import type { AuthUser } from '@/types/api';

interface AuthContextValue {
  user: AuthUser | null;
  isGuest: boolean;
  isManager: boolean;
  isCoordinator: boolean;
  isAdmin: boolean;
  setSession: (user: AuthUser, csrfToken?: string) => void;
  updateUser: (patch: Partial<AuthUser>) => void;
  logout: () => Promise<void>;
  openSetup2FA: () => void;
}

const AuthContext = React.createContext<AuthContextValue | null>(null);

interface StepUpRequest {
  title: string;
  message: string;
  resolve: (token: string | null) => void;
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const queryClient = useQueryClient();
  const toast = useToast();

  const [user, setUser] = React.useState<AuthUser | null>(getStoredUser);

  // 1) Reautenticação silenciosa em 401 (preserva formulários abertos!)
  const reauthPromiseRef = React.useRef<Promise<boolean> | null>(null);
  const reauthResolveRef = React.useRef<((ok: boolean) => void) | null>(null);
  const [reauthOpen, setReauthOpen] = React.useState(false);
  const [reauthPass, setReauthPass] = React.useState('');
  const [reauthPreAuth, setReauthPreAuth] = React.useState('');
  const [reauth2fa, setReauth2fa] = React.useState('');
  const [reauthBusy, setReauthBusy] = React.useState(false);
  const [reauthErr, setReauthErr] = React.useState<string | null>(null);

  // 2) Step-Up admin modal (X-Step-Up-Token)
  const [stepUpReq, setStepUpReq] = React.useState<StepUpRequest | null>(null);
  const [stepUpSecret, setStepUpSecret] = React.useState('');
  const [stepUpBusy, setStepUpBusy] = React.useState(false);
  const [stepUpErr, setStepUpErr] = React.useState<string | null>(null);

  // 3) Setup 2FA com QR Code real + download de códigos de backup
  const [setup2faOpen, setSetup2faOpen] = React.useState(false);
  const [setup2faLoading, setSetup2faLoading] = React.useState(false);
  const [setup2faData, setSetup2faData] = React.useState<{ secret: string; qr_uri: string } | null>(null);
  const [setup2faCode, setSetup2faCode] = React.useState('');
  const [setup2faBackup, setSetup2faBackup] = React.useState<string[] | null>(null);
  const [setup2faErr, setSetup2faErr] = React.useState<string | null>(null);

  // 4) Troca obrigatória de senha (após reset administrativo)
  const [pwCurrent, setPwCurrent] = React.useState('');
  const [pwNew, setPwNew] = React.useState('');
  const [pwConfirm, setPwConfirm] = React.useState('');
  const [pwBusy, setPwBusy] = React.useState(false);
  const [pwErr, setPwErr] = React.useState<string | null>(null);

  const setSession = React.useCallback((nextUser: AuthUser, csrfToken?: string) => {
    setStoredSession(nextUser, csrfToken);
    setUser(nextUser);
  }, []);

  const updateUser = React.useCallback((patch: Partial<AuthUser>) => {
    setUser((prev) => {
      if (!prev) return prev;
      const merged = { ...prev, ...patch };
      setStoredSession(merged);
      return merged;
    });
  }, []);

  const logout = React.useCallback(async () => {
    try {
      await apiFetch('/logout', { method: 'POST', skipAuth: true });
    } catch {
      // mesmo offline, limpa a sessão local
    } finally {
      clearStoredSession();
      setUser(null);
      queryClient.clear();
    }
  }, [queryClient]);

  // Registra hooks globais no cliente HTTP (api.ts)
  React.useEffect(() => {
    registerAuthHandlers({
      onReauth: () => {
        const current = getStoredUser();
        if (!current || current.is_guest || current.role === 'guest') {
          clearStoredSession();
          setUser(null);
          queryClient.clear();
          return Promise.resolve(false);
        }
        if (reauthPromiseRef.current) return reauthPromiseRef.current;

        const p = new Promise<boolean>((resolve) => {
          reauthResolveRef.current = resolve;
          setReauthPass('');
          setReauthPreAuth('');
          setReauth2fa('');
          setReauthErr(null);
          setReauthOpen(true);
        });
        reauthPromiseRef.current = p;
        return p;
      },
      onStepUp: (opts) =>
        new Promise<string | null>((resolve) => {
          setStepUpSecret('');
          setStepUpErr(null);
          setStepUpReq({
            title: opts.title || 'Confirmação de segurança',
            message:
              opts.message ||
              'Reconfirme sua identidade antes de executar esta ação administrativa.',
            resolve,
          });
        }),
    });
  }, [queryClient]);

  const finishReauth = (ok: boolean) => {
    setReauthOpen(false);
    const resolve = reauthResolveRef.current;
    reauthResolveRef.current = null;
    reauthPromiseRef.current = null;
    if (!ok) {
      clearStoredSession();
      setUser(null);
      queryClient.clear();
    }
    resolve?.(ok);
  };

  const submitReauth = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return finishReauth(false);
    setReauthErr(null);
    setReauthBusy(true);
    try {
      if (reauthPreAuth) {
        const res = await apiFetch('/login/2fa', {
          method: 'POST',
          body: { pre_auth_token: reauthPreAuth, codigo: reauth2fa.trim() },
          skipAuth: true,
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          setReauthErr(readableApiError(data.detail || 'Código inválido.'));
          return;
        }
        setSession(data.user as AuthUser, data.csrf_token);
        toast.success('Sessão renovada com sucesso.');
        finishReauth(true);
        return;
      }

      const form = new URLSearchParams();
      form.append('username', user.email);
      form.append('password', reauthPass);
      const res = await apiFetch('/login', { method: 'POST', body: form, skipAuth: true });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setReauthErr(readableApiError(data.detail || 'Senha incorreta.'));
        return;
      }
      if (data.requires_2fa) {
        setReauthPreAuth(data.pre_auth_token);
        return;
      }
      setSession(data.user as AuthUser, data.csrf_token);
      toast.success('Sessão renovada com sucesso.');
      finishReauth(true);
    } catch (err) {
      setReauthErr(readableApiError(err));
    } finally {
      setReauthBusy(false);
    }
  };

  const closeStepUp = (token: string | null) => {
    const req = stepUpReq;
    setStepUpReq(null);
    setStepUpSecret('');
    setStepUpErr(null);
    req?.resolve(token);
  };

  const submitStepUp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!stepUpReq || !user) return;
    setStepUpErr(null);
    setStepUpBusy(true);
    try {
      const payload = user.is_2fa_enabled
        ? { codigo_2fa: stepUpSecret.trim() }
        : { senha: stepUpSecret };
      const data = await apiJson<{ step_up_token: string }>('/admin/confirmar-acao', {
        method: 'POST',
        body: payload,
      });
      closeStepUp(data.step_up_token);
    } catch (err) {
      setStepUpErr(readableApiError(err));
    } finally {
      setStepUpBusy(false);
    }
  };

  const openSetup2FA = React.useCallback(async () => {
    setSetup2faOpen(true);
    setSetup2faErr(null);
    setSetup2faCode('');
    setSetup2faBackup(null);
    setSetup2faData(null);
    setSetup2faLoading(true);
    try {
      const data = await apiJson<{ secret: string; qr_uri: string }>('/2fa/setup');
      setSetup2faData(data);
    } catch (err) {
      setSetup2faErr(readableApiError(err));
    } finally {
      setSetup2faLoading(false);
    }
  }, []);

  const confirmSetup2FA = async (e: React.FormEvent) => {
    e.preventDefault();
    setSetup2faErr(null);
    setSetup2faLoading(true);
    try {
      const data = await apiJson<{ codigos_backup: string[] }>('/2fa/confirmar', {
        method: 'POST',
        body: { codigo: setup2faCode.trim() },
      });
      setSetup2faBackup(data.codigos_backup || []);
      updateUser({ is_2fa_enabled: true });
      toast.success('Autenticação em 2 etapas ativada!');
    } catch (err) {
      setSetup2faErr(readableApiError(err));
    } finally {
      setSetup2faLoading(false);
    }
  };

  const downloadBackupCodes = () => {
    if (!setup2faBackup?.length) return;
    const text = [
      'SGCI LEQM Hub — Códigos de recuperação 2FA',
      `Conta: ${user?.email || ''}`,
      'Guarde estes códigos em local seguro. Cada código só pode ser usado uma vez.',
      '',
      ...setup2faBackup,
      '',
    ].join('\n');
    const blob = new Blob([text], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'sgci-codigos-backup-2fa.txt';
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  const submitForcedPasswordChange = async (e: React.FormEvent) => {
    e.preventDefault();
    setPwErr(null);
    if (pwNew.length < 8) {
      setPwErr('A nova senha deve ter no mínimo 8 caracteres.');
      return;
    }
    if (pwNew !== pwConfirm) {
      setPwErr('A confirmação não confere com a nova senha.');
      return;
    }
    setPwBusy(true);
    try {
      await apiJson('/trocar-senha', {
        method: 'POST',
        body: { senha_atual: pwCurrent, nova_senha: pwNew },
      });
      updateUser({ must_change_password: false });
      setPwCurrent('');
      setPwNew('');
      setPwConfirm('');
      toast.success('Senha atualizada com sucesso!');
    } catch (err) {
      setPwErr(readableApiError(err));
    } finally {
      setPwBusy(false);
    }
  };

  const role = user?.role;
  const isGuest = Boolean(user && (user.is_guest || role === 'guest'));
  const isAdmin = role === 'admin';
  const isCoordinator = role === 'coordenador' || isAdmin;
  const isManager = role === 'tecnico' || isCoordinator;

  const value = React.useMemo<AuthContextValue>(
    () => ({
      user,
      isGuest,
      isManager,
      isCoordinator,
      isAdmin,
      setSession,
      updateUser,
      logout,
      openSetup2FA,
    }),
    [user, isGuest, isManager, isCoordinator, isAdmin, setSession, updateUser, logout, openSetup2FA]
  );

  return (
    <AuthContext.Provider value={value}>
      {children}

      {/* Modal 1: Reautenticação silenciosa em 401 */}
      <Modal
        open={reauthOpen}
        onOpenChange={(open) => {
          if (!open) finishReauth(false);
        }}
        title="Sua sessão expirou"
        description="Reconfirme seu acesso para continuar sem perder o que você estava editando."
        size="sm"
        footer={
          <>
            <Button variant="secondary" onClick={() => finishReauth(false)}>
              Sair da conta
            </Button>
            <Button variant="primary" loading={reauthBusy} form="reauth-form" type="submit">
              {reauthPreAuth ? 'Validar 2FA' : 'Renovar sessão'}
            </Button>
          </>
        }
      >
        <form id="reauth-form" onSubmit={submitReauth} className="space-y-4">
          {reauthErr && <NoteBox tone="danger">{reauthErr}</NoteBox>}
          {reauthPreAuth ? (
            <Field label="Código do autenticador" htmlFor="reauth-2fa" required>
              <Input
                id="reauth-2fa"
                inputMode="numeric"
                autoComplete="one-time-code"
                value={reauth2fa}
                onChange={(e) => setReauth2fa(e.target.value)}
                placeholder="000000"
                autoFocus
                required
              />
            </Field>
          ) : (
            <>
              <Field label="Conta">
                <Input value={user?.email || ''} disabled />
              </Field>
              <Field label="Senha" htmlFor="reauth-pass" required>
                <PasswordInput
                  id="reauth-pass"
                  autoComplete="current-password"
                  value={reauthPass}
                  onChange={(e) => setReauthPass(e.target.value)}
                  autoFocus
                  required
                />
              </Field>
            </>
          )}
        </form>
      </Modal>

      {/* Modal 2: Confirmação Step-Up administrativa */}
      <Modal
        open={Boolean(stepUpReq)}
        onOpenChange={(open) => {
          if (!open) closeStepUp(null);
        }}
        title={stepUpReq?.title || 'Confirmação de segurança'}
        description={stepUpReq?.message}
        size="sm"
        footer={
          <>
            <Button variant="secondary" onClick={() => closeStepUp(null)}>
              Cancelar
            </Button>
            <Button variant="primary" loading={stepUpBusy} form="stepup-form" type="submit">
              Confirmar identidade
            </Button>
          </>
        }
      >
        <form id="stepup-form" onSubmit={submitStepUp} className="space-y-4">
          {stepUpErr && <NoteBox tone="danger">{stepUpErr}</NoteBox>}
          {user?.is_2fa_enabled ? (
            <Field
              label="Código do aplicativo Autenticador (2FA)"
              htmlFor="stepup-input"
              required
            >
              <Input
                id="stepup-input"
                inputMode="numeric"
                autoComplete="one-time-code"
                value={stepUpSecret}
                onChange={(e) => setStepUpSecret(e.target.value)}
                placeholder="000000"
                autoFocus
                required
              />
            </Field>
          ) : (
            <Field label="Sua senha de administrador" htmlFor="stepup-input" required>
              <PasswordInput
                id="stepup-input"
                autoComplete="current-password"
                value={stepUpSecret}
                onChange={(e) => setStepUpSecret(e.target.value)}
                autoFocus
                required
              />
            </Field>
          )}
        </form>
      </Modal>

      {/* Modal 3: Configurar 2FA com QR Code + Códigos de backup */}
      <Modal
        open={setup2faOpen}
        onOpenChange={setSetup2faOpen}
        title="Autenticação em 2 etapas (2FA)"
        description="Proteja sua conta com Google Authenticator, Authy ou Microsoft Authenticator."
        size="sm"
        footer={
          setup2faBackup ? (
            <>
              <Button variant="secondary" onClick={downloadBackupCodes}>
                <Download className="h-4 w-4" />
                Baixar .txt
              </Button>
              <Button variant="primary" onClick={() => setSetup2faOpen(false)}>
                Concluir
              </Button>
            </>
          ) : setup2faData ? (
            <>
              <Button variant="secondary" onClick={() => setSetup2faOpen(false)}>
                Cancelar
              </Button>
              <Button variant="primary" loading={setup2faLoading} form="setup-2fa-form" type="submit">
                <ShieldCheck className="h-4 w-4" />
                Ativar 2FA
              </Button>
            </>
          ) : (
            <Button variant="secondary" onClick={() => setSetup2faOpen(false)}>
              Fechar
            </Button>
          )
        }
      >
        <div className="space-y-4">
          {setup2faErr && <NoteBox tone="danger">{setup2faErr}</NoteBox>}

          {setup2faBackup ? (
            <div className="space-y-3">
              <NoteBox tone="ok">
                2FA ativado! Salve estes códigos de emergência agora — eles não serão exibidos novamente.
              </NoteBox>
              <div className="grid grid-cols-1 gap-1.5 rounded-lg border border-border bg-inset p-3 font-mono text-[0.875rem] text-center">
                {setup2faBackup.map((code) => (
                  <div key={code} className="select-all py-0.5 text-fg">
                    {code}
                  </div>
                ))}
              </div>
              <Button
                variant="ghost"
                size="sm"
                className="w-full"
                onClick={() => {
                  navigator.clipboard?.writeText(setup2faBackup.join('\n'));
                  toast.success('Códigos copiados!');
                }}
              >
                <Copy className="h-3.5 w-3.5" />
                Copiar todos os códigos
              </Button>
            </div>
          ) : setup2faLoading && !setup2faData ? (
            <p className="text-[0.875rem] text-fg-muted py-4 text-center">
              Gerando chave secreta segura…
            </p>
          ) : setup2faData ? (
            <form id="setup-2fa-form" onSubmit={confirmSetup2FA} className="space-y-4">
              <div className="flex flex-col items-center gap-3 rounded-xl border border-border bg-white p-4">
                <QRCodeSVG value={setup2faData.qr_uri} size={184} level="M" />
                <div className="w-full text-center">
                  <p className="text-[0.75rem] text-[#5F6661]">Ou digite a chave manual:</p>
                  <code className="mt-1 inline-block rounded bg-[#F1F2EF] px-2.5 py-1 font-mono text-[0.8125rem] text-[#111412] select-all break-all">
                    {setup2faData.secret}
                  </code>
                </div>
              </div>
              <Field label="Digite o código de 6 dígitos gerado no app" htmlFor="setup-2fa-code" required>
                <Input
                  id="setup-2fa-code"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  placeholder="000000"
                  value={setup2faCode}
                  onChange={(e) => setSetup2faCode(e.target.value)}
                  required
                />
              </Field>
            </form>
          ) : null}
        </div>
      </Modal>

      {/* Modal 4: Troca obrigatória de senha (bloqueante) */}
      <Modal
        open={Boolean(user?.must_change_password)}
        onOpenChange={() => {
          // obrigatório: só fecha após trocar senha ou sair
        }}
        locked
        title="Defina uma nova senha"
        description="Sua senha foi redefinida por um administrador. Crie uma senha pessoal para continuar."
        size="sm"
        footer={
          <>
            <Button variant="secondary" onClick={logout}>
              Sair
            </Button>
            <Button variant="primary" loading={pwBusy} form="force-pw-form" type="submit">
              <KeyRound className="h-4 w-4" />
              Salvar nova senha
            </Button>
          </>
        }
      >
        <form id="force-pw-form" onSubmit={submitForcedPasswordChange} className="space-y-4">
          {pwErr && <NoteBox tone="danger">{pwErr}</NoteBox>}
          <Field label="Senha temporária atual" htmlFor="fpw-cur" required>
            <PasswordInput
              id="fpw-cur"
              autoComplete="current-password"
              value={pwCurrent}
              onChange={(e) => setPwCurrent(e.target.value)}
              required
            />
          </Field>
          <Field
            label="Nova senha"
            htmlFor="fpw-new"
            help="Mínimo 8 caracteres com letra maiúscula, minúscula, número e símbolo."
            required
          >
            <PasswordInput
              id="fpw-new"
              autoComplete="new-password"
              value={pwNew}
              onChange={(e) => setPwNew(e.target.value)}
              required
            />
          </Field>
          <Field label="Confirmar nova senha" htmlFor="fpw-conf" required>
            <PasswordInput
              id="fpw-conf"
              autoComplete="new-password"
              value={pwConfirm}
              onChange={(e) => setPwConfirm(e.target.value)}
              required
            />
          </Field>
        </form>
      </Modal>
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = React.useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth deve ser usado dentro de AuthProvider.');
  }
  return ctx;
}
