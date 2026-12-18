# D4SP — Relatório de Desempenho II

**Unidade curricular:** Sistemas de Apoio à Decisão — ISPGAYA, 2026/2027
**Entrega:** 2.º momento de avaliação (18/12/2026)
**Período analisado:** depois do 1.º marco (13/11/2026) até ao 2.º marco (18/12/2026)
**Equipa (cronograma):** Pedro Fevereiro, Mafalda Brandão, Mauro Correia, Jadir Resende, Leonardo Silva

---

## 1. Fontes e limitações

| Fonte | Encontrada? | Observações |
|---|---|---|
| Cronograma e WBS (`D4SP_Gantt.gan` e `D4SP_Gantt.png`) | **Sim**, fora do repositório, na pasta da UC, com data de 11/11/2026 | Base do planeado. O ficheiro **não foi atualizado** depois de 11/11: todas as tarefas a partir da 1.4 têm 0% de conclusão |
| `Planeamento_D4SP.xlsx` (indicado como fonte no Gantt) | **Não** | Não foi encontrado no repositório, na pasta da UC, nos Documentos nem nas Transferências |
| Relatório de Desempenho I | **Não** | O Gantt indica-o como fonte, mas não foi encontrado. Por isso não foi possível comparar com o que esse relatório registou |
| Histórico Git do repositório `Fevereiro2/sad_program` | Sim | Começa a **17/12/2026 às 21:35** (`1588f91`). O trabalho anterior a essa data não tem registo no Git |
| Repositório do website (`Projeto/d4sp`, remoto `gitegs.egsolutions.pt/EGSolutions/d4sp`) | Sim | 4 commits a 11/11/2026 |
| Código atual (commit `d668398`) e testes (documentos 02 e 05) | Sim | Evidência do que está efetivamente concluído |

**Regra seguida neste relatório:**

- Uma tarefa só é dada como concluída quando há um artefacto verificável.
- O **responsável** indicado é o previsto no cronograma.
- As contas Git que publicaram os commits estão identificadas, mas **o autor de um commit não prova quem fez o trabalho**. Um único commit pode juntar trabalho de várias pessoas. O commit `1fca6b5`, por exemplo, adicionou 29 ficheiros e 5353 linhas de uma vez.
- Sempre que a contribuição individual não pôde ser confirmada, isso está indicado.

## 2. Planeado e realizado

Os desvios são medidos face à data de fim planeada. "Evidência a" é a data do primeiro artefacto verificável encontrado. Os dias são corridos.

### 2.1 Pendentes do 1.º marco

| WBS | Tarefa | Responsável previsto | Fim planeado | Evidência | Estado | Desvio / nota |
|---|---|---|---|---|---|---|
| 1.4 | WBS e diagrama de Gantt | Pedro | 13/11 | `D4SP_Gantt.gan`/`.png` com data de 11/11 | Concluída | Sem desvio. O Gantt não foi atualizado depois |
| 1.5 | Website inicial | Leonardo | 13/11 | Repositório `d4sp`: commits de 11/11 das contas Pedro Fevereiro e maurocspt16 | Concluída (código) | Não há commits da conta de Leonardo. O endereço público do site não foi confirmado |
| 1.6 | Relatório de Desempenho I | Leonardo / Pedro | 13/11 | Não encontrado | **Sem evidência** | A equipa deve juntar o documento entregue |

### 2.2 Tarefas do período (fases 2.0 e 3.0)

