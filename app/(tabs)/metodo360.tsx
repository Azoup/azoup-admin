import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useMemo, useState } from 'react';
import { Pressable, ScrollView, Switch, View } from 'react-native';

import { FormField } from '@/components/ui/FormField';
import { FormInput } from '@/components/ui/FormInput';
import { FormSelect } from '@/components/ui/FormSelect';
import { PageHeader } from '@/components/ui/PageHeader';
import { PrimaryButton } from '@/components/ui/PrimaryButton';
import { ScreenCard } from '@/components/ui/ScreenCard';
import { SecondaryButton } from '@/components/ui/SecondaryButton';
import { SectionTitle } from '@/components/ui/SectionTitle';
import { Text } from '@/components/Themed';
import { METODO360_CRITERIOS } from '@/src/constants/metodo360-criterios';
import { METODO360_TELAS_ERP } from '@/src/constants/metodo360-telas';
import { useAdminAuth } from '@/src/contexts/AdminAuthContext';
import { useTheme } from '@/src/contexts/ThemeContext';
import { registrarAuditoria } from '@/src/services/audit';
import {
  carregarConteudoMetodo360,
  criarMissaoMetodo360,
  criarTarefaMetodo360,
  criarTopicoMetodo360,
  salvarMissaoMetodo360,
  salvarTarefaMetodo360,
  salvarTopicoMetodo360,
  salvarTrilhaMetodo360,
  trocarOrdemMetodo360,
  type Metodo360GuiaPasso,
  type Metodo360MissaoRow,
  type Metodo360TarefaRow,
  type Metodo360TopicoRow,
} from '@/src/services/repos/metodo360-conteudo-repo';

const CRITERIO_OPTIONS = METODO360_CRITERIOS.map((item) => item.value);
const CRITERIO_LABELS = Object.fromEntries(METODO360_CRITERIOS.map((item) => [item.value, item.label]));
const TELA_OPTIONS = METODO360_TELAS_ERP.map((item) => item.value);
const TELA_LABELS = Object.fromEntries(METODO360_TELAS_ERP.map((item) => [item.value, item.label]));

function confirmar(mensagem: string): boolean {
  if (typeof window === 'undefined' || typeof window.confirm !== 'function') return true;
  return window.confirm(mensagem);
}

