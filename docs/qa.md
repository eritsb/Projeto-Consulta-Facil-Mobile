# QA manual — P4 (agendamentos, perfil e acessibilidade)

Roteiro para validar T23–T27 no app Expo. Não existe `npm test` no projeto;
a validação é manual, com backend real (`https://back-end-pi-ihs1.onrender.com`).

## Preparação

1. `npm install`
2. Copie `.env.example` para `.env` e confirme `EXPO_PUBLIC_API_URL`.
3. `npx expo start` e abra no Expo Go (SDK 58).
4. Tenha uma conta de paciente com pelo menos:
   - um agendamento futuro (`AGENDADO` ou `CONFIRMADO`);
   - um agendamento passado ou `REALIZADO`;
   - um agendamento `CANCELADO`.
5. Tenha à mão uma segunda sessão (web/Swagger) para simular conflitos de
   horário e cancelamentos concorrentes.

## 1. Login

1. Abra o app e entre com e-mail e senha válidos.
2. Feche e reabra o app.

**Esperado:** sessão restaurada, Início com o nome do paciente. Sem sessão,
o app redireciona para boas-vindas.

## 2. T23 — Meus Agendamentos

Rota: `app/(app)/agendamentos/index.tsx`

1. A partir do card “Próximo atendimento” no Início, abra os detalhes e toque
   em “Ver todos os meus agendamentos”. Alternativamente, no Perfil, toque em
   “Meus agendamentos”.
2. Confira as abas “Próximos”, “Realizados”, “Cancelados” e “Todos”.
3. Em “Próximos”, confirme a ordem do mais próximo para o mais distante.
4. Em “Todos”, confirme que os próximos vêm primeiro e os demais em ordem
   decrescente (mais recentes primeiro).
5. Toque em um card e em “Ver detalhes”.

**Esperado:**

- Cards com especialidade, profissional, clínica, data, horário, status e
  “Ver detalhes”.
- Contagens corretas nas abas.
- Toque no card abre T24.
- Estados de carregando, erro (com “Tentar novamente”) e vazio.
- Vazio: “Agendar atendimento” abre a escolha de especialidade com
  `reiniciar=1`.
- “Próximos” considera apenas `AGENDADO`/`CONFIRMADO` ainda não realizados.
- “Realizados” inclui `REALIZADO` e consultas ativas cujo horário já passou.
- Cabeçalho tem atalho para o Perfil (entrada provisória de T26).

## 3. T24 — Detalhes e cancelamento

Rota: `app/(app)/agendamentos/[id].tsx`

1. Abra um agendamento futuro ativo.
2. Confira especialidade, profissional, clínica, data, horário, status,
   observação e data da solicitação.
3. Toque em “Cancelar agendamento”.
4. No modal, toque em “Manter agendamento”.
5. Repita e confirme em “Sim, cancelar”.

**Esperado:**

- Modal de confirmação com data, horário, profissional e aviso de que a ação
  não pode ser desfeita.
- “Manter agendamento” fecha o modal sem alterar nada.
- Confirmação mostra toast de sucesso e atualiza o status para “Cancelado”.
- Após cancelar, os botões “Reagendar” e “Cancelar agendamento” somem.
- Em `CANCELADO`/`REALIZADO`, a tela explica que o registro não pode ser
  alterado.
- “Reagendar” aparece só para consultas futuras ativas.
- Erro de rede mostra toast de erro e mantém a tela.

### Testar 409

1. Abra os detalhes de um agendamento ativo.
2. Em outra sessão (Swagger ou web), cancele o mesmo agendamento.
3. No app, toque em “Cancelar agendamento” e confirme.

**Esperado:** mensagem informando que o agendamento já foi cancelado ou
realizado; a tela recarrega e passa a exibir o status atual.

## 4. T25 — Reagendar

Rota: `app/(app)/agendamentos/reagendar.tsx`

1. Abra um agendamento futuro ativo e toque em “Reagendar”.
2. Confira o resumo “Hoje: …” no subtítulo.
3. Selecione uma data e um horário.
4. Confirme no modal.

**Esperado:**

- Apenas horários `DISPONIVEL`, futuros e diferentes do horário atual.
- Horário selecionado mostra “Selecionado” (não depende só de cor).
- Modal resume o novo horário e explica a ordem: cria o novo, depois cancela
  o antigo.
- Botão fica desabilitado sem seleção e com indicador durante o envio.
- Sucesso volta para T23 com toast “Agendamento reagendado para …”.
- O novo agendamento aparece em “Próximos” e o antigo em “Cancelados”.

### Simular falha na criação

Opção A: carregue os horários, ocupe o horário escolhido em outra sessão e
confirme no app.

Opção B: ative o modo avião logo após abrir a confirmação.

**Esperado:** mensagem de erro, o agendamento antigo continua ativo e a tela
permite escolher outro horário. Nada é cancelado.

### Simular falha no cancelamento

1. Abra o reagendamento e escolha um horário.
2. Antes de confirmar, deixe a rede instável ou bloqueie a chamada
   `PATCH /agendamentos/{id}/cancelar` (proxy/DevTools).
3. Confirme.

**Esperado:** aviso de que o novo agendamento foi criado e o antigo continua
ativo; a tela **não** recria o novo agendamento e oferece:
- “Ver novo agendamento”;
- “Tentar cancelar o antigo novamente”;
- “Voltar para meus agendamentos”.