| WBS | Tarefa | Responsável previsto | Planeado | Evidência | Estado | Desvio / nota |
|---|---|---|---|---|---|---|
| 2.1 | Requisitos funcionais e não funcionais | Mafalda | 16/11–27/11 | Documento 01 desta entrega (18/12); README com fluxo e critérios (17/12) | Concluída | Evidência a 18/12: **+21 dias** |
| 2.2 | Casos de uso e fluxos da aplicação | Mafalda / Mauro | 23/11–04/12 | Fluxo Conhecer → Simular → Interpretar → Partilhar no README (17/12) e no documento 01, secção 4 | Parcial | Não há diagramas de casos de uso. Evidência a 17/12: **+13 dias** |
| 2.3 | Critérios de aceitação e plano de testes | Leonardo / Mafalda | 30/11–11/12 | Critérios no documento 01, secção 5, e 74 casos executados no documento 02 (18/12) | Concluída | **+7 dias** |
| 2.4 | Relatório de especificação de requisitos | Mafalda / Leonardo | 07/12–18/12 | Documento 01 | Concluída | No prazo |
| 3.1 | Modelo de dados dos parques | Mauro | 23/11–04/12 | `database/`: esquema de 28 tabelas, seed e fontes dos dados (commits `50142c5` e `bda6bf5`, conta maurocspt16, 17/12). Esquema do servidor em `server/db/schema.sql` (`daab0ac`, conta Pedro Fevereiro, 17/12) | Concluída | **+13 dias**. Há dois esquemas que não estão integrados (documento 04, R03) |
| 3.2 | Protótipos das interfaces | Mauro / Leonardo | 30/11–11/12 | Interface React funcional com 4 separadores (`1fca6b5`, conta Pedro Fevereiro, 17/12) | Concluída como interface funcional | Não há protótipos ou maquetas separados. Contribuição individual não confirmada. **+6 dias** |
| 3.3 | Modelo AHP e cálculo de custos | Jadir | 01/12–18/12 | `shared/ahp.ts` (`1fca6b5`, conta Pedro Fevereiro), 6 testes unitários aprovados, resultado igual entre interface e API (COD-05) | Concluída | No prazo. **Não há commits da conta de Jadir**: a contribuição individual não pode ser confirmada pelo Git |
| M2 | 2.ª entrega | Todos | 18/12 | Documentos 01 a 05 desta pasta | Em entrega | Os documentos têm de ser revistos pela equipa antes da submissão |

### 2.3 Tarefas de implementação já iniciadas (fase 4.0)

| WBS | Tarefa | Responsável previsto | Planeado | Estado a 18/12 | Evidência |
|---|---|---|---|---|---|
| 4.1 | Base de dados, importação e pesquisa | Mauro | 07/12–23/12 | **Em curso, quase concluída.** BD SQLite do servidor em uso; importação JSON/CSV e pesquisa aprovadas pela interface. Falta integrar `database/` e as correções dos dados | Testes UI-RF4-*, UI-RF5-*; commits `daab0ac`, `50142c5`, `bda6bf5` |
| 4.2 | Autenticação, dashboard e interfaces | Mauro / Leonardo | 14/12–05/01 | **Em curso.** As interfaces existem; autenticação e dashboard ainda não existem na aplicação, apenas no esquema de `database/` | UI-RF1-01 e UI-RF2-01 reprovados |
| 4.3 | Simulação AHP, ranking e exportação | Jadir | 18/12–05/01 | **Adiantada.** Implementada e aprovada pela interface antes do início planeado | UI-RF6-*, UI-RF7-01/02/03 aprovados |

### 2.4 Trabalho fora do planeamento

| Trabalho | Conta Git | Data | Nota |
|---|---|---|---|
| Mapa e geolocalização dos parques (Leaflet e serviço Photon) | Mafalda Brandão (`1d45e7e`) | 17/12 | Não consta do WBS. Melhora a perceção da localização |
| Pesquisa das fontes dos dados dos parques (17 valores com fonte) | maurocspt16 (`bda6bf5`) | 17/12 | Contribui para o rigor da modelação |

## 3. Indicadores

| Indicador | Valor |
|---|---|
| Tarefas do período (2.1–2.4, 3.1–3.3) | 7 |
| Concluídas com evidência | 6 (2.1, 2.3, 2.4, 3.1, 3.2, 3.3) |
| Parciais | 1 (2.2: sem diagramas de casos de uso) |
| Concluídas dentro do prazo, segundo a evidência | 2 (2.4, 3.3) |
| Atraso médio das restantes 5 tarefas, segundo a evidência | ≈ 12 dias (21, 13, 7, 13, 6) |
| Requisitos funcionais aprovados pela interface | 5 de 7 (RF3–RF7) |
| Testes de aceitação | 62 aprovados, 9 reprovados, 1 bloqueado, 2 não executados (74 no total) |

