# D4SP — Base de dados local (SQLite)

Base de dados do **D4SP — Decision Support System for Science Park Selection** (SAD, ISPGAYA 2026/2027).
Um único ficheiro, `d4sp.db`, sem servidor. Abre-se com C# (`Microsoft.Data.Sqlite`), Node (`node:sqlite`, `better-sqlite3`), Python (`sqlite3`), DB Browser for SQLite ou VS Code.

## Ficheiros

| Ficheiro | Conteúdo |
|---|---|
| `schema.sql` | Esquema: tabelas, índices, triggers, pesquisa FTS5 e vistas |
| `seed.sql` | Dados iniciais: configuração, perfis, 10 critérios, escala de Saaty, índice aleatório, regiões, tipos de custo e os 9 parques de exemplo |
| `build_database.py` | Cria o `d4sp.db`: aplica o esquema e o seed, cria os utilizadores (password encriptada), calcula 2 simulações AHP de exemplo e valida tudo |
| `queries.sql` | Consultas prontas a usar, organizadas por requisito (RF1 a RF7) |
| `d4sp.db` | A base de dados já construída |

## Criar / recriar a base de dados

```bash
cd database
python build_database.py            # cria d4sp.db (não substitui um ficheiro que já exista)
python build_database.py --force    # apaga e recria (perdem-se os dados atuais)
```

Precisa de Python 3.10 ou mais recente. Só usa a biblioteca padrão.

Sem Python, só com a linha de comandos do SQLite (fica sem utilizadores nem simulações):

```bash
sqlite3 d4sp.db < schema.sql
sqlite3 d4sp.db < seed.sql
```

> **Importante:** o SQLite só aplica as chaves estrangeiras se a ligação executar `PRAGMA foreign_keys = ON;` logo depois de abrir. Faça isto sempre na aplicação.

## Utilizadores iniciais

| Utilizador | Password | Perfil |
|---|---|---|
| `admin` | `Admin@2026` | Administrador (tem de mudar a password no 1.º login) |
| `analista` | `Analista@2026` | Analista |
| `demo` | `Demo@2026` | Utilizador |

As passwords são guardadas como **PBKDF2-HMAC-SHA256**, com 100 000 iterações, salt aleatório de 16 bytes e resultado de 32 bytes, tudo em hexadecimal. Nunca ficam em texto simples. Para as verificar:

```csharp
// C# (.NET 6+)
byte[] hash = Rfc2898DeriveBytes.Pbkdf2(password, Convert.FromHexString(salt), iterations,
                                        HashAlgorithmName.SHA256, 32);
bool ok = CryptographicOperations.FixedTimeEquals(hash, Convert.FromHexString(passwordHash));
```

```ts
// Node
import { pbkdf2Sync, timingSafeEqual } from 'node:crypto';
const ok = timingSafeEqual(pbkdf2Sync(password, Buffer.from(salt, 'hex'), iterations, 32, 'sha256'),
                           Buffer.from(passwordHash, 'hex'));
```

Nas sessões guarda-se apenas o hash SHA-256 do token, nunca o próprio token.

## Correspondência com os requisitos do professor

| Requisito | Tabelas / vistas |
|---|---|
| **RF1** Autenticação | `roles`, `users`, `sessions`, `login_audit` (bloqueio após 5 tentativas falhadas, configurável em `settings`) |
| **RF2** Dashboard | `v_dashboard_kpis`, `v_dashboard_parks_by_region`, `v_dashboard_criteria_weights`, `v_dashboard_park_popularity`, `v_dashboard_simulations_by_month`, `v_simulation_summary` |
| **RF3** Introduzir parque | `parks`, `park_values`, `regions`, `park_costs`, `cost_types`. Os valores são validados contra os limites do critério por triggers |
| **RF4** Importar parques | `imports`, `import_errors` (JSON/CSV/XML); `parks.source = 'import'` e `parks.import_id` |
| **RF5** Pesquisar parques | `parks_fts` (FTS5, ignora acentos), índices por nome/cidade/região, `v_parks_wide` para filtros por critério |
| **RF6** Simulação (AHP, custos, pontos fortes/fracos) | `simulations`, `simulation_parks`, `simulation_park_values`, `simulation_importance`, `simulation_comparisons`, `simulation_weights`, `simulation_alt_consistency`, `simulation_results`, `simulation_result_details`, `simulation_highlights` |
| **RF7** Exportar resultados | `exports`, `v_simulation_ranking`. O `queries.sql` inclui uma exportação JSON gerada pelo próprio SQLite |

