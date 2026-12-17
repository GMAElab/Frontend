import * as React from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { FlaskConical, Moon, Sun, CheckCircle2, AlertCircle } from 'lucide-react';
import { apiFetch, apiJson } from '@/lib/api';
import { readableApiError } from '@/lib/format';
import { useAuth } from '@/contexts/AuthContext';
import { useTheme } from '@/contexts/ThemeContext';
import { Button, Field, Input, NoteBox, PasswordInput } from '@/components/ui';
import type { AuthUser } from '@/types/api';

function AuthLayout({ children }: { children: React.ReactNode }) {
  const { theme, toggleTheme } = useTheme();
  return (
    <main className="min-h-dvh flex flex-col items-center justify-center bg-canvas px-4 py-10">
      <div className="fixed top-4 right-4 z-10">
        <Button
          variant="secondary"
          size="icon"
          onClick={toggleTheme}
          aria-label="Alternar tema claro/escuro"
          title="Alternar tema claro/escuro"
        >
          {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
        </Button>
      </div>

      <div className="w-full max-w-[430px] flex flex-col gap-5">
        <header className="flex items-center justify-center gap-2.5">
          <span className="inline-flex h-9 w-9 items-center justify-center rounded-lg bg-primary text-primary-fg">
            <FlaskConical className="h-[18px] w-[18px]" />
          </span>
          <div className="flex flex-col leading-tight">
            <span className="inline-flex items-center gap-1.5" translate="no">
              <strong className="text-[1rem] font-bold tracking-tight text-fg">SGCI</strong>
              <span className="text-[0.8125rem] font-medium text-fg-muted">GMAE</span>
            </span>
            <span className="text-[0.75rem] text-fg-muted">Laboratório GMAE / LEQM</span>
          </div>
        </header>

        <section className="rounded-xl border border-border bg-surface p-6 sm:p-8 shadow-[var(--shadow-float)]">
          {children}
        </section>
      </div>
    </main>
  );
}

type AuthView = 'login' | '2fa' | 'guest-request' | 'guest-verify' | 'forgot';

export function LoginPage() {
  const navigate = useNavigate();
  const { setSession } = useAuth();

  const [view, setView] = React.useState<AuthView>(() =>
    window.location.hash === '#convidado' ? 'guest-request' : 'login'
  );
  const [busy, setBusy] = React.useState(false);
  const [feedback, setFeedback] = React.useState<{ text: string; isError: boolean } | null>(null);

  // Login
  const [email, setEmail] = React.useState('');
  const [password, setPassword] = React.useState('');

  // 2FA
  const [preAuthToken, setPreAuthToken] = React.useState('');
  const [code2fa, setCode2fa] = React.useState('');

  // Guest
  const [guestName, setGuestName] = React.useState('');
  const [guestEmail, setGuestEmail] = React.useState('');
  const [guestOtp, setGuestOtp] = React.useState('');
  const [cooldown, setCooldown] = React.useState(0);

  // Forgot password
  const [resetEmail, setResetEmail] = React.useState('');
  const [resetPassword, setResetPassword] = React.useState('');
  const [reset2fa, setReset2fa] = React.useState('');
  const [resetBackup, setResetBackup] = React.useState('');

  React.useEffect(() => {
    if (cooldown <= 0) return;
    const t = window.setInterval(() => setCooldown((c) => Math.max(0, c - 1)), 1000);
    return () => window.clearInterval(t);
  }, [cooldown]);

  const switchMode = (next: AuthView) => {
    setFeedback(null);
    setView(next);
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    setBusy(true);
    try {
      const formData = new URLSearchParams();
      formData.append('username', email.trim());
      formData.append('password', password);
      const res = await apiFetch('/login', { method: 'POST', body: formData, skipAuth: true });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setFeedback({ text: readableApiError(data.detail || 'Credenciais inválidas.'), isError: true });
        return;
      }
      if (data.requires_2fa) {
        setPreAuthToken(data.pre_auth_token);
        switchMode('2fa');
        return;
      }
      setSession(data.user as AuthUser, data.csrf_token);
      navigate('/', { replace: true });
    } catch (err) {
      setFeedback({ text: readableApiError(err), isError: true });
    } finally {
      setBusy(false);
    }
  };

  const handleVerify2fa = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    setBusy(true);
    try {
      const res = await apiFetch('/login/2fa', {
        method: 'POST',
        body: { pre_auth_token: preAuthToken, codigo: code2fa.trim() },
        skipAuth: true,
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setFeedback({ text: readableApiError(data.detail || 'Código inválido ou expirado.'), isError: true });
        setCode2fa('');
        return;
      }
      setSession(data.user as AuthUser, data.csrf_token);
      navigate('/', { replace: true });
    } catch (err) {
      setFeedback({ text: readableApiError(err), isError: true });
    } finally {
      setBusy(false);
    }
  };

  const sendGuestOtp = async (nome: string, mail: string) => {
    setFeedback(null);
    setBusy(true);
    try {
      const data = await apiJson<{ mensagem?: string }>('/auth/guest/request-otp', {
        method: 'POST',
        body: { nome, email: mail },
        skipAuth: true,
      });
      setView('guest-verify');
      setGuestOtp('');
      setCooldown(60);
      setFeedback({ text: data.mensagem || 'Código enviado ao seu e-mail.', isError: false });
    } catch (err) {
      setFeedback({ text: readableApiError(err), isError: true });
    } finally {
      setBusy(false);
    }
  };

  const handleGuestRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    if (guestName.trim().length < 2) {
      setFeedback({ text: 'Informe seu nome completo.', isError: true });
      return;
    }
    await sendGuestOtp(guestName.trim(), guestEmail.trim());
  };

  const handleGuestVerify = async (e: React.FormEvent) => {
    e.preventDefault();
    const code = guestOtp.replace(/\D/g, '');
    if (code.length !== 6) {
      setFeedback({ text: 'Digite os 6 dígitos enviados ao seu e-mail.', isError: true });
      return;
    }
    setFeedback(null);
    setBusy(true);
    try {
      const res = await apiFetch('/auth/guest/verify-otp', {
        method: 'POST',
        body: { email: guestEmail.trim(), codigo: code },
        skipAuth: true,
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setFeedback({ text: readableApiError(data.detail || 'Código inválido ou expirado.'), isError: true });
        setGuestOtp('');
        return;
      }
      setSession(data.user as AuthUser, data.csrf_token);
      navigate('/equipamentos', { replace: true });
    } catch (err) {
      setFeedback({ text: readableApiError(err), isError: true });
    } finally {
      setBusy(false);
    }
  };

  const handleForgot = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reset2fa.trim() && !resetBackup.trim()) {
      setFeedback({ text: 'Informe o código do Autenticador ou um código de backup.', isError: true });
      return;
    }
    setFeedback(null);
    setBusy(true);
    try {
      await apiJson('/esqueci-senha/auto-recuperacao', {
        method: 'POST',
        body: {
          email: resetEmail.trim(),
          codigo_2fa: reset2fa.trim() || null,
          codigo_backup: resetBackup.trim() || null,
          nova_senha: resetPassword,
        },
        skipAuth: true,
      });
      setFeedback({ text: 'Senha redefinida com sucesso! Você já pode entrar.', isError: false });
      window.setTimeout(() => switchMode('login'), 1800);
    } catch (err) {
      setFeedback({ text: readableApiError(err), isError: true });
    } finally {
      setBusy(false);
    }
  };

  const showTabs = view === 'login' || view === 'guest-request' || view === 'guest-verify';

  return (
    <AuthLayout>
      {showTabs && (
        <nav aria-label="Modo de acesso" className="flex gap-5 -mt-2 mb-6 border-b border-border-soft">
          <button
            type="button"
            onClick={() => switchMode('login')}
            className={`h-10 -mb-px border-b-2 text-[0.84375rem] font-medium cursor-pointer transition-colors ${
              view === 'login'
                ? 'border-fg text-fg'
                : 'border-transparent text-fg-muted hover:text-fg'
            }`}
          >
            Entrar
          </button>
          <button
            type="button"
            onClick={() => switchMode('guest-request')}
            className={`h-10 -mb-px border-b-2 text-[0.84375rem] font-medium cursor-pointer transition-colors ${
              view === 'guest-request' || view === 'guest-verify'
                ? 'border-fg text-fg'
                : 'border-transparent text-fg-muted hover:text-fg'
            }`}
          >
            Convidado
          </button>
          <Link
            to="/registro"
            className="inline-flex items-center h-10 -mb-px border-b-2 border-transparent text-[0.84375rem] font-medium text-fg-muted hover:text-fg no-underline"
          >
            Solicitar acesso
          </Link>
        </nav>
      )}

      {view === 'login' && (
        <form onSubmit={handleLogin} className="space-y-4">
          <div>
            <h1 className="text-[1.375rem] font-semibold tracking-tight text-fg">Bem-vindo de volta</h1>
            <p className="mt-1 text-[0.875rem] text-fg-muted">
              Acesse o portal com o e-mail e a senha da sua conta no laboratório.
            </p>
          </div>

          <Field label="E-mail" htmlFor="login-email">
            <Input
              id="login-email"
              type="email"
              required
              autoComplete="username"
              placeholder="seu.email@instituicao.br"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </Field>

          <Field
            label="Senha"
            htmlFor="login-pass"
            labelRight={
              <button
                type="button"
                onClick={() => switchMode('forgot')}
                className="text-[0.78125rem] font-medium text-fg-secondary underline underline-offset-3 hover:text-fg cursor-pointer"
              >
                Esqueci a senha
              </button>
            }
          >
            <PasswordInput
              id="login-pass"
              required
              autoComplete="current-password"
              placeholder="••••••••"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          </Field>

          {feedback && (
            <NoteBox tone={feedback.isError ? 'danger' : 'ok'}>{feedback.text}</NoteBox>
          )}

          <Button type="submit" variant="primary" size="lg" loading={busy} className="w-full">
            Entrar no portal
          </Button>

          <p className="pt-4 border-t border-border-soft text-center text-[0.8125rem] text-fg-muted">
            Ainda sem acesso?{' '}
            <Link to="/registro" className="text-fg underline underline-offset-3">
              Criar conta
            </Link>{' '}
            ·{' '}
            <button
              type="button"
              onClick={() => switchMode('guest-request')}
              className="text-fg underline underline-offset-3 cursor-pointer"
            >
              Agendar como convidado
            </button>
          </p>
        </form>
      )}

      {view === '2fa' && (
        <form onSubmit={handleVerify2fa} className="space-y-4">
          <div>
            <p className="font-mono text-[0.75rem] text-fg-muted">Etapa 2 de 2</p>
            <h1 className="text-[1.375rem] font-semibold tracking-tight text-fg mt-0.5">
              Código de verificação
            </h1>
            <p className="mt-1 text-[0.875rem] text-fg-muted">
              Abra o aplicativo Autenticador e digite o código de 6 dígitos (ou um código de backup).
            </p>
          </div>

          <Field label="Código" htmlFor="code-2fa">
            <Input
              id="code-2fa"
              value={code2fa}
              onChange={(e) => setCode2fa(e.target.value)}
              maxLength={12}
              required
              autoComplete="one-time-code"
              placeholder="000000"
              className="font-mono text-center text-lg tracking-[0.35em]"
              autoFocus
            />
          </Field>

          {feedback && <NoteBox tone={feedback.isError ? 'danger' : 'ok'}>{feedback.text}</NoteBox>}

          <Button type="submit" variant="primary" size="lg" loading={busy} className="w-full">
            Validar código
          </Button>

          <p className="pt-4 border-t border-border-soft text-center text-[0.8125rem]">
            <button
              type="button"
              onClick={() => switchMode('login')}
              className="text-fg-muted hover:text-fg underline underline-offset-3 cursor-pointer"
            >
              Voltar ao login
            </button>
          </p>
        </form>
      )}

      {view === 'guest-request' && (
        <form onSubmit={handleGuestRequest} className="space-y-4">
          <div>
            <p className="font-mono text-[0.75rem] text-fg-muted">Acesso externo</p>
            <h1 className="text-[1.375rem] font-semibold tracking-tight text-fg mt-0.5">
              Entrar como convidado
            </h1>
            <p className="mt-1 text-[0.875rem] text-fg-muted">
              Consulte equipamentos, POPs e agende horários usando um código enviado ao seu e-mail.
            </p>
          </div>

          <Field label="Nome completo" htmlFor="guest-name">
            <Input
              id="guest-name"
              required
              minLength={2}
              maxLength={120}
              placeholder="Ex.: Maria Souza Lima"
              value={guestName}
              onChange={(e) => setGuestName(e.target.value)}
            />
          </Field>

          <Field
            label="E-mail"
            htmlFor="guest-email"
            help="Enviaremos um código de 6 dígitos para confirmar sua identidade e permitir remarcar suas reservas."
          >
            <Input
              id="guest-email"
              type="email"
              required
              placeholder="seu.email@instituicao.br"
              value={guestEmail}
              onChange={(e) => setGuestEmail(e.target.value)}
            />
          </Field>

          {feedback && <NoteBox tone={feedback.isError ? 'danger' : 'ok'}>{feedback.text}</NoteBox>}

          <Button type="submit" variant="primary" size="lg" loading={busy} className="w-full">
            Enviar código por e-mail
          </Button>
        </form>
      )}

      {view === 'guest-verify' && (
        <form onSubmit={handleGuestVerify} className="space-y-4">
          <div>
            <p className="font-mono text-[0.75rem] text-fg-muted">Verificação por e-mail</p>
            <h1 className="text-[1.375rem] font-semibold tracking-tight text-fg mt-0.5">
              Digite o código de acesso
            </h1>
            <p className="mt-1 text-[0.875rem] text-fg-muted">
              Enviamos um código de 6 dígitos para <strong className="text-fg">{guestEmail}</strong>.
            </p>
          </div>

          <Field label="Código de 6 dígitos" htmlFor="guest-otp">
            <Input
              id="guest-otp"
              value={guestOtp}
              onChange={(e) => setGuestOtp(e.target.value)}
              maxLength={6}
              inputMode="numeric"
              required
              placeholder="000000"
              className="font-mono text-center text-lg tracking-[0.35em]"
              autoFocus
            />
          </Field>

          {feedback && <NoteBox tone={feedback.isError ? 'danger' : 'ok'}>{feedback.text}</NoteBox>}

          <Button type="submit" variant="primary" size="lg" loading={busy} className="w-full">
            Confirmar e acessar equipamentos
          </Button>

          <div className="pt-4 border-t border-border-soft flex items-center justify-center gap-3 text-[0.8125rem] text-fg-muted">
            <button
              type="button"
              disabled={cooldown > 0 || busy}
              onClick={() => sendGuestOtp(guestName.trim(), guestEmail.trim())}
              className="underline underline-offset-3 hover:text-fg disabled:opacity-50 cursor-pointer"
            >
              {cooldown > 0 ? `Reenviar em ${cooldown}s` : 'Reenviar código'}
            </button>
            <span>·</span>
            <button
              type="button"
              onClick={() => switchMode('guest-request')}
              className="underline underline-offset-3 hover:text-fg cursor-pointer"
            >
              Trocar e-mail
            </button>
          </div>
        </form>
      )}

      {view === 'forgot' && (
        <form onSubmit={handleForgot} className="space-y-4">
          <div>
            <p className="font-mono text-[0.75rem] text-fg-muted">Recuperação</p>
            <h1 className="text-[1.375rem] font-semibold tracking-tight text-fg mt-0.5">
              Redefinir senha
            </h1>
            <p className="mt-1 text-[0.875rem] text-fg-muted">
              Confirme sua identidade com o Autenticador ou código de backup.
            </p>
          </div>

          <NoteBox>
            Informe <strong>apenas um</strong> dos códigos abaixo. Sem 2FA ativo, peça uma senha temporária ao administrador.
          </NoteBox>

          <Field label="E-mail da conta" htmlFor="reset-email">
            <Input
              id="reset-email"
              type="email"
              required
              value={resetEmail}
              onChange={(e) => setResetEmail(e.target.value)}
            />
          </Field>

          <Field label="Nova senha" htmlFor="reset-pass">
            <PasswordInput
              id="reset-pass"
              required
              placeholder="Mínimo 8 caracteres…"
              value={resetPassword}
              onChange={(e) => setResetPassword(e.target.value)}
            />
          </Field>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Field label="Autenticador (6 díg.)" htmlFor="reset-2fa">
              <Input
                id="reset-2fa"
                maxLength={6}
                inputMode="numeric"
                placeholder="000000"
                className="font-mono"
                value={reset2fa}
                onChange={(e) => setReset2fa(e.target.value)}
              />
            </Field>
            <Field label="ou Código de backup" htmlFor="reset-backup">
              <Input
                id="reset-backup"
                placeholder="LEQM-…"
                className="font-mono"
                value={resetBackup}
                onChange={(e) => setResetBackup(e.target.value)}
              />
            </Field>
          </div>

          {feedback && <NoteBox tone={feedback.isError ? 'danger' : 'ok'}>{feedback.text}</NoteBox>}

          <Button type="submit" variant="primary" size="lg" loading={busy} className="w-full">
            Salvar nova senha
          </Button>

          <p className="pt-4 border-t border-border-soft text-center text-[0.8125rem]">
            <button
              type="button"
              onClick={() => switchMode('login')}
              className="text-fg-muted hover:text-fg underline underline-offset-3 cursor-pointer"
            >
              Voltar ao login
            </button>
          </p>
        </form>
      )}
    </AuthLayout>
  );
}

