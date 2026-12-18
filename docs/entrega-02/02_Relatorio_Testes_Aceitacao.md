# D4SP — Relatório de Testes de Aceitação

**Unidade curricular:** Sistemas de Apoio à Decisão — ISPGAYA, 2026/2027
**Entrega:** 2.º momento de avaliação (18/12/2026)
**Versão testada:** commit `d668398`, com o mesmo conteúdo que `origin/main` (`e52b823`)
**Execução:** 17/12/2026, 23:59 a 18/12/2026, 00:07 (hora local), numa cópia isolada do repositório (ver documento 05)
**Critérios de aceitação:** definidos no documento 01, secção 5

---

## 1. Método

Os testes foram executados em quatro camadas. A camada diz o que cada resultado prova.

| Camada | Como foi testado | O que prova |
|---|---|---|
| **Interface** | Chrome 158 sem interface gráfica, comandado de forma automática através do protocolo DevTools. Foram feitas as mesmas ações que um utilizador (escrever, clicar, escolher ficheiros, descarregar) | A funcionalidade funciona para o utilizador final |
| **API** | Pedidos HTTP diretos ao servidor Express | O servidor aplica as regras, independentemente da interface |
| **Código** | Testes unitários (`node:test`), verificação de tipos e compilação | O motor AHP e a camada de dados estão corretos em isolamento |
| **Base de dados** | Instruções SQL diretas na base de `database/`, reconstruída numa cópia | O esquema protege a integridade dos dados |

**A camada da base de dados testa a BD de `database/`, que a aplicação ainda não usa.** A aplicação grava em `server/data/d4sp.db`, que tem um esquema próprio. Por isso:

- um teste de BD aprovado (por exemplo BD-RF1-03, sobre palavras-passe com hash) mostra que o modelo de dados suporta o requisito;
- não mostra que a funcionalidade existe na aplicação;
- da mesma forma, um resultado do motor AHP ou da API não comprova o funcionamento pela interface.

Só a camada **Interface** confirma o requisito do ponto de vista do utilizador.

**Classificação dos resultados:**

| Estado | Quando é atribuído |
|---|---|
| **Aprovado** | O teste foi executado e o resultado correspondeu ao esperado |
| **Reprovado** | O teste foi executado e o resultado não correspondeu ao esperado, incluindo funcionalidades inexistentes |
| **Bloqueado** | Não foi possível executar porque falta uma pré-condição |
| **Não executado** | Não foi executado neste ensaio (o motivo está indicado) |

**Isolamento:**
- Os testes correram sobre um clone do repositório numa pasta temporária, com o servidor na porta 3901.
- A geolocalização externa (Photon) foi desativada.
- A base de dados de `database/` foi reconstruída para um ficheiro novo.
- As bases originais não foram abertas em escrita. O hash do `database/d4sp.db` original é igual antes e depois (`ece47656…`).
- Os scripts de automação ficaram fora da entrega.

**Dados de teste** (criados só na cópia isolada):

| Ficheiro | Conteúdo |
|---|---|
| `import_valido.json` | 1 parque válido |
| `import_valido.csv` | 1 parque válido, separador `;` |
| `import_invalido.csv` | Zona geográfica = 9 (máx. 5) |
| `import_invalido.json` | JSON truncado |

Os parques de teste da API usaram ids com o prefixo `t-` e `imp-`.

## 2. Resumo

### 2.1 Por camada

| Camada | Aprovado | Reprovado | Bloqueado | Não executado | Total |
|---|---|---|---|---|---|
| Interface | 15 | 2 | 1 | 2 | 20 |
| API | 30 | 6 | 0 | 0 | 36 |
| Código | 4 | 1 | 0 | 0 | 5 |
| Base de dados | 13 | 0 | 0 | 0 | 13 |
| **Total** | **62** | **9** | **1** | **2** | **74** |

### 2.2 Por requisito

| Requisito | Aprovado | Reprovado | Bloqueado | Não executado |
|---|---|---|---|---|
| RF1 | 3 | 3 | 1 | 0 |
| RF2 | 1 | 1 | 0 | 0 |
| RF3 | 17 | 0 | 0 | 1 |
| RF4 | 9 | 0 | 0 | 0 |
| RF5 | 8 | 1 | 0 | 0 |
| RF6 | 16 | 3 | 0 | 0 |
| RF7 | 4 | 0 | 0 | 1 |
| Geral | 4 | 1 | 0 | 0 |