Os atrasos medem a data da **evidência** e não a data real do trabalho. Como o Git só começa a 17/12, o trabalho feito antes dessa data e não registado aparece como atrasado. É o principal ponto a melhorar: registar o progresso de forma contínua.

## 4. Atividade por conta Git

| Conta | Commits (sem merges) | Conteúdo principal |
|---|---|---|
| Pedro Fevereiro | 6 | `1588f91` primeiro commit; `1fca6b5` aplicação completa (29 ficheiros); `014fe3f` README; `daab0ac` SQLite no servidor; `0ea57fa` e `b586baf` ajustes e base de dados |
| maurocspt16 | 2 | `50142c5` base de dados `database/`; `bda6bf5` fontes dos dados |
| Mafalda Brandão | 1 | `1d45e7e` mapa e geolocalização |
| Jadir Resende | 0 | A branch `jadir-dev` só contém merges da `main` |
| Leonardo Silva | 0 | Não há branch nem commits |

Esta tabela mede apenas a atividade no Git. A participação de Jadir Resende e de Leonardo Silva nas tarefas que lhes estavam atribuídas (3.3, 2.3, 2.4 e 3.2) **não pode ser confirmada nem negada** com as fontes disponíveis. A equipa deve registá-la com evidências próprias, como atas, documentos ou mensagens.

Os documentos 01 a 05 desta entrega foram preparados a 18/12/2026 **com apoio de uma ferramenta de IA (Claude Code)**, a pedido de um membro da equipa (conta maurocspt16), a partir do código, da base de dados e do cronograma. Os testes foram executados nesse dia. A equipa deve rever e validar o conteúdo antes da submissão.

## 5. Desvios e causas prováveis

| Desvio | Impacto | Ação corretiva |
|---|---|---|
| O cronograma não foi atualizado desde 11/11 | Não é possível acompanhar o progresso pelo Gantt | Atualizar a percentagem de conclusão das tarefas no `.gan` em cada semana |
| O histórico Git só começa a 17/12 | Não há rasto do trabalho anterior; os atrasos podem estar sobrestimados | Fazer commits frequentes por pessoa, em branch própria |
| Faltam RF1 e RF2 na aplicação | Dois requisitos do enunciado reprovados | Prioridade da tarefa 4.2 até 05/01 |
| Tecnologia diferente da indicada no enunciado (C#/WPF/SQL Server) | Risco na avaliação técnica | Confirmar com o docente se a alternativa web (TypeScript/Node/SQLite) é aceite |
| Duas bases de dados não integradas | Dados corrigidos não chegam à aplicação | Unificar o esquema ou migrar o servidor para `database/` (documento 04, R03) |
| Faltam o Relatório de Desempenho I e o `Planeamento_D4SP.xlsx` | Não é possível comparar com o 1.º marco | Juntar os documentos à pasta `docs/` |

## 6. Trabalho pendente até à entrega final (08/01/2027)

| Prioridade | Trabalho | WBS | Responsável previsto |
|---|---|---|---|
| Alta | Autenticação (login, perfis, proteção das rotas de escrita) | 4.2 | Mauro / Leonardo |
| Alta | Dashboard com indicadores | 4.2 | Mauro / Leonardo |
| Alta | Integrar a BD de `database/` (ou as suas correções) na aplicação | 4.1 | Mauro |
| Alta | Confirmar com os parques os 73 valores estimados | 3.1 / 4.1 | Equipa |
| Média | Validação da simulação na API (escala de Saaty, área ≥ 1, alternativas distintas) | 4.3 | Jadir |
| Média | Corrigir `npm test` para correr em Windows | 4.x | Equipa |
| Média | Histórico de simulações na interface e exportação a partir dele | 4.3 | Jadir |
| Média | Testes de aceitação finais e correções | 5.1 | Leonardo / Todos |
| Média | Manual de instalação, relatório final e artigo científico | 5.2 | Leonardo / Mafalda |
| Média | Instalação *easy-to-use* | 5.x | Analista / arquiteto |
| Baixa | Apresentação final e revisão de código II | 5.3 | Pedro / Todos |