export function RegisterPage() {
  const navigate = useNavigate();
  const [nome, setNome] = React.useState('');
  const [email, setEmail] = React.useState('');
  const [password, setPassword] = React.useState('');
  const [confirm, setConfirm] = React.useState('');
  const [busy, setBusy] = React.useState(false);
  const [feedback, setFeedback] = React.useState<{ text: string; tone: 'ok' | 'danger' | 'warn' } | null>(null);

  const checks = [
    { ok: password.length >= 8, label: '8+ caracteres' },
    { ok: /[A-Z]/.test(password), label: 'Maiúscula' },
    { ok: /[a-z]/.test(password), label: 'Minúscula' },
    { ok: /[0-9]/.test(password), label: 'Número' },
    { ok: /[^A-Za-z0-9]/.test(password), label: 'Símbolo' },
  ];

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (password !== confirm) {
      setFeedback({ text: 'As senhas não coincidem.', tone: 'danger' });
      return;
    }
    setBusy(true);
    setFeedback(null);
    try {
      await apiJson('/solicitar-register', {
        method: 'POST',
        body: { nome: nome.trim(), email: email.trim(), senha: password },
        skipAuth: true,
      });
      setFeedback({
        text: 'Pedido enviado! Após aprovação do administrador, confirme o link enviado ao seu e-mail.',
        tone: 'ok',
      });
      setNome('');
      setEmail('');
      setPassword('');
      setConfirm('');
      window.setTimeout(() => navigate('/login'), 3000);
    } catch (err) {
      setFeedback({ text: readableApiError(err), tone: 'danger' });
    } finally {
      setBusy(false);
    }
  };

  return (
    <AuthLayout>
      <nav aria-label="Modo de acesso" className="flex gap-5 -mt-2 mb-6 border-b border-border-soft">
        <Link
          to="/login"
          className="inline-flex items-center h-10 -mb-px border-b-2 border-transparent text-[0.84375rem] font-medium text-fg-muted hover:text-fg no-underline"
        >
          Entrar
        </Link>
        <span className="inline-flex items-center h-10 -mb-px border-b-2 border-fg text-[0.84375rem] font-medium text-fg">
          Solicitar acesso
        </span>
      </nav>

      <form onSubmit={handleSubmit} className="space-y-4">
        <h1 className="text-[1.375rem] font-semibold tracking-tight text-fg">Criar conta no laboratório</h1>

        <Field label="Nome completo" htmlFor="reg-nome">
          <Input id="reg-nome" required value={nome} onChange={(e) => setNome(e.target.value)} placeholder="Ex.: Maria Souza Lima" />
        </Field>

        <Field label="E-mail" htmlFor="reg-email">
          <Input id="reg-email" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="seu.email@instituicao.br" />
        </Field>

        <Field label="Senha" htmlFor="reg-pass">
          <PasswordInput id="reg-pass" required value={password} onChange={(e) => setPassword(e.target.value)} placeholder="Mínimo 8 caracteres…" />
          {password.length > 0 && (
            <div className="flex flex-wrap gap-1.5 pt-1">
              {checks.map((c) => (
                <span
                  key={c.label}
                  className={`inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[0.72rem] font-medium ${
                    c.ok ? 'bg-success-bg text-success' : 'bg-subtle text-fg-muted'
                  }`}
                >
                  {c.label}
                </span>
              ))}
            </div>
          )}
        </Field>

        <Field label="Confirmar senha" htmlFor="reg-confirm">
          <PasswordInput id="reg-confirm" required value={confirm} onChange={(e) => setConfirm(e.target.value)} placeholder="Repita a senha" />
        </Field>

        {feedback && <NoteBox tone={feedback.tone}>{feedback.text}</NoteBox>}

        <Button type="submit" variant="primary" size="lg" loading={busy} className="w-full">
          Solicitar cadastro
        </Button>

        <p className="pt-4 border-t border-border-soft text-center text-[0.8125rem] text-fg-muted">
          Já possui conta ativa?{' '}
          <Link to="/login" className="text-fg underline underline-offset-3">
            Entrar no portal
          </Link>
        </p>
      </form>
    </AuthLayout>
  );
}