> **Nota:** os 3 aprovados do RF1 e o aprovado do RF2 são todos da camada **Base de dados**: BD-RF1-01/02/03 e BD-RF2-01. Mostram que o esquema de `database/` suporta utilizadores e indicadores, mas essa base não está ligada à aplicação. **Pela interface e pela API, o RF1 e o RF2 foram reprovados.**

### 2.3 Conclusões

- **RF3 (registo), RF4 (importação), RF5 (pesquisa), RF6 (simulação) e RF7 (exportação) foram aprovados pela interface.** Para cada um foi testado pelo menos um caso válido e um inválido.
- **RF1 (autenticação) e RF2 (dashboard) foram reprovados.** Não existem na aplicação. A base de dados de `database/` tem o suporte necessário, mas não está ligada.
- **Validação da simulação na API:** foram reprovados três casos.
  - Comparação de 1000, fora da escala de Saaty (API-RF6-10).
  - Área negativa, convertida silenciosamente em 0 (API-RF6-11).
  - Parque repetido nas alternativas (API-RF6-12).

  Pela interface, estes valores são limitados pelos controlos do formulário. Pela API, são aceites.
- **Pesquisa:** distingue acentos. "guimaraes" não encontra Guimarães (API-RF5-05). É um requisito desejável e não obrigatório.
- **`npm test`:** falha no Windows por causa da sintaxe do script (COD-01). Os testes em si passam (COD-02).

## 3. Casos de teste

Estes casos foram executados de forma automática e os resultados observados foram copiados sem edição dos ficheiros de resultados (`evidencias/resultados/`). As capturas de ecrã e os ficheiros exportados pela interface estão em `evidencias/`.

### RF1 — Autenticação

| ID | Req. | Camada | Pré-condições | Passos | Dados de entrada | Resultado esperado | Resultado observado | Estado | Evidência |
|---|---|---|---|---|---|---|---|---|---|
| UI-RF1-01 | RF1 | Interface | Cópia isolada a correr em :3901; 9 parques do seed; Chrome 158 headless | Abrir a aplicação no browser; procurar um ecrã de início de sessão | Abrir http://localhost:3901 | Pedido de utilizador e palavra-passe antes do acesso | A aplicação abre diretamente em "Conhecer"; separadores: 01 Conhecer / 02 Simular / 03 Interpretar / 04 Partilhar | **Reprovado** | `evidencias/ui-01-inicio.png` |
| UI-RF1-02 | RF1 | Interface | Ecrã de início de sessão disponível | Iniciar sessão com credenciais válidas e depois inválidas | Utilizador de teste | Acesso com credenciais válidas; erro genérico com inválidas | Não executável: a aplicação não tem ecrã de início de sessão (UI-RF1-01) | **Bloqueado** | — |
| API-RF1-01 | RF1 | API | Cópia isolada a correr em :3901; 9 parques do seed | Enviar POST /api/login | POST /api/login | Existe autenticação (200/401) | HTTP 404: <!DOCTYPE html> <html lang="en"> <head> <meta charset="utf-8"> <title>Error</title> </head> <body> <pre>Cannot POST /api/login</pre> </body> </html>  | **Reprovado** | `resultados_api.json` |
| API-RF1-02 | RF1 | API | Cópia isolada a correr em :3901; 9 parques do seed | Enviar POST /api/parks sem credenciais | POST /api/parks sem credenciais | HTTP 401/403 | HTTP 201 (parque criado sem autenticação) | **Reprovado** | `resultados_api.json` |
| BD-RF1-01 | RF1 | Base de dados | Cópia `rebuild_d4sp.db` gerada por `build_database.py --out`; `PRAGMA foreign_keys = ON` | Executar a instrução SQL na cópia | `INSERT INTO users(username,email,full_name,password_hash,password_salt,role_id) VALUES('a','abc','A','h','s',3)` | Recusado pela BD | CHECK constraint failed: email LIKE '%_@_%._%' | **Aprovado** | `resultados_base_dados.json` |
| BD-RF1-02 | RF1 | Base de dados | Cópia `rebuild_d4sp.db` gerada por `build_database.py --out`; `PRAGMA foreign_keys = ON` | Executar a instrução SQL na cópia | `INSERT INTO users(username,email,full_name,password_hash,password_salt,role_id) VALUES('ADMIN','x@y.pt','A','h','s',3)` | Recusado pela BD | UNIQUE constraint failed: users.username | **Aprovado** | `resultados_base_dados.json` |
| BD-RF1-03 | RF1 | Base de dados | Cópia `rebuild_d4sp.db` gerada por `build_database.py --out`; `PRAGMA foreign_keys = ON` | Consultar a cópia | `SELECT users` | 3 utilizadores com hash PBKDF2 (64 hex) e salt (32 hex) | 3 de 3 utilizadores | **Aprovado** | `resultados_base_dados.json` |

