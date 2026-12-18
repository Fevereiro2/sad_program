# D4SP — Relatório de Especificação de Requisitos

**Unidade curricular:** Sistemas de Apoio à Decisão — ISPGAYA, 2026/2027
**Projeto:** D4SP — *Decision Support System for Science Park Selection*
**Entrega:** 2.º momento de avaliação (18/12/2026)
**Equipa (segundo o cronograma):** Pedro Fevereiro, Mafalda Brandão, Mauro Correia, Jadir Resende, Leonardo Silva
**Versão analisada:** commit `d668398` do repositório `Fevereiro2/sad_program`. Tem o mesmo conteúdo que `origin/main` (`e52b823`).

---

## 1. Objetivo do sistema

O D4SP ajuda uma startup ou PME a escolher o parque de ciência e tecnologia mais adequado à sua situação. O enunciado aponta três dificuldades de quem escolhe (slide 5):

- qual é o melhor parque para a startup;
- que apoio terá no processo de incubação;
- quais são os custos associados.

O sistema compara os parques segundo 10 critérios com o método **AHP** (*Analytic Hierarchy Process*, Saaty). Como resultado, recomenda um parque, ordena as alternativas, estima os custos de instalação e mostra os pontos fortes e fracos de cada parque.

## 2. Fontes desta especificação

| Fonte | Utilização |
|---|---|
| Enunciado *ISPGAYA – Projeto_SAD_20262027_Pos Laboral* | Requisitos RF1–RF7 (slide 6), tecnologias (slide 7), método AHP (slides 8–9), marcos (slides 16–18) |
| Código do commit `d668398` | Comportamento atual e estado de implementação de cada requisito |
| `database/` (esquema, seed e documentação) | Modelo de dados e origem dos dados dos parques |
| Relatório de Testes de Aceitação (documento 02) | Resultado verificado de cada critério de aceitação |

## 3. Utilizadores

| Perfil | Necessidades | Situação na aplicação atual |
|---|---|---|
| **Empreendedor / utilizador** | Consultar parques, simular a decisão, exportar o resultado | Pode fazer tudo isto, sem iniciar sessão |
| **Analista** | Registar, editar e importar parques; manter os dados atualizados | Pode fazê-lo, sem iniciar sessão |
| **Administrador** | Gerir utilizadores e dados de referência | Não existe na aplicação. O perfil só existe no esquema de `database/` (tabela `roles`) |

Como não há autenticação (ver RF1), hoje qualquer pessoa com acesso à aplicação tem todas as permissões.

## 4. Fluxos principais

O fluxo pedido pelo enunciado tem 4 etapas. As etapas 2 a 4 correspondem aos quatro separadores da aplicação.

1. **Autenticar.** O utilizador inicia sessão (RF1). *Não implementado.*
2. **Conhecer** (separador 01). O utilizador consulta a tabela e o mapa dos parques e pode pesquisar, registar, editar, remover, importar e exportar parques (RF3, RF4, RF5).
3. **Simular** (separador 02). O utilizador escolhe pelo menos 2 alternativas, indica a área em m² e a duração em meses, e define a importância dos critérios. Há dois modos:
   - **comparação par-a-par:** as 45 comparações na escala de Saaty, com o RC calculado em tempo real;
   - **modo simples:** uma nota de 1 a 9 por critério.

   Depois pede o cálculo (RF6).
4. **Interpretar** (separador 03). A aplicação mostra o parque recomendado, a pontuação, os custos mensal e total, o RC, o ranking com a contribuição de cada critério e os pontos fortes e fracos (RF6).
5. **Partilhar** (separador 04). O utilizador exporta o resultado em CSV, JSON ou TXT, copia o resumo ou imprime (RF7).

O dashboard (RF2) seria a vista de entrada depois da autenticação. *Não implementado.*

## 5. Requisitos funcionais

Estado de implementação no commit `d668398`: **Implementado**, **Parcial** ou **Não implementado**. Cada critério de aceitação (CA) indica entre parênteses os testes que o verificam (documento 02).

### RF1 — Autenticação na aplicação

**Comportamento esperado.**
- O acesso às funcionalidades exige início de sessão com utilizador e palavra-passe.
- As palavras-passe são guardadas com hash e salt, nunca em texto simples.
- A sessão expira.
- As operações de escrita (criar, editar, remover, importar e repor parques) só são aceites a utilizadores autenticados com perfil adequado.