export function VerifyEmailPage() {
  const [params] = useSearchParams();
  const token = params.get('token');
  const [status, setStatus] = React.useState<'loading' | 'ok' | 'error'>('loading');
  const [message, setMessage] = React.useState('');

  React.useEffect(() => {
    if (!token) {
      setStatus('error');
      setMessage('Link de confirmação inválido: token ausente.');
      return;
    }
    let active = true;
    apiJson<{ mensagem?: string }>(`/verificar-email?token=${encodeURIComponent(token)}`, { skipAuth: true })
      .then((data) => {
        if (!active) return;
        setStatus('ok');
        setMessage(data.mensagem || 'E-mail confirmado com sucesso!');
      })
      .catch((err) => {
        if (!active) return;
        setStatus('error');
        setMessage(readableApiError(err));
      });
    return () => {
      active = false;
    };
  }, [token]);

  return (
    <AuthLayout>
      <div className="space-y-4">
        <h1 className="text-[1.375rem] font-semibold tracking-tight text-fg">Confirmação de e-mail</h1>
        {status === 'loading' ? (
          <p className="text-[0.875rem] text-fg-muted">Validando seu link de credenciamento…</p>
        ) : (
          <NoteBox tone={status === 'ok' ? 'ok' : 'danger'}>
            <div className="flex items-start gap-2.5">
              {status === 'ok' ? (
                <CheckCircle2 className="h-4 w-4 text-success shrink-0 mt-0.5" />
              ) : (
                <AlertCircle className="h-4 w-4 text-danger shrink-0 mt-0.5" />
              )}
              <span>{message}</span>
            </div>
          </NoteBox>
        )}
        <Link to="/login" className="block no-underline">
          <Button variant="primary" size="lg" className="w-full">
            Ir para o login
          </Button>
        </Link>
      </div>
    </AuthLayout>
  );
}