### RF2 — Dashboard

| ID | Req. | Camada | Pré-condições | Passos | Dados de entrada | Resultado esperado | Resultado observado | Estado | Evidência |
|---|---|---|---|---|---|---|---|---|---|
| UI-RF2-01 | RF2 | Interface | Cópia isolada a correr em :3901; 9 parques do seed; Chrome 158 headless | Percorrer a navegação principal; procurar uma vista de dashboard/indicadores | Navegação principal | Vista de dashboard com indicadores (parques, simulações, recomendações) | Não existe separador nem vista de dashboard; há mapa + tabela de parques (Conhecer) e gráficos do resultado (Interpretar) | **Reprovado** | `evidencias/ui-01-inicio.png` |
| BD-RF2-01 | RF2 | Base de dados | Cópia `rebuild_d4sp.db` gerada por `build_database.py --out`; `PRAGMA foreign_keys = ON` | Consultar a cópia | `SELECT * FROM v_dashboard_kpis` | Indicadores calculados | parques ativos=9, simulações=2, RC médio=0.0045 | **Aprovado** | `resultados_base_dados.json` |

### RF3 — Introduzir parque

| ID | Req. | Camada | Pré-condições | Passos | Dados de entrada | Resultado esperado | Resultado observado | Estado | Evidência |
|---|---|---|---|---|---|---|---|---|---|
| UI-RF3-01 | RF3 | Interface | Cópia isolada a correr em :3901; 9 parques do seed; Chrome 158 headless | "+ Novo parque" → preencher nome, cidade, região e 10 valores → Guardar | Nome "Parque UI Teste", 10 valores dentro dos limites | Formulário fecha e o parque aparece na tabela | linhas 9 → 10 | **Aprovado** | `evidencias/ui-03-formulario.png` |
| UI-RF3-02 | RF3 | Interface | Cópia isolada a correr em :3901; 9 parques do seed; Chrome 158 headless | "+ Novo parque" → preencher com zona = 7 → Guardar | Zona geográfica = 7 (máx. 5) | Não grava; o campo é assinalado | formulário continua aberto; validação do browser: "O valor tem de ser inferior ou igual a 5."; gravado: false | **Aprovado** | `evidencias/ui-04-formulario-invalido.png` |
| UI-RF3-03 | RF3 | Interface | Acesso à internet; geolocalização ativa | Registar parque com morada e ver o marcador no mapa | Morada real | Marcador no mapa na localização correta | Não executado: a geolocalização (serviço externo Photon) foi desativada para isolar o ensaio | **Não executado** | — |
| API-RF3-01 | RF3 | API | Cópia isolada a correr em :3901; 9 parques do seed | Enviar POST /api/parks | 10 valores dentro dos limites | HTTP 201 e parque devolvido | HTTP 201, id=t-valido | **Aprovado** | `resultados_api.json` |
| API-RF3-02 | RF3 | API | Cópia isolada a correr em :3901; 9 parques do seed | Enviar GET /api/parks/t-valido | GET /api/parks/t-valido | HTTP 200 com os mesmos valores | HTTP 200 | **Aprovado** | `resultados_api.json` |
| API-RF3-03 | RF3 | API | Cópia isolada a correr em :3901; 9 parques do seed | Enviar POST /api/parks | zona = 7 (máx. 5) | HTTP 400 com mensagem | HTTP 400: {'error': '"Zona geográfica" tem de ser ≤ 5.'} | **Aprovado** | `resultados_api.json` |
| API-RF3-04 | RF3 | API | Cópia isolada a correr em :3901; 9 parques do seed | Enviar POST /api/parks | preco = -1 | HTTP 400 | HTTP 400: {'error': '"Preço por m²" tem de ser ≥ 0.'} | **Aprovado** | `resultados_api.json` |
| API-RF3-05 | RF3 | API | Cópia isolada a correr em :3901; 9 parques do seed | Enviar POST /api/parks | sem preco | HTTP 400 | HTTP 400: {'error': 'Valor em falta ou inválido para "Preço por m²".'} | **Aprovado** | `resultados_api.json` |
| API-RF3-06 | RF3 | API | Cópia isolada a correr em :3901; 9 parques do seed | Enviar POST /api/parks | name = '   ' | HTTP 400 | HTTP 400: {'error': 'O nome do parque é obrigatório.'} | **Aprovado** | `resultados_api.json` |
| API-RF3-07 | RF3 | API | Cópia isolada a correr em :3901; 9 parques do seed | Enviar POST /api/parks | wifi = 'rápido' | HTTP 400 | HTTP 400: {'error': 'Valor em falta ou inválido para "Rede Wi-Fi".'} | **Aprovado** | `resultados_api.json` |
| API-RF3-08 | RF3 | API | Cópia isolada a correr em :3901; 9 parques do seed | Enviar PUT /api/parks/t-valido | preco 9 → 8 | HTTP 200 e valor alterado | HTTP 200, preco=8 | **Aprovado** | `resultados_api.json` |
| API-RF3-09 | RF3 | API | Cópia isolada a correr em :3901; 9 parques do seed | Enviar DELETE e depois GET /api/parks/t-valido | DELETE /api/parks/t-valido | HTTP 204 e depois 404 | DELETE 204, GET 404 | **Aprovado** | `resultados_api.json` |
| BD-DAD-01 | RF3 | Base de dados | Cópia `rebuild_d4sp.db` gerada por `build_database.py --out`; `PRAGMA foreign_keys = ON` | Consultar a cópia | `GROUP BY source_type` | 90 valores classificados | {'assessment': 11, 'estimate': 73, 'listing': 1, 'official': 5} | **Aprovado** | `resultados_base_dados.json` |
| BD-RF3-01 | RF3 | Base de dados | Cópia `rebuild_d4sp.db` gerada por `build_database.py --out`; `PRAGMA foreign_keys = ON` | Executar a instrução SQL na cópia | `UPDATE park_values SET value=7 WHERE park_id='uptec' AND criterion_id='zona'` | Recusado pela BD | Valor acima do máximo permitido para o critério | **Aprovado** | `resultados_base_dados.json` |
| BD-RF3-02 | RF3 | Base de dados | Cópia `rebuild_d4sp.db` gerada por `build_database.py --out`; `PRAGMA foreign_keys = ON` | Executar a instrução SQL na cópia | `UPDATE park_values SET value=-1 WHERE park_id='uptec' AND criterion_id='preco'` | Recusado pela BD | Valor abaixo do mínimo permitido para o critério | **Aprovado** | `resultados_base_dados.json` |
| BD-RF3-03 | RF3 | Base de dados | Cópia `rebuild_d4sp.db` gerada por `build_database.py --out`; `PRAGMA foreign_keys = ON` | Executar a instrução SQL na cópia | `INSERT INTO parks(id,name) VALUES('x','  ')` | Recusado pela BD | CHECK constraint failed: length(trim(name)) > 0 | **Aprovado** | `resultados_base_dados.json` |
| BD-RF3-04 | RF3 | Base de dados | Cópia `rebuild_d4sp.db` gerada por `build_database.py --out`; `PRAGMA foreign_keys = ON` | Executar a instrução SQL na cópia | `DELETE FROM parks WHERE id='uptec'` | Recusado pela BD | FOREIGN KEY constraint failed | **Aprovado** | `resultados_base_dados.json` |
| BD-RF3-05 | RF3 | Base de dados | Cópia `rebuild_d4sp.db` gerada por `build_database.py --out`; `PRAGMA foreign_keys = ON` | Executar a instrução SQL na cópia | `UPDATE park_values SET source_type='official', source_url=NULL WHERE park_id='ipn' AND criterion_id='preco'` | Recusado pela BD | CHECK constraint failed: source_type = 'estimate' OR source_url IS NOT NULL | **Aprovado** | `resultados_base_dados.json` |