export default function Metodo360Screen() {
  const { theme } = useTheme();
  const qc = useQueryClient();
  const { adminProfile, canAccessScreen, canManageBilling } = useAdminAuth();
  const podeGerenciar = canAccessScreen('metodo360') && canManageBilling;

  const [missaoNumero, setMissaoNumero] = useState<number | null>(null);
  const [mostrarInativos, setMostrarInativos] = useState(false);
  const [tarefaAberta, setTarefaAberta] = useState<string | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [salvando, setSalvando] = useState(false);

  const [tituloTrilha, setTituloTrilha] = useState('');
  const [textoHome, setTextoHome] = useState('');
  const [fraseConclusao, setFraseConclusao] = useState('');

  const [tituloMissao, setTituloMissao] = useState('');
  const [objetivo, setObjetivo] = useState('');
  const [resultado, setResultado] = useState('');
  const [fraseMissao, setFraseMissao] = useState('');
  const [iconeMissao, setIconeMissao] = useState('');

  const [novoTopico, setNovoTopico] = useState('');
  const [novaTarefaTopico, setNovaTarefaTopico] = useState('');
  const [novaTarefaNome, setNovaTarefaNome] = useState('');
  const [novaMissaoTitulo, setNovaMissaoTitulo] = useState('');

  const q = useQuery({
    queryKey: ['metodo360_conteudo'],
    queryFn: carregarConteudoMetodo360,
    enabled: canAccessScreen('metodo360'),
  });

  const missoes = q.data?.missoes ?? [];
  const missaoAtual = missoes.find((item) => item.numero === missaoNumero) ?? missoes[0] ?? null;

  useEffect(() => {
    if (!q.data) return;
    setTituloTrilha(q.data.trilha.titulo);
    setTextoHome(q.data.trilha.texto_home);
    setFraseConclusao(q.data.trilha.frase_conclusao);
    if (missaoNumero == null && q.data.missoes[0]) setMissaoNumero(q.data.missoes[0].numero);
  }, [q.data, missaoNumero]);

  useEffect(() => {
    if (!missaoAtual) return;
    setTituloMissao(missaoAtual.titulo);
    setObjetivo(missaoAtual.objetivo);
    setResultado(missaoAtual.resultado);
    setFraseMissao(missaoAtual.frase_conquista);
    setIconeMissao(missaoAtual.icone);
  }, [missaoAtual]);

  const topicos = useMemo(() => {
    const lista = (q.data?.topicos ?? []).filter((item) => item.missao_numero === missaoAtual?.numero);
    const visiveis = mostrarInativos ? lista : lista.filter((item) => item.ativo);
    return [...visiveis].sort((a, b) => a.ordem - b.ordem);
  }, [q.data?.topicos, missaoAtual?.numero, mostrarInativos]);

  const invalidar = () => {
    void qc.invalidateQueries({ queryKey: ['metodo360_conteudo'] });
  };

  const auditar = async (acao: string, entidade: string, entidadeId: string, novos: Record<string, unknown>) => {
    await registrarAuditoria(
      { id: adminProfile?.id, email: adminProfile?.email },
      {
        acao,
        entidade,
        entidade_id: entidadeId,
        valores_anteriores: {},
        valores_novos: novos,
      },
    );
  };

  const executar = async (acao: () => Promise<void>) => {
    if (!podeGerenciar) {
      setErro('Sem permissão para editar o Método 360.');
      return;
    }
    setSalvando(true);
    setErro(null);
    try {
      await acao();
      invalidar();
    } catch (e) {
      setErro(e instanceof Error ? e.message : 'Não foi possível salvar.');
    } finally {
      setSalvando(false);
    }
  };

  const salvarTrilha = useMutation({
    mutationFn: async () => {
      await salvarTrilhaMetodo360({
        titulo: tituloTrilha,
        texto_home: textoHome,
        frase_conclusao: fraseConclusao,
      });
      await auditar('METODO360_TRILHA_UPDATE', 'metodo360_trilha', '1', {
        titulo: tituloTrilha,
        texto_home: textoHome,
        frase_conclusao: fraseConclusao,
      });
    },
    onSuccess: () => {
      setErro(null);
      invalidar();
    },
    onError: (e) => setErro(e instanceof Error ? e.message : 'Erro ao salvar a trilha'),
  });

  if (!canAccessScreen('metodo360')) {
    return (
      <View style={{ flex: 1, padding: 16, backgroundColor: theme.background }}>
        <Text style={{ color: theme.warning, fontWeight: '800' }}>Seu perfil não tem acesso ao Método 360.</Text>
      </View>
    );
  }

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: theme.background }}
      contentContainerStyle={{ padding: 16, paddingBottom: 48, gap: 12 }}
    >
      <PageHeader
        title="Método 360"
        subtitle="Edite a trilha que o Confec mostra ao cliente. O progresso antigo continua pelo id interno da tarefa."
      />

      {q.isLoading ? <Text style={{ color: theme.textMuted }}>Carregando conteúdo…</Text> : null}
      {q.error ? (
        <Text style={{ color: theme.error }}>
          {q.error instanceof Error ? q.error.message : 'Erro ao carregar o Método 360'}
        </Text>
      ) : null}
      {erro ? <Text style={{ color: theme.error }}>{erro}</Text> : null}

      {q.data ? (
        <ScreenCard style={{ gap: 12 }}>
          <SectionTitle>Textos da trilha</SectionTitle>
          <FormField label="Título">
            <FormInput value={tituloTrilha} onChangeText={setTituloTrilha} editable={podeGerenciar} />
          </FormField>
          <FormField label="Texto da home">
            <FormInput
              value={textoHome}
              onChangeText={setTextoHome}
              editable={podeGerenciar}
              multiline
              style={{ minHeight: 72, height: 72 }}
            />
          </FormField>
          <FormField label="Frase de conclusão">
            <FormInput
              value={fraseConclusao}
              onChangeText={setFraseConclusao}
              editable={podeGerenciar}
              multiline
              style={{ minHeight: 72, height: 72 }}
            />
          </FormField>
          {podeGerenciar ? (
            <PrimaryButton
              label={salvarTrilha.isPending ? 'Salvando…' : 'Salvar textos'}
              loading={salvarTrilha.isPending}
              onPress={() => salvarTrilha.mutate()}
            />
          ) : null}
        </ScreenCard>
      ) : null}

      {missoes.length ? (
        <ScreenCard style={{ gap: 10 }}>
          <SectionTitle>Missões</SectionTitle>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
            {missoes.map((missao) => {
              const ativa = missao.numero === missaoAtual?.numero;
              return (
                <Pressable
                  key={missao.numero}
                  onPress={() => {
                    setMissaoNumero(missao.numero);
                    setTarefaAberta(null);
                  }}
                  style={{
                    paddingHorizontal: 14,
                    paddingVertical: 10,
                    borderRadius: 10,
                    backgroundColor: ativa ? theme.cadastroAction : theme.surfaceMuted,
                    opacity: missao.ativa ? 1 : 0.55,
                  }}
                >
                  <Text style={{ fontWeight: '800', color: ativa ? '#fff' : theme.headerText, fontSize: 13 }}>
                    {missao.numero}. {missao.titulo}
                    {missao.ativa ? '' : ' (inativa)'}
                  </Text>
                </Pressable>
              );
            })}
          </ScrollView>
          <Pressable onPress={() => setMostrarInativos((valor) => !valor)}>
            <Text style={{ color: theme.cadastroAction, fontSize: 13 }}>
              {mostrarInativos ? 'Ocultar desativados' : 'Mostrar desativados'}
            </Text>
          </Pressable>
        </ScreenCard>
      ) : null}

      {missaoAtual ? (
        <ScreenCard style={{ gap: 12 }}>
          <SectionTitle>{`Missão ${missaoAtual.numero}`}</SectionTitle>
          <FormField label="Título">
            <FormInput value={tituloMissao} onChangeText={setTituloMissao} editable={podeGerenciar} />
          </FormField>
          <FormField label="Objetivo">
            <FormInput
              value={objetivo}
              onChangeText={setObjetivo}
              editable={podeGerenciar}
              multiline
              style={{ minHeight: 72, height: 72 }}
            />
          </FormField>
          <FormField label="Resultado">
            <FormInput
              value={resultado}
              onChangeText={setResultado}
              editable={podeGerenciar}
              multiline
              style={{ minHeight: 72, height: 72 }}
            />
          </FormField>
          <FormField label="Frase da conquista">
            <FormInput value={fraseMissao} onChangeText={setFraseMissao} editable={podeGerenciar} />
          </FormField>
          <FormField label="Ícone">
            <FormInput value={iconeMissao} onChangeText={setIconeMissao} editable={podeGerenciar} />
          </FormField>
          {podeGerenciar ? (
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
              <PrimaryButton
                label={salvando ? 'Salvando…' : 'Salvar missão'}
                loading={salvando}
                onPress={() =>
                  void executar(async () => {
                    await salvarMissaoMetodo360(missaoAtual.numero, {
                      titulo: tituloMissao,
                      objetivo,
                      resultado,
                      frase_conquista: fraseMissao,
                      icone: iconeMissao,
                    });
                    await auditar('METODO360_MISSAO_UPDATE', 'metodo360_missao', String(missaoAtual.numero), {
                      titulo: tituloMissao,
                    });
                  })
                }
              />
              <SecondaryButton
                label="Subir"
                onPress={() => void moverMissao(missaoAtual, 'up', missoes, executar)}
              />
              <SecondaryButton
                label="Descer"
                onPress={() => void moverMissao(missaoAtual, 'down', missoes, executar)}
              />
              <SecondaryButton
                label={missaoAtual.ativa ? 'Desativar missão' : 'Reativar missão'}
                onPress={() => {
                  if (
                    missaoAtual.ativa &&
                    !confirmar('A missão some da trilha do cliente. O progresso antigo permanece.')
                  ) {
                    return;
                  }
                  void executar(async () => {
                    await salvarMissaoMetodo360(missaoAtual.numero, { ativa: !missaoAtual.ativa });
                    await auditar(
                      missaoAtual.ativa ? 'METODO360_MISSAO_DEACTIVATE' : 'METODO360_MISSAO_REACTIVATE',
                      'metodo360_missao',
                      String(missaoAtual.numero),
                      { ativa: !missaoAtual.ativa },
                    );
                  });
                }}
              />
            </View>
          ) : null}
        </ScreenCard>
      ) : null}

      {topicos.map((topico) => (
        <TopicoCard
          key={topico.id}
          topico={topico}
          tarefas={(q.data?.tarefas ?? []).filter((tarefa) => tarefa.topico_id === topico.id)}
          mostrarInativos={mostrarInativos}
          podeGerenciar={podeGerenciar}
          tarefaAberta={tarefaAberta}
          salvando={salvando}
          onAbrirTarefa={setTarefaAberta}
          onSalvarTopico={(patch) =>
            void executar(async () => {
              await salvarTopicoMetodo360(topico.id, patch);
              await auditar('METODO360_TOPICO_UPDATE', 'metodo360_topico', topico.id, patch as Record<string, unknown>);
            })
          }
          onMoverTopico={(direcao) => void moverTopico(topico, direcao, topicos, executar)}
          onSalvarTarefa={(tarefa, patch) =>
            void executar(async () => {
              await salvarTarefaMetodo360(tarefa.id, patch);
              await auditar('METODO360_TAREFA_UPDATE', 'metodo360_tarefa', tarefa.id, patch as Record<string, unknown>);
            })
          }
          onMoverTarefa={(tarefa, direcao, irmas) => void moverTarefa(tarefa, direcao, irmas, executar)}
        />
      ))}

      {podeGerenciar && missaoAtual ? (
        <ScreenCard style={{ gap: 12 }}>
          <SectionTitle>Novo tópico</SectionTitle>
          <FormField label="Título do tópico">
            <FormInput value={novoTopico} onChangeText={setNovoTopico} placeholder="Ex.: Cadastros" />
          </FormField>
          <PrimaryButton
            label="Adicionar tópico"
            loading={salvando}
            onPress={() =>
              void executar(async () => {
                const criado = await criarTopicoMetodo360({
                  missao_numero: missaoAtual.numero,
                  titulo: novoTopico,
                });
                setNovoTopico('');
                await auditar('METODO360_TOPICO_CREATE', 'metodo360_topico', criado.id, criado as unknown as Record<string, unknown>);
              })
            }
          />
        </ScreenCard>
      ) : null}

      {podeGerenciar && topicos.length ? (
        <ScreenCard style={{ gap: 12 }}>
          <SectionTitle>Nova tarefa</SectionTitle>
          <FormField label="Tópico">
            <FormSelect
              options={topicos.map((item) => item.id)}
              labels={Object.fromEntries(topicos.map((item) => [item.id, item.titulo]))}
              value={novaTarefaTopico || topicos[0]?.id || ''}
              onChange={setNovaTarefaTopico}
            />
          </FormField>
          <FormField label="Nome">
            <FormInput value={novaTarefaNome} onChangeText={setNovaTarefaNome} placeholder="Nome da tarefa" />
          </FormField>
          <PrimaryButton
            label="Adicionar tarefa"
            loading={salvando}
            onPress={() =>
              void executar(async () => {
                if (!missaoAtual) return;
                const topicoId = novaTarefaTopico || topicos[0]?.id;
                if (!topicoId) throw new Error('Crie um tópico antes da tarefa.');
                const criada = await criarTarefaMetodo360({
                  topico_id: topicoId,
                  missao_numero: missaoAtual.numero,
                  nome: novaTarefaNome,
                  tarefas: q.data?.tarefas ?? [],
                });
                setNovaTarefaNome('');
                setTarefaAberta(criada.id);
                await auditar('METODO360_TAREFA_CREATE', 'metodo360_tarefa', criada.id, criada as unknown as Record<string, unknown>);
              })
            }
          />
        </ScreenCard>
      ) : null}

      {podeGerenciar ? (
        <ScreenCard style={{ gap: 12 }}>
          <SectionTitle>Nova missão</SectionTitle>
          <Text style={{ color: theme.textMuted, fontSize: 13 }}>
            A trilha do cliente foi desenhada para 5 missões. Uma missão a mais entra na lista.
          </Text>
          <FormField label="Título">
            <FormInput value={novaMissaoTitulo} onChangeText={setNovaMissaoTitulo} />
          </FormField>
          <PrimaryButton
            label="Adicionar missão"
            loading={salvando}
            onPress={() =>
              void executar(async () => {
                const criada = await criarMissaoMetodo360({
                  titulo: novaMissaoTitulo,
                  objetivo: '',
                  resultado: '',
                  frase_conquista: '',
                });
                setNovaMissaoTitulo('');
                setMissaoNumero(criada.numero);
                await auditar('METODO360_MISSAO_CREATE', 'metodo360_missao', String(criada.numero), {
                  titulo: criada.titulo,
                });
              })
            }
          />
        </ScreenCard>
      ) : null}

      {!podeGerenciar ? (
        <Text style={{ color: theme.textMuted, fontSize: 13 }}>
          Seu perfil pode ver o Método 360, mas não editar o conteúdo.
        </Text>
      ) : null}
    </ScrollView>
  );
}

