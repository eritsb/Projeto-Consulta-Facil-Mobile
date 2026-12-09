# Telas — Consulta Fácil Mobile

Mapa das telas do app: rota (Expo Router, em `app/`), arquivo da tela (em
`src/telas/`) e o que cada uma faz. Os arquivos de `app/` só reexportam a tela.

## Convenções

- Toda tela cobre carregando, erro (com "Tentar de novo"), vazio e sucesso.
- Telas não chamam `fetch`: usam `src/servicos`. URLs vêm de `src/servicos/config.ts`.
- Acessibilidade: `accessibilityLabel` e `accessibilityRole`, área de toque
  ≥ 44 px, nada depende só de cor; alto contraste e tamanho de fonte valem para
  todo o app (`src/tema/TemaContext.tsx`).
- Cada área é protegida por perfil (`AreaProtegida` em `src/contexto/rotas.tsx`):
  quem não tem o perfil volta para a entrada.
- Referência visual e funcional: versão web
  (`felipemitchell/Projeto-Consulta-Facil-Frontend`).

## Fluxos principais

1. Boas-vindas → Entrar/Criar conta → área do perfil (paciente, profissional ou admin).
2. **Paciente com IA:** Início → Pré-triagem → Assistente (chat ou triagem
   guiada) → especialidade sugerida → Agendar → clínica → profissional → data →
   horário → revisão → consulta criada e ligada à triagem.
3. **Paciente direto:** Início → especialidade → … → revisão.
4. Agendamentos → detalhes → reagendar ou cancelar.
5. Histórico → Minhas pré-triagens.
6. **Profissional:** Início → Agenda / Horários (cadastra a própria agenda) / Consultas.
7. **Admin:** Início (números e relatório) → Clínicas / Equipe / Especialidades.

---

## Entrada e autenticação

| Rota | Tela (`src/telas/…`) | O que faz | API |
|---|---|---|---|
| `app/index.tsx` | — | Lê a sessão salva e redireciona para a área do perfil ou para boas-vindas | — |
| `app/(auth)/boas-vindas.tsx` | `auth/TelasAuth.tsx` | Apresentação, botões Entrar e Criar conta | — |
| `app/(auth)/login.tsx` | `auth/TelasAuth.tsx` | E-mail e senha; leva à área do perfil | `POST /auth/login`, `GET /auth/perfil` |
| `app/(auth)/cadastro.tsx` | `auth/TelasAuth.tsx` | Cadastro de paciente com validação de CPF, telefone e data | `POST /pacientes` |
| `app/(auth)/esqueci-senha.tsx` | `auth/TelasAuth.tsx` | Pede o e-mail para recuperar a senha | ainda não existe no backend |
| `app/(auth)/email-enviado.tsx` | `auth/TelasAuth.tsx` | Confirmação do pedido de recuperação | — |

## Paciente (`app/paciente/`)

Abas: Início, Agendamentos, Histórico e Perfil. Dados compartilhados em
`src/contexto/PacienteContext.tsx`.

