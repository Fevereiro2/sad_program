# D4SP — Revisão de Código I

**Unidade curricular:** Sistemas de Apoio à Decisão — ISPGAYA, 2026/2027
**Entrega:** 2.º momento de avaliação (18/12/2026)
**Âmbito:** repositório `Fevereiro2/sad_program`, commit `d668398` (branch `mauro-dev`, com a mesma árvore que `origin/main` `e52b823`)
**Data da revisão:** 18/12/2026

---

## 1. Método

1. **Leitura integral** dos ficheiros de código:
   - `client/src`;
   - `server/src`;
   - `server/db/schema.sql`;
   - `shared/`;
   - `database/`.
   Foram também revistas as configurações: `package.json`, `tsconfig`, `vite.config` e `.gitignore`.
2. **Execução** numa cópia isolada do repositório:
   - instalação, testes unitários, verificação de tipos e build;
   - testes à API e à interface (documentos 02 e 05).
3. **Inspeção da base de dados** que o servidor usa, tal como está no commit, com `git show` sobre `server/data/d4sp.db*`.
4. **Classificação** de cada constatação: Alta (bloqueia um requisito ou cria risco de segurança), Média (afeta a qualidade ou a manutenção), Baixa (melhoria) ou Info.

A revisão foi feita com apoio de uma ferramenta de IA (Claude Code). As constatações foram confirmadas com o código e, sempre que possível, com testes executados. A equipa deve validá-las.

## 2. Arquitetura

| Módulo | Ficheiros | Linhas | Responsabilidade |
|---|---|---|---|
| `client/src` | 12 (`.ts`, `.tsx`, `.css`) | 1538 | Interface React 19 + Vite com 4 separadores: Conhecer, Simular, Interpretar e Partilhar. Também o mapa Leaflet e a importação com papaparse |
| `server/src` | 8 (3 com testes) | 763 | API REST em Express 5: parques, AHP e simulações. Persistência em SQLite e geolocalização |
| `server/db/schema.sql` | 1 | 73 | Esquema com 6 tabelas: `criteria`, `parks`, `park_values`, `simulations`, `simulation_weights`, `simulation_results` |
| `shared/` | 3 | 370 | Motor AHP (`ahp.ts`), os 10 critérios (`criteria.ts`) e os tipos partilhados entre cliente e servidor |
| `database/` | 4 (`.sql`, `.py`) | 1614 | BD SQLite alternativa e completa: 28 tabelas, 14 vistas, 12 triggers e pesquisa FTS5, com utilizadores e proveniência dos dados. **Não está ligada à aplicação** |

```
Browser (React) ──HTTP/JSON──► Express (server/src/index.ts)
                                 ├─ store.ts ──► node:sqlite ──► server/data/d4sp.db (WAL)
                                 ├─ shared/ahp.ts (cálculo AHP, também usado no cliente)
                                 └─ geocode.ts ──► Photon (serviço externo, ao arrancar)
```

### 2.1 Persistência efetivamente usada

- A aplicação usa **`server/data/d4sp.db`**. O ficheiro é aberto em `server/src/db.ts` com `node:sqlite`, em modo WAL.
- O esquema é o de `server/db/schema.sql`. Os dados iniciais vêm de `server/data/seed.json`.
- A base `database/d4sp.db` e os ficheiros `database/*.sql` **não são lidos por nenhum código da aplicação**.

No commit revisto, o ficheiro principal `server/data/d4sp.db` tem 4096 bytes. Os dados (9 parques e 9 simulações de teste de 17/12) estão em `d4sp.db-wal`, com 506 792 bytes. A integridade e as chaves estrangeiras foram verificadas e estão corretas.

### 2.2 Estado das funcionalidades

| Funcionalidade | Estado no código | Evidência |
|---|---|---|
| Autenticação (RF1) | **Não existe.** Não há rota de login, middleware de autenticação nem ecrã de login. Há utilizadores e perfis apenas em `database/` | `server/src/index.ts`, `client/src/App.tsx`; testes API-RF1-01/02 |
| Dashboard (RF2) | **Não existe.** Há 4 separadores e nenhum painel de indicadores | `client/src/App.tsx`; teste UI-RF2-01 |
| Registo de parques (RF3) | Implementado: CRUD em `/api/parks`, com validação em `store.ts` (`sanitizePark`) e no formulário | Testes UI-RF3-*, API-RF3-* |
| Importação (RF4) | JSON e CSV com tudo ou nada, numa transação. Não há importação em XML | `store.ts`, `ParksView.tsx` |
| Pesquisa (RF5) | Por nome, cidade e região. Distingue acentos | `index.ts` (`GET /api/parks?q=`) e `ParksView.tsx` |
| Simulação AHP (RF6) | Implementada: vetor próprio, RC, prioridades locais, ranking, custos, pontos fortes e fracos. A validação dos dados de entrada tem lacunas | `shared/ahp.ts`; COD-02, COD-05 |
| Exportação (RF7) | CSV, JSON, TXT, cópia e impressão, feitas no cliente | `ShareView.tsx`; UI-RF7-01/02/03 |
| Histórico de simulações | Gravado no servidor e disponível na API (`/api/simulations`), mas **não aparece na interface** | `store.ts`, `client/src/api.ts` |