async function moverMissao(
  missao: Metodo360MissaoRow,
  direcao: 'up' | 'down',
  lista: Metodo360MissaoRow[],
  executar: (acao: () => Promise<void>) => Promise<void>,
) {
  const ordenadas = [...lista].sort((a, b) => a.ordem - b.ordem || a.numero - b.numero);
  const idx = ordenadas.findIndex((item) => item.numero === missao.numero);
  const alvo = ordenadas[direcao === 'up' ? idx - 1 : idx + 1];
  if (!alvo) return;
  await executar(async () => {
    await trocarOrdemMetodo360(
      'metodo360_missao',
      { chave: missao.numero, ordem: missao.ordem },
      { chave: alvo.numero, ordem: alvo.ordem },
    );
  });
}

async function moverTopico(
  topico: Metodo360TopicoRow,
  direcao: 'up' | 'down',
  lista: Metodo360TopicoRow[],
  executar: (acao: () => Promise<void>) => Promise<void>,
) {
  const ordenadas = [...lista].sort((a, b) => a.ordem - b.ordem);
  const idx = ordenadas.findIndex((item) => item.id === topico.id);
  const alvo = ordenadas[direcao === 'up' ? idx - 1 : idx + 1];
  if (!alvo) return;
  await executar(async () => {
    await trocarOrdemMetodo360(
      'metodo360_topico',
      { chave: topico.id, ordem: topico.ordem },
      { chave: alvo.id, ordem: alvo.ordem },
    );
  });
}