Se o cancelamento falhar com 409 (já cancelado), o app trata como sucesso.

## 5. T26 — Perfil

Rota: `app/(app)/perfil.tsx`

1. Abra o Perfil pelo atalho de T23 ou pela rota direta.
2. Confira nome, e-mail, CPF, telefone, data de nascimento e endereço.
3. Toque em “Editar dados”.
4. Teste validações:
   - nome com menos de 3 letras;
   - e-mail inválido;
   - telefone com menos de 10 dígitos;
   - data inválida (`31/02/2020`) e data futura.
5. Corrija e salve apenas um campo.

**Esperado:**

- CPF somente leitura.
- Mensagens de erro por campo, sem enviar a requisição.
- Apenas campos alterados vão no `PUT /pacientes/{id}`; `ativo` e `senha`
  nunca são enviados.
- Data convertida para ISO (`AAAA-MM-DD`) antes do envio.
- Sucesso mostra toast e atualiza a tela.
- “Nenhuma alteração para salvar.” quando nada mudou.
- 409 (e-mail/CPF duplicado) mostra mensagem amigável.
- “Privacidade” é texto informativo estático (não há endpoint).
- “Acessibilidade” abre T27.
- “Sair da conta” pede confirmação, encerra a sessão e volta para
  `/(auth)/boas-vindas`.

## 6. T27 — Acessibilidade

Rota: `app/(app)/acessibilidade.tsx`

1. Abra “Acessibilidade” pelo Perfil.
2. Alterne entre fonte Normal, Grande e Extra grande.
3. Ative e desative “Alto contraste”.
4. Ative e desative “Lembretes”.
5. Volte para T23/T24/T26 e confira os textos.
6. Feche o app completamente e reabra.

**Esperado:**

- Seleção de fonte indicada com “✓” e rótulo (não só cor).
- Textos das telas de T23–T27 crescem conforme a escala (1 / 1,15 / 1,3).
- Alto contraste usa texto/bordas fortes e fundo claro, mantendo legibilidade.
- Preferências persistem após reabrir (`consultaFacil.preferencias` no
  AsyncStorage).
- Falha de gravação mostra toast de erro.
- “Lembretes” apenas guarda a preferência; nenhum push é enviado por T27.

## 7. Acessibilidade assistiva

Ative VoiceOver (iOS) ou TalkBack (Android) e percorra T23–T27.

- [ ] Todos os botões, cards e links têm rótulo compreensível.
- [ ] Status são anunciados (“Status: Agendado”) e não dependem só de cor.
- [ ] Abas anunciam seleção (`accessibilityState.selected`).
- [ ] Horários anunciam “disponível/selecionado”.
- [ ] Modais recebem foco e podem ser fechados.
- [ ] Áreas de toque ≥ 44 × 44 px (links, chips, voltar, abas).
- [ ] Ordem de foco segue a leitura visual.
- [ ] Com fonte extra grande, nenhum texto essencial fica cortado.

## 8. Estados offline/erro/vazio

1. Abra T23 sem internet.
2. Abra T24 sem internet.
3. Abra T25 sem internet.
4. Abra T26 sem internet.
5. Force listas vazias (conta sem agendamentos e profissional sem horários).

**Esperado:** mensagens claras, ação “Tentar novamente” quando aplicável,
nenhuma tela em branco e nenhum dado antigo enganoso.

## 9. Logout

1. No Perfil, toque em “Sair da conta” e confirme.
2. Tente voltar para uma rota de `(app)` pelo histórico.

**Esperado:** sessão limpa, redirecionamento para boas-vindas e rotas
protegidas bloqueadas.

## Limitações conhecidas

- **Acessibilidade global:** fonte e contraste são aplicados nas telas do P4
  (T23–T27). Cabeçalho, componentes do P2 e demais telas ainda usam o tema
  fixo. A aplicação global depende de alinhamento com P1 (`app/_layout.tsx`) e
  P2 (`src/componentes`, `src/tema`).
- **Nome/e-mail no cabeçalho:** o `AuthContext` não expõe atualização de
  usuário. A sessão salva é atualizada com `salvarSessao`, mas o cabeçalho só
  reflete a mudança ao reabrir o app. Depende de ajuste do P1.
- **Entradas de T23/T26 no Início:** o `InicioTela` (P2) não tem atalhos.
  Enquanto isso, o acesso é: Início → card do próximo atendimento → detalhes →
  “Ver todos os meus agendamentos” → Perfil; ou Perfil → “Meus agendamentos”.
- **Reagendamento:** não existe endpoint dedicado. O app compõe
  `POST /agendamentos` + `PATCH /agendamentos/{id}/cancelar`. Se o cancelamento
  falhar depois da criação, o novo é mantido e o antigo continua ativo.
- **Telefone:** ao apagar o campo, o app envia string vazia para o backend.
  Se o backend rejeitar, a mensagem de erro é exibida e nada é alterado.
- **Privacidade:** texto estático; não há endpoint nem tela de configuração.
- **Lembretes:** a preferência é persistida, mas o envio de notificações é do
  P3 e depende da integração de push.
- **Sem `npm test`:** a validação é manual; lint, typecheck e `expo-doctor`
  cobrem apenas análise estática.

## Registro de execução

| Data | Responsável | Fluxo | Resultado | Observações |
|---|---|---|---|---|
|  |  | 1–9 |  |  |