### RF4 — Importar parques

| ID | Req. | Camada | Pré-condições | Passos | Dados de entrada | Resultado esperado | Resultado observado | Estado | Evidência |
|---|---|---|---|---|---|---|---|---|---|
| UI-RF4-01 | RF4 | Interface | Cópia isolada a correr em :3901; 9 parques do seed; Chrome 158 headless | "Importar JSON/CSV" → escolher o ficheiro | `import_valido.json` | Mensagem "1 criado(s)" e parque na tabela | Importação concluída: 1 criado(s), 0 atualizado(s). | **Aprovado** | `evidencias/ui-05-import-json.png` |
| UI-RF4-02 | RF4 | Interface | Cópia isolada a correr em :3901; 9 parques do seed; Chrome 158 headless | "Importar JSON/CSV" → escolher o ficheiro | `import_valido.csv` | Mensagem "1 criado(s)" | Importação concluída: 1 criado(s), 0 atualizado(s). | **Aprovado** | `resultados_interface.json` |
| UI-RF4-03 | RF4 | Interface | Cópia isolada a correr em :3901; 9 parques do seed; Chrome 158 headless | "Importar JSON/CSV" → escolher o ficheiro; contar linhas antes e depois | `import_invalido.csv` | Mensagem de erro e nenhum parque criado | "Zona geográfica" tem de ser ≤ 5.; linhas 12 → 12 | **Aprovado** | `evidencias/ui-06-import-invalido.png` |
| UI-RF4-04 | RF4 | Interface | Cópia isolada a correr em :3901; 9 parques do seed; Chrome 158 headless | "Importar JSON/CSV" → escolher o ficheiro | `import_invalido.json` | Mensagem de erro sem bloquear a aplicação | Expected ',' or '}' after property value in JSON at position 23 (line 1 column 24) | **Aprovado** | `resultados_interface.json` |
| API-RF4-01 | RF4 | API | Cópia isolada a correr em :3901; 9 parques do seed | Enviar POST /api/parks/import | lista JSON com 2 parques | created = 2 | HTTP 200: {'created': 2, 'updated': 0} | **Aprovado** | `resultados_api.json` |
| API-RF4-02 | RF4 | API | Cópia isolada a correr em :3901; 9 parques do seed | Enviar POST /api/parks/import | imp-1 com preco 7 | updated = 1 | HTTP 200: {'created': 0, 'updated': 1} | **Aprovado** | `resultados_api.json` |
| API-RF4-03 | RF4 | API | Cópia isolada a correr em :3901; 9 parques do seed | Enviar POST /api/parks/import | imp-3 válido + imp-4 com zona = 9 | HTTP 400 e nenhum parque criado | HTTP 400: {'error': '"Zona geográfica" tem de ser ≤ 5.'}; parques 11 → 11 | **Aprovado** | `resultados_api.json` |
| API-RF4-04 | RF4 | API | Cópia isolada a correr em :3901; 9 parques do seed | Enviar POST /api/parks/import | {foo: 1} | HTTP 400 | HTTP 400: {'error': 'Envie uma lista de parques.'} | **Aprovado** | `resultados_api.json` |
| API-RF4-05 | RF4 | API | Cópia isolada a correr em :3901; 9 parques do seed | Enviar POST /api/parks/import | [] | HTTP 200 sem alterações (ou 400) | HTTP 200: {'created': 0, 'updated': 0} | **Aprovado** | `resultados_api.json` |