async function moverTarefa(
  tarefa: Metodo360TarefaRow,
  direcao: 'up' | 'down',
  lista: Metodo360TarefaRow[],
  executar: (acao: () => Promise<void>) => Promise<void>,
) {
  const ordenadas = [...lista].sort((a, b) => a.ordem - b.ordem);
  const idx = ordenadas.findIndex((item) => item.id === tarefa.id);
  const alvo = ordenadas[direcao === 'up' ? idx - 1 : idx + 1];
  if (!alvo) return;
  await executar(async () => {
    await trocarOrdemMetodo360(
      'metodo360_tarefa',
      { chave: tarefa.id, ordem: tarefa.ordem },
      { chave: alvo.id, ordem: alvo.ordem },
    );
  });
}

function TopicoCard({
  topico,
  tarefas,
  mostrarInativos,
  podeGerenciar,
  tarefaAberta,
  salvando,
  onAbrirTarefa,
  onSalvarTopico,
  onMoverTopico,
  onSalvarTarefa,
  onMoverTarefa,
}: {
  topico: Metodo360TopicoRow;
  tarefas: Metodo360TarefaRow[];
  mostrarInativos: boolean;
  podeGerenciar: boolean;
  tarefaAberta: string | null;
  salvando: boolean;
  onAbrirTarefa: (id: string | null) => void;
  onSalvarTopico: (patch: { titulo?: string; ativo?: boolean }) => void;
  onMoverTopico: (direcao: 'up' | 'down') => void;
  onSalvarTarefa: (tarefa: Metodo360TarefaRow, patch: Partial<Metodo360TarefaRow>) => void;
  onMoverTarefa: (tarefa: Metodo360TarefaRow, direcao: 'up' | 'down', irmas: Metodo360TarefaRow[]) => void;
}) {
  const { theme } = useTheme();
  const [titulo, setTitulo] = useState(topico.titulo);
  useEffect(() => setTitulo(topico.titulo), [topico.titulo]);

  const visiveis = (mostrarInativos ? tarefas : tarefas.filter((item) => item.ativa)).sort(
    (a, b) => a.ordem - b.ordem,
  );

  return (
    <ScreenCard style={{ gap: 10, opacity: topico.ativo ? 1 : 0.7 }}>
      <SectionTitle>{topico.titulo}</SectionTitle>
      {podeGerenciar ? (
        <>
          <FormField label="Título do tópico">
            <FormInput value={titulo} onChangeText={setTitulo} />
          </FormField>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            <SecondaryButton label="Salvar tópico" onPress={() => onSalvarTopico({ titulo })} />
            <SecondaryButton label="Subir" onPress={() => onMoverTopico('up')} />
            <SecondaryButton label="Descer" onPress={() => onMoverTopico('down')} />
            <SecondaryButton
              label={topico.ativo ? 'Desativar tópico' : 'Reativar tópico'}
              onPress={() => {
                if (topico.ativo && !confirmar('O tópico some da trilha. O progresso das tarefas permanece.')) return;
                onSalvarTopico({ ativo: !topico.ativo });
              }}
            />
          </View>
        </>
      ) : null}

      {visiveis.map((tarefa) => (
        <View
          key={tarefa.id}
          style={{
            borderWidth: 1,
            borderColor: theme.border,
            borderRadius: 10,
            padding: 10,
            gap: 8,
            opacity: tarefa.ativa ? 1 : 0.65,
          }}
        >
          <Pressable onPress={() => onAbrirTarefa(tarefaAberta === tarefa.id ? null : tarefa.id)}>
            <Text style={{ color: theme.headerText, fontWeight: '800' }}>
              {tarefa.codigo} · {tarefa.nome}
              {tarefa.opcional ? ' · opcional' : ''}
              {tarefa.ativa ? '' : ' · inativa'}
            </Text>
            <Text style={{ color: theme.textMuted, fontSize: 12 }}>Id interno: {tarefa.id}</Text>
          </Pressable>
          {tarefaAberta === tarefa.id ? (
            <TarefaEditor
              tarefa={tarefa}
              podeGerenciar={podeGerenciar}
              salvando={salvando}
              onSalvar={(patch) => onSalvarTarefa(tarefa, patch)}
              onMover={(direcao) => onMoverTarefa(tarefa, direcao, visiveis)}
            />
          ) : null}
        </View>
      ))}
    </ScreenCard>
  );
}

