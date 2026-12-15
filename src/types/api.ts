export type UserRole = 'pesquisador' | 'tecnico' | 'coordenador' | 'admin' | 'guest';

export interface AuthUser {
  id: number;
  nome: string;
  email: string;
  role: UserRole;
  is_guest?: boolean;
  is_2fa_enabled?: boolean;
  must_change_password?: boolean;
}

export interface TeamMember {
  id: number;
  nome: string;
}

export interface PainelTaskSummary {
  id: number;
  titulo: string;
  prazo: string | null;
  status: string;
  atrasada: boolean;
  prioridade: string;
  atribuidos: string[];
}

export interface PtaTopicAlert {
  id: number;
  titulo: string;
  ano: number;
  mes_inicio: number;
  mes_fim: number;
  avanco: number;
  meses_atraso: number;
}

export interface PainelResumo {
  papel: UserRole;
  gestor: boolean;
  eu: {
    abertas: number;
    atrasadas: number;
    em_revisao: number;
    vencem_em_breve: number;
    proximas: PainelTaskSummary[];
    relata_no_mes: boolean;
    relato_do_mes_enviado: boolean;
    relatos_devolvidos: number;
    mes_nome: string;
  };
  equipe?: {
    janela_dias: number;
    tarefas: {
      abertas: number;
      atrasadas: number;
      em_revisao: number;
      vencem_em_breve: number;
      sem_prazo: number;
      concluidas_na_janela: number;
    };
    atencao: PainelTaskSummary[];
    atencao_total: number;
    pessoas: Array<{
      id: number;
      nome: string;
      role: string;
      abertas: number;
      atrasadas: number;
      em_revisao: number;
      vencem_em_breve: number;
      concluidas: number;
      no_prazo_pct: number | null;
      tempo_medio_segundos: number | null;
      devolucoes: number;
      processos_ativos: number;
      relata_no_mes: boolean;
      relato_do_mes_enviado: boolean;
    }>;
    relatos: {
      mes: number;
      ano: number;
      mes_nome: string;
      esperados: number;
      enviaram: number;
      faltam: string[];
      aguardando_avaliacao?: number;
    };
    pta_anual: {
      total: number;
      concluidos: number;
      atrasados_qtd: number;
      vencem_neste_mes_qtd: number;
      atrasados: PtaTopicAlert[];
      vencem_neste_mes: PtaTopicAlert[];
    };
  };
  cadastros_pendentes?: number;
}

export interface TarefaItem {
  id: number;
  titulo: string;
  descricao: string | null;
  prazo: string | null;
  prioridade: 'baixa' | 'media' | 'alta';
  status: 'pendente' | 'em_andamento' | 'em_revisao' | 'concluida' | 'cancelada';
  percentual_conclusao: number;
  topico_id: number | null;
  topico_titulo: string | null;
  processo_id: number | null;
  processo_nome: string | null;
  criado_por: number | null;
  criado_por_nome: string | null;
  criado_em: string;
  atualizado_em: string | null;
  atrasada: boolean;
  resultado: string | null;
  desfecho: 'atingido' | 'parcial' | 'nao_atingido' | 'inconclusivo' | null;
  licoes: string | null;
  tags: string[];
  concluida_em: string | null;
  concluida_por_nome: string | null;
  atribuidos: TeamMember[];
}

export interface TarefaComentario {
  id: number;
  texto: string;
  anexo_url: string | null;
  usuario_id: number;
  autor_nome: string;
  criado_em: string;
}

export interface Equipamento {
  id: number;
  nome: string;
  description: string | null;
  video_url: string | null;
  manual_url: string | null;
  status: string;
}