**Critérios de aceitação.**
- **CA1.1** Ao abrir a aplicação sem sessão, aparece o ecrã de início de sessão e nenhum dado fica acessível (UI-RF1-01).
- **CA1.2** Credenciais válidas dão acesso. Credenciais inválidas mostram erro sem indicar qual dos campos falhou (UI-RF1-02).
- **CA1.3** Um pedido de escrita à API sem sessão válida recebe HTTP 401 ou 403 (API-RF1-02).
- **CA1.4** Na base de dados, nenhuma palavra-passe fica em texto simples (BD-RF1-03).

**Estado: não implementado na aplicação.**
- O servidor não tem rotas de autenticação. `POST /api/login` devolve 404.
- Todas as operações são aceites sem credenciais.
- O esquema de `database/` já prevê utilizadores, perfis, sessões e registo de logins, com PBKDF2-SHA256. A aplicação ainda não usa essa base de dados.

### RF2 — Dashboard

**Comportamento esperado.** Depois de iniciar sessão, o utilizador vê um painel com os indicadores principais:
- número de parques e regiões;
- simulações realizadas e RC médio;
- parques mais recomendados;
- preço médio por m²;
- distribuição por região;
- últimas simulações.

**Critérios de aceitação.**
- **CA2.1** Existe uma vista de dashboard acessível pela navegação principal (UI-RF2-01).
- **CA2.2** Os indicadores refletem os dados guardados, por exemplo: o número de parques coincide com a tabela de parques e o número de simulações com o histórico (BD-RF2-01 para a camada de dados).

**Estado: não implementado na aplicação.**
- A interface tem só os separadores Conhecer, Simular, Interpretar e Partilhar.
- O separador Interpretar tem gráficos, mas só do resultado de uma simulação.
- A API já guarda o histórico de simulações (`GET /api/simulations`), mas o cliente não o usa.
- As vistas `v_dashboard_*` de `database/` calculam os indicadores, mas não estão ligadas à aplicação.

### RF3 — Introduzir um novo parque

**Comportamento esperado.**
- O utilizador regista um parque com nome (obrigatório), cidade, região, morada e descrição, e com os 10 valores de critério.
- Cada valor é validado contra os limites do critério (secção 7.2).
- O parque fica guardado e aparece de imediato na lista.
- O parque pode ser editado e removido.

**Critérios de aceitação.**
- **CA3.1** Um parque com os 10 valores dentro dos limites é guardado e aparece na tabela (UI-RF3-01, API-RF3-01, API-RF3-02).
- **CA3.2** Um valor fora dos limites, um valor em falta, um valor não numérico ou um nome vazio é recusado com mensagem e nada é gravado (UI-RF3-02, API-RF3-03 a API-RF3-07).
- **CA3.3** A edição altera o valor guardado e a remoção apaga o parque (API-RF3-08, API-RF3-09).

**Estado: implementado.** A validação existe no browser (atributos `min`/`max`) e no servidor (`sanitizePark`).

### RF4 — Importar parques

**Comportamento esperado.**
- O utilizador importa uma lista de parques a partir de um ficheiro JSON ou CSV, com separador `;` ou `,`, no formato do cabeçalho documentado no README.
- Os parques com um `id` já existente são atualizados e os restantes são criados.
- A importação é atómica: se uma linha for inválida, nada é gravado e o erro é indicado.

**Critérios de aceitação.**
- **CA4.1** Um ficheiro JSON válido e um CSV válido são importados, e a mensagem indica quantos parques foram criados e atualizados (UI-RF4-01, UI-RF4-02, API-RF4-01, API-RF4-02).
- **CA4.2** Um ficheiro com uma linha inválida é recusado por inteiro e o número de parques não muda (UI-RF4-03, API-RF4-03).
- **CA4.3** Um ficheiro mal formado ou um conteúdo que não é uma lista mostra um erro, sem bloquear a aplicação (UI-RF4-04, API-RF4-04).

**Estado: implementado para JSON e CSV.** Não há importação XML. O enunciado refere XML, XSD e parsers DOM/SAX nas tecnologias (slide 7), mas não exige esse formato no RF4.

### RF5 — Pesquisar parques

**Comportamento esperado.**
- O utilizador escreve um texto e a lista passa a mostrar só os parques cujo nome, cidade ou região o contenham, sem distinguir maiúsculas de minúsculas.
- Uma pesquisa sem resultados mostra uma lista vazia.

