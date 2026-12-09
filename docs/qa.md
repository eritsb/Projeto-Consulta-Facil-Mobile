# Roteiro de testes (QA manual)

Validação manual do app com o backend publicado
(`https://projeto-consulta-facil-backend.onrender.com`). O mobile não tem
testes automatizados; `npm run lint`, `npm run typecheck` e `npx expo-doctor`
cobrem a análise estática. O backend tem `npm test` (66 testes) e CI.

## Preparação

1. Instale o **APK** (ver README, "Instalando o APK") ou rode no **Expo Go**
   (`npm install` e `npx expo start`).
2. Abra `…/api-docs` uns minutos antes: o Render gratuito "dorme" e a primeira
   resposta pode levar cerca de 1 minuto.
3. Tenha uma conta de **paciente**, uma de **profissional** e uma de **admin**
   (as de profissional e admin estão no README do backend).
4. Confira se há horários livres futuros (Swagger: `GET /disponibilidades`).

Marque cada item como ✅ ou ❌ e anote o problema no registro do final.

## 1. Acesso

- [ ] Boas-vindas → Entrar com conta válida leva à área do perfil certo.
- [ ] Senha errada mostra mensagem, sem travar a tela.
- [ ] Criar conta de paciente valida CPF, telefone e data e entra no app.
- [ ] Fechar e reabrir o app mantém a sessão.
- [ ] Sair da conta volta para boas-vindas; voltar pelo histórico não reabre a área.

## 2. Pré-triagem com IA (paciente)

- [ ] Início → pré-triagem abre "Vamos entender o que você precisa", com o aviso
      de que não substitui avaliação profissional.
- [ ] **Chat:** uma pergunta livre ("estou com dor de cabeça há 3 dias") recebe
      resposta da IA e sugestão de especialidade com botão para agendar.
- [ ] **Triagem guiada:** sintomas → local → duração → dor 1–5 → faixa etária →
      observações. O resultado mostra especialidade, barra de confiança,
      justificativa e "não é diagnóstico".
- [ ] Dor 5 com falta de ar ou dor no peito mostra alerta e atalho para o SAMU (192).
- [ ] **Áudio:** gravar, parar e enviar; o texto transcrito vai para o assistente.
- [ ] Sem internet, o chat mostra erro com opção de tentar de novo.

## 3. Pré-triagem → agendamento

- [ ] No resultado, "Agendar X" abre o agendamento já na especialidade X.
- [ ] Escolher clínica, profissional, data e horário; a revisão mostra tudo antes
      de confirmar.
- [ ] Após confirmar, a consulta aparece em Agendamentos.
- [ ] Histórico → **Minhas pré-triagens** mostra a triagem com "✓ Consulta AG-…"
      e "Ver consulta" abre a consulta (vínculo `id_triagem`).
- [ ] Uma triagem ainda sem consulta mostra "Agendar" e leva ao agendamento.
- [ ] Conta sem triagens mostra o estado vazio com "Fazer pré-triagem".

## 4. Consultas do paciente

- [ ] Agendamentos lista as futuras, mais próximas primeiro.
- [ ] Detalhes → Cancelar pede confirmação e muda o status para cancelado.
- [ ] Reagendar mostra só horários livres e futuros; o novo aparece e o antigo
      fica cancelado.
- [ ] Histórico filtra por período.
- [ ] Perfil: editar dados salva; e-mail inválido é recusado antes de enviar.

## 5. Notificações no celular

- [ ] Na primeira consulta agendada, o celular pede permissão de notificação.
- [ ] Ao agendar aparece **"Consulta agendada ✅"** com especialidade, data e hora.
- [ ] Ao cancelar aparece **"Consulta cancelada"**; ao reagendar, **"Consulta reagendada 📅"**.
- [ ] Uma consulta marcada para daqui a pouco mais de 1 hora gera o lembrete
      **"Sua consulta é daqui a 1 hora"** no horário certo, com o app fechado.
- [ ] Negando a permissão, agendar continua funcionando (só sem aviso).
- [ ] O sino do app (Notificações) lista os avisos e marca como lidos.

## 6. Profissional

- [ ] Início mostra o resumo do dia; sem consultas, mostra estado vazio.
- [ ] **Horários → + Adicionar:** cria um horário na própria agenda.
- [ ] Editar data/horário e excluir um horário sem consulta funciona.
- [ ] Horário com fim antes do início é recusado com mensagem.
- [ ] Consultas lista as consultas da própria agenda com o nome do paciente.
- [ ] Detalhes → **Confirmar** muda a situação para confirmada; o paciente vê
      "Consulta confirmada" nas notificações do backend (`GET /notificacoes`).
- [ ] Detalhes → Cancelar pede confirmação e libera o horário.
- [ ] Consulta já confirmada não mostra "Confirmar" de novo.

## 7. Administrador

- [ ] Início mostra totais e atividade; o relatório gera e compartilha a planilha.
- [ ] Clínicas, Equipe e Especialidades: cadastrar, editar, ativar e desativar.
- [ ] Equipe: a grade de disponibilidade liga e desliga horários; reservado não
      pode ser removido.
- [ ] Especialidade desativada some do agendamento do paciente.

## 8. Acessibilidade

- [ ] Perfil → acessibilidade: fonte maior e alto contraste valem em todo o app
      e continuam depois de reabrir.
- [ ] Com TalkBack/VoiceOver, botões, cartões e abas têm rótulo compreensível.
- [ ] Status não dependem só de cor (texto junto).
- [ ] Áreas de toque de pelo menos 44 × 44 px; botão voltar do Android fecha
      formulários antes de sair da tela.

## 9. Erro, vazio e offline

- [ ] Sem internet, cada tela mostra mensagem clara e "Tentar de novo", sem
      tela em branco.
- [ ] Listas vazias têm texto explicando o que fazer.

## Limitações conhecidas

- Se o backend publicado não tiver `GET /agendamentos/profissional/me`, o
  profissional cai no modo restrito (sem nome do paciente e sem ações).
- Recuperação de senha ainda não existe no backend.
- Notificações são locais; não há push enviado pelo servidor. Uma consulta
  cancelada pelo admin só atualiza os lembretes quando o app recarrega.
- O APK é só para Android; no iPhone, usar o Expo Go.

## Registro de execução

| Data | Responsável | Seções | Resultado | Observações |
|---|---|---|---|---|
|  |  | 1–9 |  |  |