### RF5 — Pesquisar parques

| ID | Req. | Camada | Pré-condições | Passos | Dados de entrada | Resultado esperado | Resultado observado | Estado | Evidência |
|---|---|---|---|---|---|---|---|---|---|
| UI-RF5-01 | RF5 | Interface | Cópia isolada a correr em :3901; 9 parques do seed; Chrome 158 headless | Separador Conhecer → escrever no campo de pesquisa | Campo de pesquisa: "porto" | Tabela mostra só UPTEC | 9 linhas → 1: UPTEC | **Aprovado** | `evidencias/ui-02-pesquisa-porto.png` |
| UI-RF5-02 | RF5 | Interface | Cópia isolada a correr em :3901; 9 parques do seed; Chrome 158 headless | Separador Conhecer → escrever no campo de pesquisa | "lisboa" | Lispolis, Taguspark e Madan Parque | Taguspark, Lispolis, Madan Parque | **Aprovado** | `resultados_interface.json` |
| UI-RF5-03 | RF5 | Interface | Cópia isolada a correr em :3901; 9 parques do seed; Chrome 158 headless | Separador Conhecer → escrever no campo de pesquisa | "zzzz" | Tabela vazia | 0 linhas | **Aprovado** | `resultados_interface.json` |
| API-RF5-01 | RF5 | API | Cópia isolada a correr em :3901; 9 parques do seed | Enviar GET /api/parks | GET /api/parks | 9 parques do seed | HTTP 200, 9 parques | **Aprovado** | `resultados_api.json` |
| API-RF5-02 | RF5 | API | Cópia isolada a correr em :3901; 9 parques do seed | Enviar GET /api/parks?q=… | q=porto | Inclui UPTEC (Porto) | HTTP 200: ['UPTEC'] | **Aprovado** | `resultados_api.json` |
| API-RF5-03 | RF5 | API | Cópia isolada a correr em :3901; 9 parques do seed | Enviar GET /api/parks?q=… | q=lisboa | Parques da Área Metropolitana de Lisboa | HTTP 200: ['Lispolis', 'Madan Parque', 'Taguspark'] | **Aprovado** | `resultados_api.json` |
| API-RF5-04 | RF5 | API | Cópia isolada a correr em :3901; 9 parques do seed | Enviar GET /api/parks?q=… | q=zzzz-inexistente | Lista vazia | HTTP 200: [] | **Aprovado** | `resultados_api.json` |
| API-RF5-05 | RF5 | API | Cópia isolada a correr em :3901; 9 parques do seed | Enviar GET /api/parks?q=… | q=guimaraes | Encontra Avepark (Guimarães) | HTTP 200: [] | **Reprovado** | `resultados_api.json` |
| BD-RF5-01 | RF5 | Base de dados | Cópia `rebuild_d4sp.db` gerada por `build_database.py --out`; `PRAGMA foreign_keys = ON` | Consultar a cópia | `MATCH 'guimaraes'` | avepark | [('avepark',)] | **Aprovado** | `resultados_base_dados.json` |