| Rota | Tela | O que faz | API |
|---|---|---|---|
| `inicio.tsx` | `paciente/Listas.tsx` | Próxima consulta, atalhos, especialidades e acesso à pré-triagem | catálogo e consultas |
| `pre-triagem.tsx` | `paciente/PreTriagem.tsx` | Apresentação ("Vamos entender o que você precisa"), relato por áudio e link para Minhas pré-triagens | `POST /audio/transcrever` |
| `assistente.tsx` | `paciente/Assistente.tsx` | Chat com a IA e pré-triagem guiada em cartões (sintomas, local, duração, dor 1–5, faixa etária); resultado com especialidade, confiança, justificativa, aviso de que não é diagnóstico e botão Agendar | `POST /triagens/chat`, `POST /triagens` |
| `triagens.tsx` | `paciente/Triagens.tsx` | Minhas pré-triagens: cada triagem salva com data, sintomas, especialidade sugerida, confiança e se virou consulta; agenda a partir de uma triagem ainda sem consulta | `GET /triagens/me` |
| `novo-agendamento.tsx` | `paciente/NovoAgendamento.tsx` | Especialidade → clínica → profissional → data → horário → revisão. Recebe `especialidade` e `triagem` da IA e liga a consulta à triagem | `POST /agendamentos` (com `id_triagem`) |
| `agendamentos.tsx` | `paciente/Listas.tsx` | Consultas futuras com filtros | `GET /agendamentos/paciente/{id}` |
| `consulta/[id].tsx` | `paciente/Consulta.tsx` | Detalhes, cancelar e reagendar | `PATCH /agendamentos/{id}/cancelar` |
| `reagendar/[id].tsx` | `paciente/Consulta.tsx` | Escolha da nova data | `GET /disponibilidades/profissional/{id}` |
| `horarios/[id].tsx` | `paciente/Consulta.tsx` | Horários livres do dia escolhido e confirmação | `POST /agendamentos` + cancelamento do anterior |
| `historico.tsx` | `paciente/Listas.tsx` | Consultas anteriores por período e atalho para Minhas pré-triagens | — |
| `notificacoes.tsx` | `paciente/Perfil.tsx` | Avisos gerados a partir das consultas, com lida/não lida | — |
| `perfil.tsx` | `paciente/Perfil.tsx` | Dados, troca de senha, acessibilidade, ajuda e sair | `GET/PUT /pacientes/{id}` |

Notificações no celular (`src/servicos/lembretes.ts`): aviso na hora ao
agendar, cancelar e reagendar, e lembretes 24 h e 1 h antes de cada consulta.

## Profissional (`app/profissional/`)

Abas: Início, Agenda, Horários, Consultas e Perfil. Dados em
`src/contexto/ProfissionalContext.tsx`.

| Rota | Tela | O que faz | API |
|---|---|---|---|
| `inicio.tsx` | `profissional/Painel.tsx` | Resumo do dia, próxima consulta e notificações | `GET /profissionais/{id}`, `GET /disponibilidades/profissional/{id}` |
| `agenda.tsx` | `profissional/Painel.tsx` | Semana com os horários livres e reservados | idem |
| `horarios.tsx` | `profissional/HorariosPerfil.tsx` | Cadastra, altera e exclui os próprios horários (data, início, fim, clínica) | `POST/PUT/DELETE /disponibilidades` |
| `consultas.tsx` | `profissional/Painel.tsx` | Lista de consultas com o nome do paciente | `GET /agendamentos/profissional/me` |
| `detalhes.tsx` | `profissional/Painel.tsx` | Detalhes da consulta; **confirmar** (o paciente é notificado) e cancelar | `GET /agendamentos/{id}`, `PATCH /agendamentos/{id}/confirmar`, `PATCH /agendamentos/{id}/cancelar` |
| `perfil.tsx` | `profissional/HorariosPerfil.tsx` | Dados do profissional, contato e sair | `PUT /profissionais/{id}` (só admin no backend) |

O profissional só vê, confirma e cancela consultas da própria agenda (o
backend responde `403` nas de outro médico). **Modo restrito:** se o backend
publicado ainda não tiver `GET /agendamentos/profissional/me`, o app monta as
consultas a partir dos horários reservados, sem o nome do paciente e sem
confirmar/cancelar.

## Administrador (`app/admin/`)

Abas: Início, Clínicas, Equipe e Especialidades.

| Rota | Tela | O que faz | API |
|---|---|---|---|
| `inicio.tsx` | `admin/InicioAdmin.tsx` | Totais, atividade recente e relatório em planilha (.xlsx) por período | leituras de todas as entidades |
| `clinicas.tsx` | `admin/ClinicasAdmin.tsx` | Lista, cadastro, edição, ativar/desativar clínicas | `/clinicas` |
| `equipe.tsx` | `admin/EquipeAdmin.tsx` | Profissionais (cadastro, edição, conselho) e grade de disponibilidade | `/profissionais`, `/disponibilidades` |
| `especialidades.tsx` | `admin/EspecialidadesAdmin.tsx` | Lista, cadastro, edição, ativar/desativar especialidades | `/especialidades` |