**Critérios de aceitação.**
- **CA5.1** "porto" devolve a UPTEC e "lisboa" devolve os três parques da Área Metropolitana de Lisboa (UI-RF5-01, UI-RF5-02, API-RF5-02, API-RF5-03).
- **CA5.2** Um texto sem correspondência devolve uma lista vazia (UI-RF5-03, API-RF5-04).
- **CA5.3 (desejável)** A pesquisa ignora acentos, ou seja, "guimaraes" encontra Guimarães (API-RF5-05, BD-RF5-01).

**Estado: implementado.** A pesquisa distingue acentos e por isso falha o CA5.3. A pesquisa FTS5 de `database/` ignora acentos, mas não está ligada à aplicação.

### RF6 — Realizar uma nova simulação

**Comportamento esperado.**
- O utilizador escolhe pelo menos 2 parques distintos, indica a área e a duração, e define os juízos sobre os critérios.
- O sistema calcula, com o método AHP (secção 7):
  - os pesos dos critérios;
  - o Rácio de Consistência (RC), com aviso quando RC ≥ 0,1;
  - as prioridades locais e a pontuação final de cada parque;
  - o ranking;
  - os custos operacionais estimados;
  - os pontos fortes e fracos.
- A simulação fica gravada no histórico.

**Critérios de aceitação.**
- **CA6.1** Com menos de 2 alternativas não é possível calcular (UI-RF6-01, API-RF6-06).
- **CA6.2** Com dados válidos, o resultado mostra o parque recomendado, o ranking completo e o RC. Os pesos e as pontuações somam 1 (UI-RF6-02, API-RF6-02).
- **CA6.3** Custo mensal = preço por m² × área, e custo total = custo mensal × meses (API-RF6-03).
- **CA6.4** Cada parque tem no máximo 3 pontos fortes e 3 pontos fracos (UI-RF6-03, API-RF6-04).
- **CA6.5** Uma matriz com RC ≥ 0,1 é assinalada como inconsistente (API-RF6-05).
- **CA6.6** São recusados os pedidos com:
  - parque desconhecido;
  - matriz com dimensão errada;
  - comparação ≤ 0 ou fora da escala de Saaty (1/9 a 9);
  - área negativa;
  - alternativas repetidas.

  Testes: API-RF6-07 a API-RF6-12.
- **CA6.7** A simulação fica gravada e pode ser consultada (API-RF6-13).
- **CA6.8** O resultado obtido pela interface coincide com o do motor AHP para a mesma entrada (UI-RF6-02 comparado com a chamada direta à API).

**Estado: implementado.** Há falhas de validação no CA6.6: são aceites comparações fora da escala de Saaty, áreas negativas (convertidas em 0) e alternativas repetidas.

### RF7 — Exportar os resultados da simulação

**Comportamento esperado.** O utilizador exporta o resultado da simulação:
- em **CSV**, com posição, parque, pontuação, custos, contribuições por critério, pesos e RC;
- em **JSON**, com o resultado completo;
- em **TXT**, com o resumo legível;
- por impressão ou PDF.

**Critérios de aceitação.**
- **CA7.1** O CSV descarregado tem um cabeçalho, uma linha por parque, a linha dos pesos e a linha do RC (UI-RF7-01).
- **CA7.2** O JSON descarregado é válido e contém todos os resultados (UI-RF7-02).
- **CA7.3** O TXT contém o parque recomendado e o ranking (UI-RF7-03).
- **CA7.4** A impressão ou PDF gera um documento legível (UI-RF7-04).

**Estado: implementado para CSV, JSON e TXT.** A exportação só é possível para a simulação acabada de calcular, porque não há acesso ao histórico na interface.

## 6. Requisitos não funcionais

| ID | Requisito | Situação atual |
|---|---|---|
| RNF1 | **Tecnologias do enunciado** (slide 7): Visual Studio / C#, WPF ou Windows Forms, LINQ, SQL Server 2017+, XML/XSD com DOM/SAX | **Não cumprido.** O projeto usa TypeScript, React 19 e Vite (cliente), Node 24 com Express 5 (servidor) e SQLite (`node:sqlite`). Ver documento 04, secção 6. A equipa deve confirmar com o docente se a alternativa é aceite |
| RNF2 | Língua: interface e mensagens em português de Portugal | Cumprido |
| RNF3 | Persistência local dos parques e das simulações | Cumprido. Ficheiro SQLite `server/data/d4sp.db` |
| RNF4 | Consistência do método: RC calculado e apresentado, com aviso quando RC ≥ 0,1 | Cumprido |
| RNF5 | Integridade dos dados: as operações de várias linhas são atómicas | Cumprido (transações em `store.ts`) |
| RNF6 | Segurança: autenticação, palavras-passe com hash, escrita reservada a perfis autorizados | Não cumprido na aplicação (ver RF1) |
| RNF7 | Portabilidade: instalação e testes reprodutíveis em Windows | Parcial. `npm test` falha no Windows (documento 05) |
| RNF8 | Instalação fácil (*easy-to-use*), exigida para a entrega final | Pendente |