### RF6 — Simulação AHP

| ID | Req. | Camada | Pré-condições | Passos | Dados de entrada | Resultado esperado | Resultado observado | Estado | Evidência |
|---|---|---|---|---|---|---|---|---|---|
| UI-RF6-01 | RF6 | Interface | Cópia isolada a correr em :3901; 9 parques do seed; Chrome 158 headless | Separador Simular → "Limpar" → selecionar 1 parque; verificar o botão de cálculo | 0 e depois 1 parque selecionado | Botão de cálculo desativado | desativado com 0: true; com 1: true | **Aprovado** | `resultados_interface.json` |
| UI-RF6-02 | RF6 | Interface | Cópia isolada a correr em :3901; 9 parques do seed; Chrome 158 headless | Separador Simular → escolher 5 parques → área 80, meses 24 → Calcular | 5 parques, 80 m², 24 meses, matriz por omissão | Parque recomendado, ranking, custos e RC | recomendado: UPTEC; ranking: UPTEC > TECMAIA > Avepark > Sanjotec > Instituto Pedro Nunes; indicadores: 34,2% / 960 € / 23 040 € / 0,000 | **Aprovado** | `evidencias/ui-08-resultado.png` |
| UI-RF6-03 | RF6 | Interface | Cópia isolada a correr em :3901; 9 parques do seed; Chrome 158 headless; simulação calculada em UI-RF6-02 | Separador Interpretar → ler as secções do resultado | Mesmo resultado | Secções de pontos fortes/fracos e Rácio de Consistência visíveis | fortes: true; fracos: true; consistência: true | **Aprovado** | `resultados_interface.json` |
| API-RF6-01 | RF6 | API | Cópia isolada a correr em :3901; 9 parques do seed | Enviar GET /api/criteria | GET /api/criteria | 10 critérios pela ordem do AHP | HTTP 200, 10 critérios | **Aprovado** | `resultados_api.json` |
| API-RF6-02 | RF6 | API | Cópia isolada a correr em :3901; 9 parques do seed | Enviar POST /api/ahp/evaluate | 5 parques, 80 m², 24 meses, importâncias 7,3,9,5,3,5,3,2,4,8 | Ranking de 5, pontuações e pesos somam 1, RC < 0,1 | HTTP 200; recomendado UPTEC (0.3843); RC=0.0000; simulationId=11 | **Aprovado** | `resultados_api.json` |
| API-RF6-03 | RF6 | API | Cópia isolada a correr em :3901; 9 parques do seed | Enviar POST /api/ahp/evaluate | 1.º lugar, 80 m², 24 meses | mensal = preço × 80; total = mensal × 24 | UPTEC: 12 €/m² → 960.00 €/mês, 23040.00 € total | **Aprovado** | `resultados_api.json` |
| API-RF6-04 | RF6 | API | Cópia isolada a correr em :3901; 9 parques do seed | Enviar POST /api/ahp/evaluate | mesma simulação | Cada parque tem listas de fortes/fracos (≤ 3) | UPTEC: +3 / −3; TECMAIA: +2 / −2; Avepark: +3 / −3; Sanjotec: +2 / −3; Instituto Pedro Nunes: +1 / −3 | **Aprovado** | `resultados_api.json` |
| API-RF6-05 | RF6 | API | Cópia isolada a correr em :3901; 9 parques do seed | Enviar POST /api/ahp/evaluate | juízos 9 e 1/9 alternados | Resultado com consistent = false (RC ≥ 0,1) | HTTP 200; RC=2.361 | **Aprovado** | `resultados_api.json` |
| API-RF6-06 | RF6 | API | Cópia isolada a correr em :3901; 9 parques do seed | Enviar POST /api/ahp/evaluate | parkIds = [uptec] | HTTP 400 | HTTP 400: {'error': 'Selecione pelo menos duas alternativas.'} | **Aprovado** | `resultados_api.json` |
| API-RF6-07 | RF6 | API | Cópia isolada a correr em :3901; 9 parques do seed | Enviar POST /api/ahp/evaluate | parkIds = [uptec, nao-existe] | HTTP 400 | HTTP 400: {'error': 'Parque desconhecido: nao-existe'} | **Aprovado** | `resultados_api.json` |
| API-RF6-08 | RF6 | API | Cópia isolada a correr em :3901; 9 parques do seed | Enviar POST /api/ahp/evaluate | matriz 2×2 | HTTP 400 | HTTP 400: {'error': 'A matriz de critérios tem de ser 10×10.'} | **Aprovado** | `resultados_api.json` |
| API-RF6-09 | RF6 | API | Cópia isolada a correr em :3901; 9 parques do seed | Enviar POST /api/ahp/evaluate | matrix[0][1] = 0 | HTTP 400 | HTTP 400: {'error': 'Valor inválido na posição [0][1].'} | **Aprovado** | `resultados_api.json` |
| API-RF6-10 | RF6 | API | Cópia isolada a correr em :3901; 9 parques do seed | Enviar POST /api/ahp/evaluate | matrix[0][1] = 1000 (máx. 9) | HTTP 400 | HTTP 200; aceite, RC=0.688 | **Reprovado** | `resultados_api.json` |
| API-RF6-11 | RF6 | API | Cópia isolada a correr em :3901; 9 parques do seed | Enviar POST /api/ahp/evaluate | areaM2 = -50 | HTTP 400 (ou aviso) | HTTP 200; aceite e convertida em área 0 → custos 0 | **Reprovado** | `resultados_api.json` |
| API-RF6-12 | RF6 | API | Cópia isolada a correr em :3901; 9 parques do seed | Enviar POST /api/ahp/evaluate | parkIds = [uptec, uptec] | HTTP 400 (alternativas distintas) | HTTP 200; aceite com o mesmo parque 2 vezes | **Reprovado** | `resultados_api.json` |
| API-RF6-13 | RF6 | API | Cópia isolada a correr em :3901; 9 parques do seed | Enviar GET /api/simulations | GET /api/simulations | Contém a simulação de API-RF6-02 | HTTP 200; 14 simulações; ids [15, 14, 13, 12, 11, 10] | **Aprovado** | `resultados_api.json` |
| COD-05 | RF6 | Código | Servidor da cópia | Comparar o resultado da interface (UI-RF6-02) com POST /api/ahp/evaluate para a mesma entrada | 5 parques, 80 m², 24 meses, matriz identidade | Mesmo ranking e pontuações | Igual: UPTEC 34,2% > TECMAIA 20,1% > Avepark 17,7% > Sanjotec 14,1% > IPN 13,8%; RC 0 | **Aprovado** | Documento 05, passo 9 |
| BD-RF6-01 | RF6 | Base de dados | Cópia `rebuild_d4sp.db` gerada por `build_database.py --out`; `PRAGMA foreign_keys = ON` | Executar a instrução SQL na cópia | `INSERT INTO simulation_comparisons VALUES(1,'zona','preco',12)` | Recusado pela BD | CHECK constraint failed: value BETWEEN 0.111111 AND 9.000001 | **Aprovado** | `resultados_base_dados.json` |
| BD-RF6-02 | RF6 | Base de dados | Cópia `rebuild_d4sp.db` gerada por `build_database.py --out`; `PRAGMA foreign_keys = ON` | Executar a instrução SQL na cópia | `INSERT INTO simulation_comparisons VALUES(1,'preco','zona',3)` | Recusado pela BD | Guarde apenas o triângulo superior (posição da linha < posição da coluna) | **Aprovado** | `resultados_base_dados.json` |