## Modelo de dados

```mermaid
erDiagram
    roles ||--o{ users : "perfil"
    users ||--o{ sessions : "abre"
    users ||--o{ login_audit : "tenta"
    users ||--o{ parks : "cria"
    users ||--o{ imports : "executa"
    users ||--o{ simulations : "realiza"
    users ||--o{ exports : "exporta"

    regions ||--o{ parks : "localiza"
    imports ||--o{ parks : "origina"
    imports ||--o{ import_errors : "regista"
    parks ||--o{ park_values : "tem"
    criteria ||--o{ park_values : "mede"
    parks ||--o{ park_costs : "tem"
    cost_types ||--o{ park_costs : "classifica"

    simulations ||--o{ simulation_parks : "alternativas"
    parks ||--o{ simulation_parks : "avaliado em"
    simulation_parks ||--o{ simulation_park_values : "fotografia"
    simulations ||--o{ simulation_importance : "modo simples"
    simulations ||--o{ simulation_comparisons : "matriz par-a-par"
    simulations ||--o{ simulation_weights : "pesos"
    simulations ||--o{ simulation_alt_consistency : "RC por critério"
    simulation_parks ||--|| simulation_results : "ranking/custos"
    simulation_results ||--o{ simulation_result_details : "por critério"
    simulation_results ||--o{ simulation_highlights : "fortes/fracos"
    simulations ||--o{ exports : "exportada"
    parks |o--o{ simulations : "recomendado"
```

Tabelas de apoio sem relações: `settings`, `saaty_scale`, `random_index`, `audit_log`, `parks_fts`.

### Hierarquia AHP na base de dados

| Nível AHP | Onde fica |
|---|---|
| Objetivo: escolher o melhor parque | `simulations` |
| Critérios (10) | `criteria`. A coluna `position` define a ordem da matriz |
| Alternativas | `simulation_parks` + `simulation_park_values` |
| Juízos sobre os critérios | `simulation_comparisons` (45 comparações do triângulo superior) ou `simulation_importance` (modo simples, notas 1–9) |
| Vetor de prioridades + consistência | `simulation_weights` e as colunas `lambda_max`, `ci`, `ri`, `cr` e `is_consistent` de `simulations` |
| Prioridades locais das alternativas | `simulation_result_details.local_priority` e `simulation_alt_consistency` |
| Síntese | `simulation_results.score` e `rank`. Contribuição = peso × prioridade local |

### Decisões de desenho

- **Valores em formato longo** (`park_values`: parque × critério). Acrescentar ou desativar um critério não obriga a alterar tabelas. A vista `v_parks_wide` devolve o formato "uma coluna por critério", igual ao usado pela aplicação e pelo CSV.
- **Simulações reproduzíveis.** `simulation_park_values` guarda uma cópia dos valores usados. Assim, editar um parque mais tarde não altera resultados antigos. Um parque usado numa simulação também não pode ser apagado (`ON DELETE RESTRICT`); desativa-se com `is_active = 0`.
- **Matriz recíproca sem redundância.** Só se guarda o triângulo superior (um trigger obriga a isso). A vista `v_simulation_matrix` reconstrói a matriz n×n completa.
- **Custos operacionais.** Renda = preço/m² × área. A tabela `park_costs` permite acrescentar outros custos (serviços por m², custos mensais fixos e custos únicos), e `simulation_results` separa renda, custos extra, custos únicos e total. Os parques de exemplo ainda não têm custos extra registados.
- **Integridade:** `CHECK` em todos os domínios (escala de Saaty, tipos, intervalos 0–1), triggers para os limites dos critérios, `updated_at` automático e `audit_log` das alterações aos parques.

## Dados de exemplo

### Parques

