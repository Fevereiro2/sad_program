# D4SP — Sistema de Apoio à Decisão

Aplicação para apoiar a escolha do **Parque de Ciência e Tecnologia** mais adequado para uma empresa ou startup, usando o método **AHP** (Analytic Hierarchy Process, Saaty).

- **Frontend:** React 19 + TypeScript (Vite) — `client/`
- **Backend:** Node + Express 5 + TypeScript (tsx) — `server/`
- **Motor AHP e tipos partilhados:** `shared/` (usado pelo servidor para o cálculo oficial e pelo cliente para mostrar pesos/RC em tempo real)

## Arrancar

```bash
npm install
npm run dev        # API em http://localhost:3001 + frontend em http://localhost:5173
```

Outros comandos:

```bash
npm test           # testes do motor AHP e da localização
npm run typecheck
npm run build      # compila o frontend para client/dist
npm start          # servidor serve a API e o frontend compilado em http://localhost:3001
```

A porta da API pode ser alterada com `API_PORT`.

## Fluxo

1. **Conhecer** — registar, editar, remover, pesquisar, importar (JSON/CSV) e exportar parques.
2. **Simular** — escolher alternativas, área (m²) e duração, e definir a importância dos 10 critérios:
   - *Modo simples:* nota 1–9 por critério (gera uma matriz sempre consistente);
   - *Comparação par-a-par:* as 45 comparações na escala de Saaty, com RC em tempo real e sugestão do par a rever quando RC ≥ 0,1.
3. **Interpretar** — parque recomendado, ranking com a contribuição de cada critério, custos estimados, pontos fortes/fracos e Rácio de Consistência.
4. **Partilhar** — exportar CSV / JSON / TXT, copiar o resumo ou imprimir (PDF).

## Critérios

| # | Critério | Unidade | Sentido |
|---|----------|---------|---------|
| 1 | Zona geográfica | 1–5 | maior é melhor |
| 2 | Rececionista | h/dia | maior é melhor |
| 3 | Rede Wi-Fi | Mbps | maior é melhor |
| 4 | Salas para reuniões | nº | maior é melhor |
| 5 | Estacionamento | lugares | maior é melhor |
| 6 | Transportes públicos | linhas < 500 m | maior é melhor |
| 7 | Cantina ou restaurante | 1–5 | maior é melhor |
| 8 | Área de lazer | 1–5 | maior é melhor |
| 9 | Climatização | 1–5 | maior é melhor |
| 10 | Preço por m² | €/m²/mês | **menor é melhor** |

## Método (resumo)

1. **Pesos dos critérios:** vetor próprio principal da matriz 10×10 de comparações (método das potências).
2. **Consistência:** λmax, IC = (λmax − n)/(n − 1), RC = IC / IA (IA de Saaty; n = 10 → 1,49). RC < 0,1 é aceitável.
3. **Prioridades locais das alternativas:** para cada critério, os valores são normalizados (0–1, invertidos nos critérios de custo) e convertidos numa matriz par-a-par na escala de Saaty (diferença máxima = 9). Daí sai o vetor próprio.
4. **Pontuação final:** Σ peso do critério × prioridade local.
5. **Custos:** preço/m² × área × meses.
6. **Pontos fortes/fracos:** critérios em que o parque está no topo (≥ 70%) ou no fundo (≤ 30%) do conjunto, ordenados pelo peso.

## API

| Método | Rota | Descrição |
|--------|------|-----------|
| GET | `/api/criteria` | Lista dos critérios |
| GET | `/api/parks?q=` | Lista/pesquisa de parques |
| POST | `/api/parks` | Criar parque |
| PUT | `/api/parks/:id` | Atualizar parque |
| DELETE | `/api/parks/:id` | Remover parque |
| POST | `/api/parks/import` | Importar lista de parques |
| POST | `/api/parks/reset` | Repor dados de exemplo |
| POST | `/api/ahp/weights` | Pesos + consistência de uma matriz |
| POST | `/api/ahp/evaluate` | Ranking completo (`parkIds`, `matrix`, `areaM2`, `months`) |
| GET | `/api/simulations` | Histórico de simulações |
| GET | `/api/simulations/:id` | Detalhe (matriz, pesos, ranking) |
| DELETE | `/api/simulations/:id` | Apagar simulação |

## Base de dados (SQLite)

Os dados ficam em `server/data/d4sp.db` (SQLite, através do módulo `node:sqlite` do Node ≥ 22.13, sem dependências nativas).
O esquema está em [`server/db/schema.sql`](server/db/schema.sql) e é criado automaticamente no arranque; se não houver parques, são carregados os de `server/data/seed.json`.

| Tabela | Conteúdo |
|--------|----------|
| `criteria` | Os 10 critérios (sincronizados com `shared/criteria.ts`) |
| `parks` | Parques de ciência e tecnologia |
| `park_values` | Valor de cada parque em cada critério |
| `simulations` | Cada cálculo AHP: área, meses, matriz, RC, recomendado |
| `simulation_weights` | Pesos dos critérios de cada simulação |
| `simulation_results` | Ranking e custos de cada simulação |

Repor os dados de exemplo (o histórico de simulações mantém-se): `npm run db:reset -w server`.
Inspecionar: `sqlite3 server/data/d4sp.db`.

**Os valores de exemplo são ilustrativos** e devem ser substituídos pelos dados recolhidos pela equipa.

## Mapa de parques

Em «Conhecer», o mapa e a tabela usam a mesma lista de `GET /api/parks`. O mapa enquadra o continente e os parques disponíveis, com atalhos para os Açores e a Madeira. Os mosaicos do OpenStreetMap requerem acesso à Internet.

A pesquisa, a região e os intervalos dos dez critérios filtram todos os resultados. A paginação afeta apenas a tabela. Clique num marcador para abrir a página do parque ou no nome para centrar o mapa. Em «Ver 10 critérios» pode consultar, editar ou eliminar o parque.

Clique na linha para selecionar ou desselecionar um parque. Com o teclado, use Enter ou Espaço sobre o nome. As escolhas mantêm-se entre páginas e filtros. Com dois ou mais parques selecionados, «Avançar para simulação» transfere a seleção para «Simular», preservando a matriz, a área e a duração.

O servidor envia a morada e a cidade, ou apenas a cidade, ao [Photon](https://github.com/komoot/photon) para obter coordenadas em Portugal. Uma localização por cidade é aproximada. Os pedidos são sequenciais, com uma pausa de 1,1 segundos. Para utilização intensiva, configure `D4SP_PHOTON_URL` com o URL completo de uma instância própria compatível com `/api/`.

O servidor verifica os registos sem coordenadas no arranque e depois de alterações. Enquanto a pesquisa decorre, a listagem indica `geocoding: true`. Quando encontra uma localização, guarda as coordenadas na base de dados (colunas `latitude` e `longitude` da tabela `parks`). Se a pesquisa falhar, o parque continua disponível na tabela e na simulação. Pode corrigir a morada ou importar coordenadas explícitas.

## Formato CSV de importação

Separador `;` ou `,`, com cabeçalho:

```
name;city;region;address;latitude;longitude;zona;rececionista;wifi;salas;estacionamento;transportes;cantina;lazer;climatizacao;preco
```

Os campos `address`, `latitude` e `longitude` são opcionais em CSV e JSON. Indique as duas coordenadas em graus decimais ou deixe ambas em branco para localização automática. Inclua `id` para atualizar um parque existente.