export interface Agendamento {
  id: number;
  equipamento_id: number;
  equipamento_nome: string;
  solicitante_nome: string;
  solicitante_email: string;
  tipo_solicitante: 'membro' | 'convidado';
  insumos: string;
  inicio: string;
  fim: string;
  status: string;
  eh_meu: boolean;
  pode_gerenciar: boolean;
  pode_dar_feedback: boolean;
  feedback_pendente: boolean;
  feedback_atividades: string | null;
  feedback_resultado: string | null;
  feedback_observacoes: string | null;
  feedback_condicao: string | null;
  feedback_enviado_em: string | null;
  feedback_por_nome: string | null;
  cancelado_por_nome: string | null;
  cancelado_em: string | null;
  motivo_cancelamento: string | null;
  criado_em: string;
}

export interface BloqueioCalendario {
  id: number;
  data: string;
  equipamento_id: number | null;
  equipamento_nome: string | null;
  motivo: string;
  criado_em: string;
}

export interface PopItem {
  id: number;
  codigo: string;
  titulo: string;
  descricao: string | null;
  status: string;
  imagem_url: string | null;
  equipamento_id: number | null;
  equipamento_nome: string | null;
  data_criacao: string | null;
}

export interface ProtocolStep {
  id: string;
  ordem: number;
  titulo: string;
  instrucao_tecnica: string;
  parametros_criticos: string[];
  duracao_estimada: string;
  equipamento_ids: number[];
  sem_equipamento: boolean;
  concluida_exemplo: boolean;
}

export interface ProtocolData {
  version?: number;
  schema_version?: number;
  codigo?: string;
  equipamento_ids?: number[];
  etapa?: string;
  status_maturidade?: 'Padronizado (POP)' | 'Em Otimização' | 'Gargalo' | string;
  todas_linhas?: boolean;
  materiais?: string[];
  resumo_resultado?: string;
  tempo_estimado?: string;
  responsavel?: string;
  tarefas?: ProtocolStep[];
  execucoes?: Array<{
    id: string;
    iniciado_em: string;
    concluido_em?: string;
    operador?: string;
    observacoes?: string;
    status?: string;
    passos?: Array<{ id: string; titulo: string; ok: boolean; nota?: string; desvio?: string }>;
  }>;
}

export interface ProcessoItem {
  id: number;
  nome_processo: string;
  responsavel: string | null;
  responsavel_id: number | null;
  objetivo_fase: string | null;
  visao_geral: string | null;
  objetivos: string | null;
  equipe: string | null;
  escopo: string | null;
  definicao_processos: string | null;
  fluxograma_url: string | null;
  detalhamento_etapas: string | null;
  indicadores_desempenho: string | null;
  melhorias_sugeridas: string | null;
  licoes_aprendidas: string | null;
  anexos_url: string | null;
  imagem_url: string | null;
  protocolo: ProtocolData | null;
  versao_atual: number | null;
  versao_aprovada: number | null;
  status: string;
  data_registro: string | null;
  updated_at: string | null;
  equipamentos: Equipamento[];
  membros: TeamMember[];
}

export interface LicaoItem {
  id: number;
  titulo: string;
  categoria: string;
  contexto: string;
  aprendizado: string;
  acao_recomendada: string | null;
  data_ocorrencia: string | null;
  processo_id: number | null;
  processo_nome: string | null;
  equipamento_id: number | null;
  equipamento_nome: string | null;
  tags: string[];
  autor_id: number;
  autor_nome: string;
  criado_em: string;
  atualizado_em: string | null;
  arquivada_em: string | null;
  anexos_count: number;
}

export interface ArtigoItem {
  id?: number;
  doi: string | null;
  titulo: string;
  autores: string | null;
  ano: number | string | null;
  resumo: string | null;
  url_artigo: string | null;
  url_pdf: string | null;
  citacoes?: number;
  open_access?: boolean;
  revista?: string | null;
  fontes?: string[];
  data_salvamento?: string;
}

export interface AdminUser {
  id: number;
  nome: string;
  email: string;
  role: UserRole;
  is_active: boolean;
  is_2fa_enabled: boolean;
  email_verified: boolean;
  must_change_password: boolean;
  blocked_email?: boolean;
  created_at?: string;
  has_rspace_key?: boolean;
}