São 9 parques de ciência e tecnologia reais, todos membros da [TecParques](https://tecparques.pt/). Os contactos (morada, site, email e telefone) foram tirados dos sites oficiais.

Os valores de partida vêm de `server/data/seed.json`, cuja origem não está documentada. A 2026-12-17 a equipa procurou cada valor em fontes públicas. Cada valor de `park_values` indica a sua origem em `source_type`:

| `source_type` | Significado | Nº de valores |
|---|---|---|
| `official` | Publicado pelo parque (site, regulamento, tabela de preços) | 5 |
| `listing` | Anúncio de mercado (portal imobiliário) | 1 |
| `assessment` | Avaliação 1–5 da equipa, fundamentada nos serviços publicados | 11 |
| `estimate` | Estimativa ainda por confirmar junto do parque | 73 |

As colunas `source_url`, `source_note` e `collected_at` guardam a fonte, a citação e a data. Quando não há fonte, a nota diz o que se encontrou e o que falta confirmar.

**Valores corrigidos face ao seed original:**

| Parque | Critério | Antes | Agora | Fonte |
|---|---|---|---|---|
| Avepark | Preço por m² | 6,5 | **6** | Regulamento do AVEPARK, Edital n.º 405/2026, Anexo II |
| Avepark | Salas para reuniões | 7 | **1** | Mesmo regulamento, art. 8.º |
| Madan Parque | Rede Wi-Fi | 500 | **1000** | Fibra 1000/400 Mbps (programa BOX) |
| Parkurbis | Rececionista | 8 | **9** | Horário de funcionamento 9h–18h |
| Sanjotec | Salas para reuniões | 6 | **3** | Tabela de aluguer de espaços 2026 |
| Taguspark | Preço por m² | 14,5 | **14,13** | Anúncio no idealista (Núcleo Central) |
| Sanjotec | Cantina | 2 | **4** | Tem cafetaria e restaurante |
| Lispolis | Cantina | 4 | **3** | Só tem copa e cafetaria |
| TecMaia | Área de lazer | 4 | **5** | Ténis, padel, futebol e zona verde |
| Parkurbis | Climatização | 3 | **4** | Salas de incubação com ar condicionado |

**O que os parques não publicam:** a velocidade do Wi-Fi (exceto o Madan), o número de lugares de estacionamento, as horas de receção (exceto o Parkurbis) e o preço por m² de UPTEC, Lispolis, IPN, TecMaia, Sanjotec, Parkurbis e Madan, todos "sob consulta". Estes valores têm de ser pedidos aos parques. A vista `v_park_values_to_confirm` lista as 73 perguntas, com o email e o telefone de cada parque:

```sql
SELECT * FROM v_park_data_quality;        -- % de valores com fonte por parque
SELECT * FROM v_park_values_to_confirm;   -- o que perguntar a cada parque
```

Para registar uma resposta de um parque:

```sql
UPDATE park_values
   SET value = 12, source_type = 'official',
       source_url = 'email de geral@uptec.up.pt, 2027-01-05',
       source_note = 'Resposta por email da UPTEC', collected_at = '2027-01-05'
 WHERE park_id = 'uptec' AND criterion_id = 'preco';
```

### Simulações

Há 2 simulações calculadas com o mesmo algoritmo de `shared/ahp.ts`. Os resultados foram comparados com o motor da aplicação e coincidem (diferença inferior a 10⁻¹⁶):

1. *Startup TIC no Norte/Centro* (modo simples, 80 m², 24 meses): **UPTEC** recomendado, RC = 0.
2. *Empresa de serviços na AML* (par-a-par, 200 m², 36 meses): **Taguspark** recomendado, RC = 0,009.

## Configuração (`settings`)

| Chave | Valor | Significado |
|---|---|---|
| `cr_threshold` | 0.1 | RC máximo aceitável |
| `strength_threshold` / `weakness_threshold` | 0.7 / 0.3 | Limites dos pontos fortes / fracos |
| `max_highlights` | 3 | Nº máximo de pontos fortes/fracos por parque |
| `session_hours` | 8 | Duração da sessão |
| `max_failed_logins` / `lockout_minutes` | 5 / 15 | Bloqueio da conta |
| `password_iterations` | 100000 | Iterações PBKDF2 |