### RF7 — Exportar resultados

| ID | Req. | Camada | Pré-condições | Passos | Dados de entrada | Resultado esperado | Resultado observado | Estado | Evidência |
|---|---|---|---|---|---|---|---|---|---|
| UI-RF7-01 | RF7 | Interface | Cópia isolada a correr em :3901; 9 parques do seed; Chrome 158 headless; simulação calculada em UI-RF6-02 | Separador Partilhar → "Exportar CSV"; abrir o ficheiro descarregado | Botão "Exportar CSV" | Ficheiro com cabeçalho, 5 parques, pesos e RC | d4sp-resultado-2026-12-18.csv: 8 linhas; 1.ª: "1";"UPTEC";"0.3422";"960.00";"23040.00";"0.0581";"0.0389";" | **Aprovado** | `evidencias/ui-09-partilhar.png`; `evidencias/exportacoes/` |
| UI-RF7-02 | RF7 | Interface | Cópia isolada a correr em :3901; 9 parques do seed; Chrome 158 headless; simulação calculada em UI-RF6-02 | Separador Partilhar → "Exportar JSON"; validar o JSON | Botão "Exportar JSON" | JSON válido com 5 resultados | d4sp-resultado-2026-12-18.json: JSON válido=true | **Aprovado** | `resultados_interface.json`; `evidencias/exportacoes/` |
| UI-RF7-03 | RF7 | Interface | Cópia isolada a correr em :3901; 9 parques do seed; Chrome 158 headless; simulação calculada em UI-RF6-02 | Separador Partilhar → "Exportar resumo (TXT)"; ler o ficheiro | Botão "Exportar resumo (TXT)" | Resumo com parque recomendado e ranking | d4sp-resultado-2026-12-18.txt: Parque recomendado: UPTEC (34,2%) | **Aprovado** | `resultados_interface.json`; `evidencias/exportacoes/` |
| UI-RF7-04 | RF7 | Interface | Cópia isolada a correr em :3901; 9 parques do seed; Chrome 158 headless; simulação calculada em UI-RF6-02 | Separador Partilhar → "Imprimir / PDF" | — | Documento impresso/PDF legível | Não executado: o diálogo de impressão do sistema não é automatizável no browser sem interface gráfica | **Não executado** | — |
| API-RF7-01 | RF7 | API | Cópia isolada a correr em :3901; 9 parques do seed | Enviar GET /api/simulations/{id} | GET /api/simulations/{id} | Pesos e ranking gravados | HTTP 200; 5 resultados, 10 pesos | **Aprovado** | `resultados_api.json` |

