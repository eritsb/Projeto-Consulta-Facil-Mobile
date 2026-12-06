# Integrações pendentes

O app usa só a API publicada em `EXPO_PUBLIC_API_URL`
(`https://projeto-consulta-facil-backend.onrender.com`), igual à versão web
(`felipemitchell/Projeto-Consulta-Facil-Frontend`). O que o backend ainda não
oferece fica no aparelho ou mostra uma mensagem clara, como na web.

## Variáveis

```env
EXPO_PUBLIC_API_URL=https://projeto-consulta-facil-backend.onrender.com
EXPO_PUBLIC_IA_URL=
EXPO_PUBLIC_TRIAGEM_URL=
EXPO_PUBLIC_NOTIFICACOES_URL=
EXPO_PUBLIC_RECUPERACAO_URL=
```

As quatro últimas já são lidas em `src/servicos/config.ts`, mas nenhuma tela
depende delas ainda.

## Situação atual

| Funcionalidade | Onde está | Situação |
|---|---|---|
| Chat com IA | `src/servicos/triagem.ts` → `conversarComAssistente` (`POST /triagens/chat`); tela `src/telas/paciente/Assistente.tsx` | **integrado** |
| Pré-triagem guiada (sintomas, local, duração, nível de dor 1–5, faixa etária) | `analisarTriagem` (`POST /triagens`) | **integrado**: a IA sugere a especialidade e o backend grava a recomendação |
| Transcrição de áudio | `transcreverAudio` (`POST /audio/transcrever`, campo `audio`) | **integrado** no microfone do chat e na tela "Falar sobre o que estou sentindo" |
| Histórico de triagens | `listarMinhasTriagens` (`GET /triagens/me`) | serviço pronto, ainda sem tela |
| Notificações | `src/servicos/notificacoes.ts` | o app ainda gera as notificações a partir das consultas; o backend já tem `GET /notificacoes`, `PATCH /notificacoes/lidas` e `PATCH /notificacoes/{id}/lida` |
| Recuperar senha | `src/servicos/autenticacao.ts` → `pedirRecuperacaoSenha` | o backend não tem `POST /recuperar-senha` (responde 404) |

Quando um endpoint novo existir, implemente o `fetch` dentro do serviço
correspondente em `src/servicos/` sem alterar as telas.