### 2.3 Diferenças em relação à tecnologia do enunciado

| Enunciado | Implementação atual | Observação |
|---|---|---|
| C# / .NET, WPF ou WinForms | TypeScript: React 19 no browser e Node 24 com Express 5 | Aplicação web e não de desktop |
| LINQ | SQL com prepared statements (`node:sqlite`) e métodos de arrays em TypeScript | — |
| SQL Server | SQLite: `server/data/d4sp.db`, mais `database/d4sp.db` não integrada | O esquema de `database/` tem notas de compatibilidade com SQL Server |
| XML/XSD com DOM e SAX | JSON e CSV | Falta a importação em XML e a validação por XSD |
| Instalação *easy-to-use* | `npm ci`, `npm run build` e `npm start` (requer Node ≥ 22.13; testado com o 24) | Não há instalador |

**É preciso confirmar com o docente** se a alternativa web é aceite. Se não for, o trabalho de migração tem de entrar no planeamento até 08/01/2027.

## 3. Constatações

| ID | Gravidade | Ficheiro / local | Constatação | Impacto | Correção proposta |
|---|---|---|---|---|---|
| R01 | Alta | `server/src/index.ts` (todas as rotas; `app.use(cors())` na linha 12; `app.listen` na linha 127) | Não há autenticação nem autorização. O CORS está aberto a qualquer origem. As rotas `POST /api/parks/reset`, `DELETE /api/parks/:id` e `DELETE /api/simulations/:id` estão expostas. O servidor aceita ligações em todas as interfaces de rede | Qualquer pessoa na rede pode alterar ou apagar dados. O RF1 não é cumprido | Criar `/api/auth/login` com sessão ou token. Proteger as rotas de escrita com um middleware por perfil. Limitar o CORS à origem do cliente. Ligar o servidor a `127.0.0.1` por omissão |
| R02 | Alta | `client/src/App.tsx` | Não há dashboard | O RF2 não é cumprido | Criar uma vista com indicadores (n.º de parques, simulações recentes, vencedor mais frequente) a partir de `/api/simulations` |
| R03 | Média | `server/db/schema.sql`, `server/data/seed.json`, `database/` | Há dois esquemas e duas bases de dados. A aplicação usa a mais simples. O `seed.json` não tem 10 correções feitas em `database/`. Exemplos: Avepark `salas` 7 em vez de 1; Madan `wifi` 500 em vez de 1000; Taguspark `preco` 14.5 em vez de 14.13 | Os resultados da aplicação usam dados desatualizados. Há trabalho duplicado | Escolher uma única fonte de dados. Migrar o servidor para o esquema de `database/` ou atualizar o `seed.json` a partir dela. Acrescentar um teste que compare as duas |
| R04 | Média | `server/data/d4sp.db*`, `.gitignore` (commit `b586baf`) | A BD do servidor está no Git com os ficheiros `-wal` e `-shm`. Os dados só existem no WAL. A exclusão no `.gitignore` foi removida | Há conflitos sempre que a aplicação corre, e simulações de teste entram no repositório. Um commit do `.db` sem o WAL perde os dados | Repor `server/data/*.db*` no `.gitignore` e retirar os ficheiros do índice com `git rm --cached`. A base é criada pelo `seed.json` (`npm run db:reset -w server`) |
| R05 | Média | `server/package.json` (script `test`) | `D4SP_DB=:memory: node ...` só funciona em shells POSIX. No Windows (cmd/PowerShell) o `npm test` falha | O teste de sobrevivência falha no passo `npm test` (COD-01) | Usar `cross-env`, ou definir `process.env.D4SP_DB ??= ':memory:'` num ficheiro de setup carregado com `--import` |
| R06 | Média | `shared/ahp.ts`, `normalizeMatrix` (linhas 36–49) | Só rejeita valores ≤ 0 ou não finitos. A função `clampSaaty` existe (linha 31), mas **não é chamada** | A API aceita 1000 como comparação (API-RF6-10): o RC fica 0,688 e o resultado não tem sentido | Rejeitar valores fora de [1/9, 9] com `ValidationError`, ou aplicar `clampSaaty` |
| R07 | Baixa | `server/src/index.ts`, `POST /api/ahp/evaluate` | `parkIds` duplicados são aceites (API-RF6-12) | O mesmo parque aparece duas vezes e distorce as prioridades | Remover os duplicados com `new Set` ou devolver 400 |
| R08 | Baixa | `shared/ahp.ts`, `evaluate` (linhas 106–107) | Área e meses negativos passam a 0 com `Math.max`, sem aviso (API-RF6-11) | O custo apresentado é 0 € em vez de um erro | Validar a área ≥ 1 m² e os meses ≥ 1 e devolver 400 |
| R09 | Média | `server/src/index.ts`, tratamento de erros (linhas 113–124) | Qualquer `Error` simples passa a HTTP 400 e a mensagem é enviada ao cliente | Mensagens internas (SQLite, sistema de ficheiros) podem chegar ao utilizador | Usar só `ValidationError` para 400. Os restantes erros devem dar 500 com uma mensagem genérica |
| R10 | Baixa | `server/src/index.ts` (`GET /api/parks`), `client/src/components/ParksView.tsx` | A pesquisa distingue acentos ("guimaraes" não encontra "Guimarães", API-RF5-05). A lógica de filtro está duplicada no cliente e no servidor | Pior experiência de utilização. As duas lógicas podem divergir | Normalizar com `normalize('NFD').replace(/\p{M}/gu, '')` numa função em `shared/`, ou usar a FTS5 de `database/` |
| R11 | Baixa | `client/src/api.ts` | O cliente não usa `/api/simulations` | O histórico gravado não aparece na interface | Acrescentar uma lista do histórico (pode alimentar o R02) |
| R12 | Baixa | `client/src/components/ParksView.tsx:131`, `README.md:94` | O texto diz que os valores são "ilustrativos" | Contradiz a recolha de dados com fontes (5 oficiais, 1 de listagem, 11 avaliações da equipa, 73 estimativas) | Substituir por uma indicação da proveniência por valor |
| R13 | Média | `database/DOCUMENTACAO.md` (secção de utilizadores iniciais) | A documentação mostra as palavras-passe iniciais em texto simples. Os valores não são reproduzidos aqui | Credenciais públicas no repositório | Retirar as palavras-passe do documento. Gerá-las no primeiro arranque ou lê-las de uma variável de ambiente. Mantém-se a obrigação de mudar a palavra-passe no primeiro login |
| R14 | Baixa | `server/src/geocode.ts` (linha 16) | Em cada arranque, o servidor envia moradas ao serviço externo Photon (`photon.komoot.io`) | Depende da rede. Partilha dados com terceiros. O mapa fica vazio quando não há rede ("0 de 1 no mapa", UI-RF3-03) | Guardar as coordenadas na BD (já acontece depois da primeira resolução) e evitar novos pedidos. Documentar o serviço. Permitir desligá-lo |
| R15 | Info | — | Não há importação em XML nem validação por XSD (pedidas no enunciado) | Requisito tecnológico em falta | Acrescentar um importador XML com XSD ou confirmar com o docente que pode ser dispensado |