function TarefaEditor({
  tarefa,
  podeGerenciar,
  salvando,
  onSalvar,
  onMover,
}: {
  tarefa: Metodo360TarefaRow;
  podeGerenciar: boolean;
  salvando: boolean;
  onSalvar: (patch: Partial<Metodo360TarefaRow>) => void;
  onMover: (direcao: 'up' | 'down') => void;
}) {
  const { theme } = useTheme();
  const [nome, setNome] = useState(tarefa.nome);
  const [codigo, setCodigo] = useState(tarefa.codigo);
  const [tela, setTela] = useState(tarefa.tela_referencia ?? '');
  const [criterio, setCriterio] = useState(tarefa.criterio_verificacao ?? '');
  const [youtube, setYoutube] = useState(tarefa.youtube_url ?? '');
  const [opcional, setOpcional] = useState(tarefa.opcional);
  const [intro, setIntro] = useState(tarefa.guia_intro ?? '');
  const [passos, setPassos] = useState<Metodo360GuiaPasso[]>(tarefa.guia_passos);

  useEffect(() => {
    setNome(tarefa.nome);
    setCodigo(tarefa.codigo);
    setTela(tarefa.tela_referencia ?? '');
    setCriterio(tarefa.criterio_verificacao ?? '');
    setYoutube(tarefa.youtube_url ?? '');
    setOpcional(tarefa.opcional);
    setIntro(tarefa.guia_intro ?? '');
    setPassos(tarefa.guia_passos);
  }, [tarefa]);

  const telaOptions = TELA_OPTIONS.includes(tela as (typeof TELA_OPTIONS)[number])
    ? TELA_OPTIONS
    : [...TELA_OPTIONS, tela];
  const criterioOptions = CRITERIO_OPTIONS.includes(criterio as (typeof CRITERIO_OPTIONS)[number])
    ? CRITERIO_OPTIONS
    : [...CRITERIO_OPTIONS, criterio];

  return (
    <View style={{ gap: 10 }}>
      <FormField label="Id interno" helper="Não muda. O progresso do cliente usa este id.">
        <FormInput value={tarefa.id} editable={false} />
      </FormField>
      <FormField label="Código">
        <FormInput value={codigo} onChangeText={setCodigo} editable={podeGerenciar} />
      </FormField>
      <FormField label="Nome">
        <FormInput value={nome} onChangeText={setNome} editable={podeGerenciar} />
      </FormField>
      <FormField label="Tela no ERP">
        <FormSelect
          options={telaOptions}
          labels={{ ...TELA_LABELS, [tela]: TELA_LABELS[tela] || tela || 'Nenhuma' }}
          value={tela}
          onChange={setTela}
          disabled={!podeGerenciar}
        />
      </FormField>
      <FormField label="Critério automático">
        <FormSelect
          options={criterioOptions}
          labels={{ ...CRITERIO_LABELS, [criterio]: CRITERIO_LABELS[criterio] || criterio || 'Nenhum' }}
          value={criterio}
          onChange={setCriterio}
          disabled={!podeGerenciar}
        />
      </FormField>
      <FormField label="Vídeo do YouTube" helper="Sem URL, o cliente vê “em breve”.">
        <FormInput value={youtube} onChangeText={setYoutube} editable={podeGerenciar} placeholder="https://www.youtube.com/watch?v=" />
      </FormField>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
        <Text style={{ color: theme.headerText, fontWeight: '700' }}>Tarefa opcional</Text>
        <Switch value={opcional} onValueChange={setOpcional} disabled={!podeGerenciar} />
      </View>
      <FormField label="Introdução do guia">
        <FormInput
          value={intro}
          onChangeText={setIntro}
          editable={podeGerenciar}
          multiline
          style={{ minHeight: 72, height: 72 }}
        />
      </FormField>
      {passos.map((passo, indice) => (
        <View key={`${tarefa.id}-passo-${indice}`} style={{ gap: 8 }}>
          <FormField label={`Passo ${indice + 1} — título`}>
            <FormInput
              value={passo.titulo}
              editable={podeGerenciar}
              onChangeText={(valor) =>
                setPassos((atual) => atual.map((item, i) => (i === indice ? { ...item, titulo: valor } : item)))
              }
            />
          </FormField>
          <FormField label={`Passo ${indice + 1} — texto`}>
            <FormInput
              value={passo.texto}
              editable={podeGerenciar}
              multiline
              style={{ minHeight: 72, height: 72 }}
              onChangeText={(valor) =>
                setPassos((atual) => atual.map((item, i) => (i === indice ? { ...item, texto: valor } : item)))
              }
            />
          </FormField>
          {podeGerenciar ? (
            <SecondaryButton
              label="Remover passo"
              onPress={() => setPassos((atual) => atual.filter((_, i) => i !== indice))}
            />
          ) : null}
        </View>
      ))}
      {podeGerenciar ? (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          <SecondaryButton
            label="Adicionar passo"
            onPress={() => setPassos((atual) => [...atual, { titulo: '', texto: '' }])}
          />
          <SecondaryButton label="Subir" onPress={() => onMover('up')} />
          <SecondaryButton label="Descer" onPress={() => onMover('down')} />
          <PrimaryButton
            label={salvando ? 'Salvando…' : 'Salvar tarefa'}
            loading={salvando}
            onPress={() =>
              onSalvar({
                nome,
                codigo,
                tela_referencia: tela || null,
                criterio_verificacao: criterio || null,
                youtube_url: youtube || null,
                opcional,
                guia_intro: intro,
                guia_passos: passos,
              })
            }
          />
          <SecondaryButton
            label={tarefa.ativa ? 'Desativar tarefa' : 'Reativar tarefa'}
            onPress={() => {
              if (
                tarefa.ativa &&
                !confirmar('A tarefa some da trilha. O progresso antigo permanece e o id interno não muda.')
              ) {
                return;
              }
              onSalvar({ ativa: !tarefa.ativa });
            }}
          />
        </View>
      ) : null}
    </View>
  );
}
