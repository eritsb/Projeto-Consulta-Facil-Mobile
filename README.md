# Consulta Fácil Mobile

App mobile do **Consulta Fácil**, feito em **React Native + Expo**, para rodar no
**Expo Go**. Ele reúne em um só aplicativo as três áreas da plataforma:

- **Paciente**: encontra especialidades, clínicas e profissionais, agenda,
  remarca e cancela consultas e conversa com o assistente de pré-triagem com IA.
- **Profissional**: acompanha a agenda do dia, as consultas e os próprios
  horários de atendimento.
- **Administrador**: acompanha os números da plataforma, exporta relatórios e
  gerencia clínicas, equipe e especialidades.

O visual, os textos e as regras seguem a versão web do projeto
([Projeto-Consulta-Facil-Frontend](https://github.com/felipemitchell/Projeto-Consulta-Facil-Frontend)),
e todos os dados vêm do backend
([Projeto-Consulta-Facil-Backend](https://github.com/eritsb/Projeto-Consulta-Facil-Backend)).

## Stack

| Tecnologia | Uso |
|---|---|
| Expo SDK 58 + React Native 0.88 | base do app (roda no Expo Go) |
| TypeScript (strict) | todo o código em `.ts` / `.tsx` |
| Expo Router | navegação por arquivos em `app/` |
| expo-audio | gravação do relato em áudio |
| expo-secure-store | sessão (token) guardada com segurança |
| expo-file-system + expo-sharing | relatório `.xlsx` do administrador |
| expo-linear-gradient | gradientes do layout |

- Backend: `https://projeto-consulta-facil-backend.onrender.com`
- Documentação da API (Swagger): `https://projeto-consulta-facil-backend.onrender.com/api-docs/`

## Funcionalidades

### Acesso

- Boas-vindas, login único para os três perfis, cadastro de paciente e
  recuperação de senha.
- Depois do login, cada perfil vai direto para a sua área; rotas de outro
  perfil redirecionam para a área certa.
- Sessão salva no aparelho; token expirado volta para o login.

### Paciente

- **Início**: próxima consulta, atalhos e acesso à pré-triagem.
- **Novo agendamento**: especialidade → clínica → profissional → data →
  horário → revisão, com `POST /agendamentos`. Quando vem do resultado da
  pré-triagem, a consulta fica ligada à triagem (`id_triagem`).
- **Agendamentos e histórico**: filtros, detalhes, remarcação e cancelamento.
- **Minhas pré-triagens**: cada triagem salva na conta (`GET /triagens/me`),
  com sintomas, especialidade sugerida, confiança e a consulta ligada; uma
  triagem sem consulta pode ser agendada dali.
- **Perfil**: edição dos dados, troca de senha e preferências de
  acessibilidade (alto contraste e tamanho da fonte).
- **Notificações no app**: lembretes e avisos gerados a partir das consultas.
- **Notificações no celular** (locais, `expo-notifications`): aviso na hora
  ao agendar, cancelar ou reagendar, e lembretes 24 h e 1 h antes de cada
  consulta. Funcionam no Expo Go e no APK, com o app aberto ou fechado.

### Assistente Consulta Fácil (IA)

Chat com o assistente virtual, no lugar das perguntas por escrito da
pré-triagem:

- **Conversa livre** respondida pela IA do backend (`POST /triagens/chat`),
  que orienta qual especialidade procurar, com botão para agendar.
- **Pré-triagem guiada** em cartões dentro do chat: sintomas, parte do corpo,
  há quanto tempo, **nível de dor de 1 a 5** e faixa etária (calculada pela
  data de nascimento do cadastro). A análise é feita em `POST /triagens`, que
  devolve a especialidade sugerida, a confiança e a justificativa. O botão
  "Agendar" do resultado abre o agendamento já filtrado e liga a triagem à
  consulta (fluxo Paciente → Pré-triagem → IA → Especialidade → Profissional
  → Agendamento).
- **Áudio**: o paciente fala o que está sentindo e o texto é transcrito em
  `POST /audio/transcrever`.
- **Atalhos**: agendar consulta, ver minhas consultas, encontrar clínica e
  orientação de saúde.
- Alerta e atalho para o **SAMU (192)** em sinais de emergência.

> A orientação do assistente não é diagnóstico e não substitui a avaliação de
> um profissional de saúde.

### Profissional

- **Início**: resumo do dia, próxima consulta e notificações.
- **Agenda**: calendário com os dias que têm consulta ou horário livre.
- **Horários**: adicionar, editar e excluir a própria disponibilidade.
- **Consultas**: lista com filtros e detalhes de cada atendimento, com o nome
  do paciente; o profissional **confirma** ou cancela a consulta e o paciente
  recebe a notificação de confirmação.
- **Perfil**: dados profissionais (campos bloqueados com 🔒), telefone e e-mail.

### Administrador

- **Início**: totais da plataforma, atividade recente e **relatório `.xlsx`**
  por período (7 dias, mês atual ou personalizado).
- **Clínicas**: cadastrar, editar, ativar e desativar.
- **Equipe**: cadastrar e editar profissionais e montar a **grade semanal de
  disponibilidade** (próximas 4 semanas).
- **Especialidades**: cadastrar, editar, ativar e desativar.

### Acessibilidade

- `accessibilityLabel` e `accessibilityRole` nos elementos interativos.
- Áreas de toque de pelo menos 44 px.
- Status sempre com texto ou símbolo além da cor.
- Tema de alto contraste e ajuste do tamanho da fonte.
- Botão voltar do Android fecha formulários e janelas antes de sair da tela.

## Instalando o APK (Android)

O APK de teste é gerado no EAS Build (perfil `preview` do `eas.json`) e fica
em [expo.dev/accounts/eritsb/projects/consulta-facil/builds](https://expo.dev/accounts/eritsb/projects/consulta-facil/builds).

1. Abra a página do build mais recente no celular Android (ou leia o QR code
   dela) e toque em **Install** para baixar o APK.
2. Permita a instalação de apps de fontes desconhecidas, se o Android pedir.
3. Abra o **Consulta Fácil** e entre com uma conta. O APK já usa a API
   publicada no Render.

Para gerar um novo APK (precisa de conta Expo com acesso ao projeto):

```bash
npx eas-cli login
npx eas-cli build -p android --profile preview
```

> A API está no plano gratuito do Render: depois de um tempo parada, a
> primeira requisição pode levar cerca de 1 minuto.

## Contas de teste

O app tem contas de demonstração para as três áreas (paciente, profissional e
administrador). As credenciais são enviadas junto com a entrega do projeto e
não ficam no repositório. Também é possível criar uma conta de paciente pelo
próprio app ("Criar conta").

## Rodando no Expo Go

Requisitos: Node.js 22+, npm e o app **Expo Go (SDK 58)** no celular.

```bash
npm install
cp .env.example .env
npx expo start
```

1. Abra o **Expo Go** no celular.
2. Escaneie o QR code do terminal (Android pelo Expo Go, iOS pela câmera).
3. Entre com uma conta ou crie um cadastro de paciente.

Se o celular e o computador não estiverem na mesma rede:

```bash
npm run start:tunnel
```

Para uma prévia no navegador: `npm run web` (gravação de áudio e
compartilhamento de arquivos funcionam melhor no celular).

> As notificações do app são locais e funcionam no Expo Go. Push remoto
> (enviado pelo servidor) não funciona no Expo Go a partir do SDK 53.

## Variáveis de ambiente

```env
EXPO_PUBLIC_API_URL=https://projeto-consulta-facil-backend.onrender.com
EXPO_PUBLIC_IA_URL=
EXPO_PUBLIC_TRIAGEM_URL=
EXPO_PUBLIC_NOTIFICACOES_URL=
EXPO_PUBLIC_RECUPERACAO_URL=
```

Só `EXPO_PUBLIC_API_URL` é usada hoje; sem ela, o app usa o endereço acima.
Nunca commite o `.env`.

## Scripts

| Comando | O que faz |
|---|---|
| `npm start` | inicia o Expo |
| `npm run start:tunnel` | inicia o Expo com túnel (redes diferentes) |
| `npm run web` | abre a prévia no navegador |
| `npm run lint` | ESLint |
| `npm run typecheck` | checagem de tipos do TypeScript |
| `npm run doctor` | `expo-doctor` (compatibilidade com o SDK) |

Dependências nativas sempre com `npx expo install <pacote>`.

## Estrutura

```text
app/                      rotas (Expo Router), só reexportam as telas
  (auth)/                 boas-vindas, login, cadastro, recuperação
  paciente/               início, agendamentos, histórico, perfil,
                          notificações, novo agendamento, pré-triagem,
                          assistente, consulta/[id], reagendar/[id]
  profissional/           início, agenda, horários, consultas, perfil, detalhes
  admin/                  início, clínicas, equipe, especialidades
src/
  componentes/            botões, campos, folhas, abas, cartões, notificações
  contexto/               AuthContext, PacienteContext, ProfissionalContext e
                          AreaProtegida (rotas por perfil)
  servicos/               chamadas à API e regras de dados
    http.ts               cliente HTTP
    config.ts             URLs via EXPO_PUBLIC_*
    triagem.ts            chat com IA, pré-triagem e transcrição
    lembretes.ts          notificações no celular (avisos e lembretes)
  telas/                  telas por perfil: auth/, paciente/, profissional/, admin/
  tema/                   cores, alto contraste, tamanho da fonte e estilos
docs/                     telas, contrato da API, integrações e QA
relatorios-de-teste/      relatórios de testes de cada build
```

Regras de camada: telas não chamam `fetch` diretamente (sempre por
`src/servicos`), URLs vêm de `config.ts` e toda tela cobre carregando, erro,
vazio e sucesso. Detalhes em `AGENTS.md`.

## Endpoints usados

| Área | Endpoints |
|---|---|
| Acesso | `POST /auth/login`, `GET /auth/perfil`, `POST /pacientes` |
| Catálogo | `GET /especialidades`, `/clinicas`, `/profissionais`, `/disponibilidades` |
| Paciente | `GET/PUT /pacientes/{id}`, `GET /agendamentos/paciente/{id}`, `POST /agendamentos` (com `id_triagem` opcional), `PATCH /agendamentos/{id}/cancelar` (remarcar = novo agendamento + cancelamento do anterior) |
| Assistente | `POST /triagens/chat`, `POST /triagens`, `GET /triagens/me`, `POST /audio/transcrever` |
| Profissional | `GET /profissionais/{id}`, `PUT /profissionais/{id}`, `GET /disponibilidades/profissional/{id}`, `POST/PUT/DELETE /disponibilidades` (só na própria agenda), `GET /agendamentos/profissional/me`, `GET /agendamentos/{id}`, `PATCH /agendamentos/{id}/confirmar` e `/cancelar` (só consultas da própria agenda) |
| Administrador | cadastro e edição de `/clinicas`, `/profissionais` e `/especialidades`; `POST`/`DELETE` de `/disponibilidades`; leitura de `/pacientes`, `/administradores` e `/agendamentos` |

## Limitações atuais do backend

- **Profissional em servidor antigo**: se o backend publicado ainda não tiver
  `GET /agendamentos/profissional/me`, o app mostra as consultas a partir dos
  horários reservados (modo restrito), sem o nome do paciente e sem
  confirmar/cancelar.
- **Recuperação de senha**: `POST /recuperar-senha` ainda não existe.
- **Notificações**: os avisos no celular são locais (gerados pelo app). As
  rotas `/notificacoes` do backend e o push remoto ainda não estão
  integrados; uma consulta cancelada pelo admin só atualiza os lembretes
  quando o app recarrega as consultas.

Mais detalhes em `docs/integracoes-pendentes.md`.

## Documentação

- `docs/telas.md`: especificação das telas.
- `docs/api.md`: contrato dos endpoints do backend.
- `docs/integracoes-pendentes.md`: o que já está integrado e o que falta.
- `docs/qa.md`: roteiro de testes.
- `relatorios-de-teste/`: resultados dos testes de cada build.
- `AGENTS.md`: regras para quem contribui.
- `CONTRIBUTING.md`: fluxo de branches, commits e PRs.

## Time

| Integrante | GitHub |
|---|---|
| Ericha Barbosa | [@eritsb](https://github.com/eritsb) |
| Kennedy Veras | [@Kverasz](https://github.com/Kverasz) |
| Felipe Mitchell | [@felipemitchell](https://github.com/felipemitchell) |
| Flávio Gonçalves | [@flavinhogs](https://github.com/flavinhogs) |

## Licença

Distribuído sob a licença descrita em `LICENSE`.