### 3.1 Pontos positivos

- **SQL seguro:** usa sempre prepared statements, sem concatenar SQL (`store.ts`).
- **Transações:**
  - as gravações de parque e de simulação são transacionais;
  - a importação é atómica: um ficheiro inválido não deixa dados parciais (UI-RF4-04, API-RF4-*).
- **Motor AHP partilhado** entre cliente e servidor. O resultado na interface é igual ao da API (COD-05).
- **TypeScript em modo `strict`** nos dois pacotes. A verificação de tipos passa sem erros (COD-03).
- **Testes unitários:** 14 testes (AHP 6, geocode 3, store 5), todos aprovados (COD-02).
- **Validação dos parques** no servidor (`sanitizePark`) e no formulário (limites `min`/`max`).
- **BD de `database/`:** bem normalizada, com triggers de integridade e proveniência dos dados por valor. Foi reconstruída sem erros (documento 05).

## 4. Prioridades recomendadas até 08/01/2027

| Prioridade | Constatações |
|---|---|
| 1 | R01, R02 (requisitos RF1 e RF2) e R13 (credenciais públicas) |
| 2 | R03, R04 (uma única fonte de dados e o repositório limpo) e R06, R08, R09 (validação) |
| 3 | R05, R07, R10, R11, R12, R14 e R15 |
