# Relatório de testes — 14/12/2026

Build de teste do app Consulta Fácil Mobile e verificações feitas antes e
depois de enviá-lo ao EAS.

## Build avaliado

| Item | Valor |
| --- | --- |
| Commit | `b9795ec` (igual à `origin/main`) |
| Perfil EAS | `preview` (APK, distribuição interna) |
| Versão | 1.0.0 (versionCode 5) |
| Build ID | `81cf9839-036a-4db3-87a8-45ef4b8eb8d3` |
| Logs / download | https://expo.dev/accounts/eritsb/projects/consulta-facil/builds/81cf9839-036a-4db3-87a8-45ef4b8eb8d3 |
| Situação na emissão deste relatório | Na fila do EAS (`IN_QUEUE`) |

## 1. Análise estática

| Teste | Comando | Resultado |
| --- | --- | --- |
| Lint | `npm run lint` | ✅ Passou, sem erros nem avisos |
| Tipagem | `npm run typecheck` | ✅ Passou, sem erros |
| Saúde do projeto Expo | `npx expo-doctor` | ⚠️ 1 verificação falhou: 4 pacotes com patch pendente |

Pacotes com patch pendente (`npx expo install --check`):

| Pacote | Instalado | Esperado |
| --- | --- | --- |
| expo | 58.1.2 | ~58.1.3 |
| expo-file-system | 58.0.17 | ~58.0.18 |
| expo-router | 58.0.35 | ~58.1.0 |
| react-native | 0.88.1 | 0.88.2 |

Não impede o build. Recomendação: rodar `npx expo install --fix` em um PR
separado e testar de novo.

## 2. Teste de fumaça da API (backend publicado)

Só leitura, sem login e sem gravar dados, em
`https://projeto-consulta-facil-backend.onrender.com`.

| Endpoint | Esperado | Obtido | Resultado |
| --- | --- | --- | --- |
| `GET /api-docs/` | 200 | 200 (primeira chamada em ~17 s: o servidor estava parado) | ✅ |
| `GET /especialidades` | 200 + lista | 200, 6 especialidades | ✅ |
| `GET /clinicas` | 200 + lista | 200, 4 clínicas | ✅ |
| `GET /profissionais` | 200 + lista | 200, 11 profissionais | ✅ |
| `GET /disponibilidades` | 200 + lista | 200, 1069 horários | ✅ |
| `GET /agendamentos` sem token | 401 | 401 | ✅ |
| `GET /auth/perfil` sem token | 401 | 401 | ✅ |
| `GET /triagens` sem token | 401 | 401 | ✅ |

Horários livres a partir de hoje: **590**, de 14/12 a **24/12/2026**, com os
11 profissionais. Depois de 24/12 não há horários livres: para testar
agendamento depois disso, é preciso cadastrar horários novos pelo admin.

## 3. Testes funcionais no aparelho (QA manual)

**Não executados.** Exigem o APK instalado num celular ou emulador Android,
com as contas de teste. Use o roteiro em [`docs/qa.md`](../docs/qa.md), seções 1 a 9:

1. Acesso
2. Pré-triagem com IA
3. Pré-triagem → agendamento
4. Consultas do paciente
5. Notificações
6. Profissional
7. Administrador
8. Acessibilidade
9. Erro, vazio e offline

Anote os resultados (✅/❌) na tabela abaixo.

## Registro de execução manual

| Data | Aparelho / Android | Seção | Item | Resultado | Observação |
| --- | --- | --- | --- | --- | --- |
| | | | | | |

## Conclusão

- Análise estática verde; só restam os patches de dependências.
- Backend no ar, com dados e autenticação respondendo como esperado.
- Agendamento só pode ser testado até 24/12/2026 sem cadastrar horários novos.
- A aprovação final depende do QA manual no aparelho com o APK deste build.