## 7. Modelo de decisão (AHP)

### 7.1 Hierarquia

| Nível | Conteúdo |
|---|---|
| Objetivo | Escolher o parque de ciência e tecnologia mais adequado |
| Critérios | Os 10 critérios da secção 7.2 |
| Alternativas | Os parques selecionados pelo utilizador (pelo menos 2) |

### 7.2 Os 10 critérios

A ordem é a da matriz de comparações (`shared/criteria.ts`). Nos critérios de **benefício**, um valor maior é melhor. No critério de **custo**, um valor menor é melhor.

| # | Critério | Unidade | Tipo | Limites aceites | Significado |
|---|---|---|---|---|---|
| 1 | Zona geográfica | escala 1–5 | Benefício | 1 a 5 | Atratividade da localização (centros urbanos, universidades, clientes) |
| 2 | Rececionista | horas/dia | Benefício | 0 a 24 | Horas diárias de serviço de receção |
| 3 | Rede Wi-Fi | Mbps | Benefício | ≥ 0 | Velocidade da rede disponibilizada |
| 4 | Salas para reuniões | n.º de salas | Benefício | ≥ 0 | Salas de reunião disponíveis para as empresas residentes |
| 5 | Estacionamento | n.º de lugares | Benefício | ≥ 0 | Lugares de estacionamento disponíveis |
| 6 | Transportes públicos | n.º de linhas | Benefício | ≥ 0 | Linhas com paragem a menos de 500 m |
| 7 | Cantina ou restaurante | escala 1–5 | Benefício | 1 a 5 | Oferta de restauração (1 = inexistente, 5 = excelente) |
| 8 | Área de lazer | escala 1–5 | Benefício | 1 a 5 | Espaços verdes, de descanso e de convívio |
| 9 | Climatização | escala 1–5 | Benefício | 1 a 5 | Qualidade da climatização dos espaços |
| 10 | Preço por m² | €/m²/mês | Custo | ≥ 0 | Renda mensal por metro quadrado |

### 7.3 Pesos dos critérios

O utilizador compara os critérios dois a dois na **escala de Saaty**:

| Valor | Significado |
|---|---|
| 1 | Igual importância |
| 3 | Moderadamente mais importante |
| 5 | Fortemente mais importante |
| 7 | Muito fortemente mais importante |
| 9 | Extremamente mais importante |
| 2, 4, 6, 8 | Valores intermédios |

Os valores 1/2 a 1/9 indicam a preferência inversa.

Com 10 critérios há 45 comparações (o triângulo superior da matriz). A matriz é recíproca: a(j,i) = 1 / a(i,j).

No **modo simples**, o utilizador dá uma nota de 1 a 9 a cada critério. A matriz é então gerada como a(i,j) = nota(i) / nota(j), limitada a [1/9, 9]. Uma matriz gerada assim é sempre consistente.

O vetor de pesos **w** é o **vetor próprio principal** da matriz, calculado pelo método das potências (até 200 iterações, tolerância 10⁻¹²) e normalizado para a soma ser 1.

### 7.4 Consistência

| Medida | Fórmula |
|---|---|
| λmax | Média de (A·w)ᵢ / wᵢ |
| Índice de Consistência | IC = (λmax − n) / (n − 1) |
| Rácio de Consistência | RC = IC / IA |

IA é o índice aleatório de Saaty. Para n = 10, IA = 1,49. Para n ≤ 2, RC = 0. Os juízos consideram-se **consistentes se RC < 0,1**. Caso contrário, a aplicação mostra o resultado com um aviso para rever as comparações.

### 7.5 Prioridades locais, ranking e pontos fortes/fracos

Para cada critério, os passos são:

1. **Normalizar os valores** das alternativas para 0–1, sendo 1 o melhor valor do conjunto:
   - benefício: (v − mín) / (máx − mín);
   - custo: (máx − v) / (máx − mín);
   - se todos os valores forem iguais, todos recebem 1.