### Geral — instalação, compilação e testes de código

| ID | Req. | Camada | Pré-condições | Passos | Dados de entrada | Resultado esperado | Resultado observado | Estado | Evidência |
|---|---|---|---|---|---|---|---|---|---|
| API-GEN-01 | Geral | API | Cópia isolada a correr em :3901; 9 parques do seed | Enviar GET /api/health | GET /api/health | HTTP 200 {ok:true} | HTTP 200 {'ok': True} | **Aprovado** | `resultados_api.json` |
| COD-01 | Geral | Código | Cópia com `npm ci` concluído; Windows 11 | `npm test` | — | Testes executados | Falha antes de correr testes: "'D4SP_DB' is not recognized as an internal or external command" (sintaxe de variável de ambiente do bash em cmd.exe) | **Reprovado** | Documento 05, passo 3 |
| COD-02 | Geral | Código | Idem | `D4SP_DB=:memory: node --import tsx --test src/*.test.ts` (em bash) | 14 testes unitários (AHP, geocodificação, store) | 14/14 aprovados | 14/14 aprovados (AHP: 6; geocodificação: 3; store: 5) | **Aprovado** | Documento 05, passo 4 |
| COD-03 | Geral | Código | Idem | `npm run typecheck` | — | Sem erros de tipos (modo strict) | Sem erros (servidor e cliente) | **Aprovado** | Documento 05, passo 5 |
| COD-04 | Geral | Código | Idem | `npm run build` | — | Frontend compilado em client/dist | 92 módulos; JS 463,7 kB (141,4 kB gzip) | **Aprovado** | Documento 05, passo 6 |


## 4. O que falta validar

1. **RF1 e RF2:** repetir UI-RF1-01/02, API-RF1-01/02 e UI-RF2-01 quando forem implementados.
2. **Impressão/PDF (UI-RF7-04):** validar à mão num browser com interface gráfica.
3. **Geolocalização e mapa (UI-RF3-03):** validar à mão com acesso à internet.
4. **Testes em outro sistema e browser:** só foram usados Windows 11 e Chrome 158. Falta testar Edge, Firefox ou macOS.
5. **Dados dos parques:** 73 dos 90 valores são estimativas por confirmar (documento 01, secção 8). Os testes verificam o comportamento da aplicação, não a exatidão desses valores.