2. **Criar a matriz par-a-par** das alternativas: a(i,j) = 1 + 8·(pᵢ − pⱼ) quando pᵢ ≥ pⱼ, e o recíproco no caso contrário. Assim, a maior diferença corresponde a 9 na escala de Saaty.
3. **Calcular a prioridade local** de cada alternativa, que é o vetor próprio dessa matriz.

A seguir:

- **Pontuação final:** pontuação(parque) = Σ peso(critério) × prioridade local(parque, critério). As pontuações somam 1.
- **Ranking:** as alternativas são ordenadas pela pontuação, da maior para a menor. A primeira é a recomendada.
- **Pontos fortes:** critérios em que o parque tem desempenho normalizado ≥ 0,7.
- **Pontos fracos:** critérios em que o desempenho é ≤ 0,3.

Nos pontos fortes e fracos só contam os critérios com valores diferentes entre as alternativas. As listas são ordenadas pelo peso e têm no máximo 3 elementos cada.

### 7.6 Custos operacionais

- **Na aplicação:**
  - custo mensal = preço por m² × área (m²);
  - custo total = custo mensal × duração (meses).
- **Exemplo verificado (API-RF6-03):** UPTEC, 12 €/m² × 80 m² = 960 €/mês; × 24 meses = 23 040 €.
- **Em `database/`:** o esquema prevê ainda custos adicionais (serviços por m², custos mensais fixos e custos únicos, como taxas de adesão), através das tabelas `cost_types` e `park_costs`. Os parques ainda não têm esses custos registados e a aplicação não os usa.

## 8. Dados dos parques

Os 9 parques são parques reais, todos membros da TecParques:

- Taguspark
- Lispolis
- UPTEC
- TECMAIA
- Avepark
- Instituto Pedro Nunes
- Sanjotec
- Parkurbis
- Madan Parque

Os valores dos critérios **não estão todos confirmados**. Na base de dados de `database/`, cada valor regista a sua origem (recolha de 17/12/2026):

| Origem | N.º de valores | Significado |
|---|---|---|
| Confirmado (fonte oficial) | 5 | Publicado pelo parque, por exemplo o Regulamento do AVEPARK (Edital n.º 405/2026) |
| Confirmado (anúncio) | 1 | Preço do Taguspark num anúncio imobiliário |
| Avaliação da equipa | 11 | Notas 1–5 fundamentadas nos serviços publicados pelos parques |
| **Estimativa por confirmar** | **73** | Valores sem origem documentada |

Há uma diferença entre as duas fontes de dados. A aplicação carrega os parques de `server/data/seed.json`, que **não inclui as 10 correções** feitas em `database/`, como o preço do Avepark (6 €/m²) e o Wi-Fi do Madan Parque (1000 Mbps). A interface e o README ainda descrevem os valores como "ilustrativos".

## 9. Rastreabilidade

| Requisito | Componentes da aplicação | Testes de aceitação (doc. 02) | Estado |
|---|---|---|---|
| RF1 | — (só `database/`: `users`, `sessions`) | UI-RF1-01/02, API-RF1-01/02, BD-RF1-01/02/03 | Não implementado |
| RF2 | — (só `database/`: vistas `v_dashboard_*`) | UI-RF2-01, BD-RF2-01 | Não implementado |
| RF3 | `ParkForm.tsx`, `ParksView.tsx`, `POST/PUT/DELETE /api/parks`, `sanitizePark` | UI-RF3-01/02, API-RF3-01 a 09, BD-RF3-01 a 05 | Implementado |
| RF4 | `ParksView.tsx` (`onImport`), `POST /api/parks/import` | UI-RF4-01 a 04, API-RF4-01 a 05 | Implementado (JSON/CSV) |
| RF5 | `ParksView.tsx` (filtro), `GET /api/parks?q=` | UI-RF5-01 a 03, API-RF5-01 a 05, BD-RF5-01 | Implementado (sem tratar acentos) |
| RF6 | `SimulateView.tsx`, `ResultsView.tsx`, `shared/ahp.ts`, `POST /api/ahp/evaluate` | UI-RF6-01 a 03, API-RF6-01 a 13, BD-RF6-01/02, testes unitários | Implementado (validação incompleta) |
| RF7 | `ShareView.tsx`, `GET /api/simulations/:id` | UI-RF7-01 a 04, API-RF7-01 | Implementado (CSV/JSON/TXT) |
