-- =============================================================================
--  D4SP — Decision Support System for Science Park Selection
--  Base de dados local SQLite — ESQUEMA (DDL)
--  ISPGAYA · Sistemas de Apoio à Decisão · 2026/2027
--
--  Organização:
--    0. Configuração
--    1. Autenticação ............................. RF1
--    2. Dados de referência (critérios, AHP)
--    3. Parques de ciência ....................... RF3, RF5
--    4. Importações .............................. RF4
--    5. Simulações AHP ........................... RF6
--    6. Exportações .............................. RF7
--    7. Auditoria
--    8. Pesquisa de texto (FTS5) ................. RF5
--    9. Vistas (dashboard e relatórios) .......... RF2
--
--  NOTA: o SQLite só aplica as chaves estrangeiras se cada ligação executar
--        PRAGMA foreign_keys = ON;
-- =============================================================================

PRAGMA foreign_keys = ON;

-- -----------------------------------------------------------------------------
-- 0. CONFIGURAÇÃO
-- -----------------------------------------------------------------------------

-- Parâmetros globais da aplicação (limiar do RC, limites dos pontos fortes/fracos, ...)
CREATE TABLE settings (
    key          TEXT PRIMARY KEY,
    value        TEXT NOT NULL,
    description  TEXT
);

-- -----------------------------------------------------------------------------
-- 1. AUTENTICAÇÃO (RF1)
-- -----------------------------------------------------------------------------

CREATE TABLE roles (
    id           INTEGER PRIMARY KEY,
    code         TEXT NOT NULL UNIQUE,              -- admin | analyst | user
    name         TEXT NOT NULL,
    description  TEXT
);

CREATE TABLE users (
    id                   INTEGER PRIMARY KEY AUTOINCREMENT,
    username             TEXT NOT NULL UNIQUE COLLATE NOCASE,
    email                TEXT NOT NULL UNIQUE COLLATE NOCASE,
    full_name            TEXT NOT NULL,
    -- Password guardada como PBKDF2-HMAC-SHA256 (nunca em texto simples)
    password_hash        TEXT NOT NULL,             -- hex
    password_salt        TEXT NOT NULL,             -- hex (16 bytes)
    password_algorithm   TEXT NOT NULL DEFAULT 'pbkdf2_sha256',
    password_iterations  INTEGER NOT NULL DEFAULT 100000 CHECK (password_iterations >= 10000),
    role_id              INTEGER NOT NULL REFERENCES roles(id),
    is_active            INTEGER NOT NULL DEFAULT 1 CHECK (is_active IN (0, 1)),
    must_change_password INTEGER NOT NULL DEFAULT 0 CHECK (must_change_password IN (0, 1)),
    failed_attempts      INTEGER NOT NULL DEFAULT 0 CHECK (failed_attempts >= 0),
    locked_until         TEXT,                      -- ISO-8601; NULL = não bloqueado
    last_login_at        TEXT,
    created_at           TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
    updated_at           TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
    CHECK (email LIKE '%_@_%._%')
);
CREATE INDEX ix_users_role ON users(role_id);

-- Sessões ativas (guarda-se só o hash do token, nunca o token)
CREATE TABLE sessions (
    id           INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id      INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    token_hash   TEXT NOT NULL UNIQUE,              -- SHA-256 do token
    created_at   TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
    expires_at   TEXT NOT NULL,
    revoked_at   TEXT,
    ip_address   TEXT,
    user_agent   TEXT,
    CHECK (expires_at > created_at)
);
CREATE INDEX ix_sessions_user ON sessions(user_id);
CREATE INDEX ix_sessions_expires ON sessions(expires_at);

-- Registo de tentativas de login (sucesso e falha)
CREATE TABLE login_audit (
    id                  INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id             INTEGER REFERENCES users(id) ON DELETE SET NULL,
    username_attempted  TEXT NOT NULL,
    success             INTEGER NOT NULL CHECK (success IN (0, 1)),
    reason              TEXT,                       -- ex.: 'wrong_password', 'locked', 'inactive'
    ip_address          TEXT,
    attempted_at        TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
CREATE INDEX ix_login_audit_user ON login_audit(user_id, attempted_at);

-- -----------------------------------------------------------------------------
-- 2. DADOS DE REFERÊNCIA (critérios e método AHP)
-- -----------------------------------------------------------------------------

-- Critérios de decisão (nível 2 da hierarquia AHP). A ordem (position) é a ordem
-- da matriz de comparações par-a-par usada pela aplicação.
CREATE TABLE criteria (
    id           TEXT PRIMARY KEY,                  -- zona, rececionista, ..., preco
    position     INTEGER NOT NULL UNIQUE CHECK (position >= 1),
    name         TEXT NOT NULL UNIQUE,
    unit         TEXT NOT NULL,
    type         TEXT NOT NULL CHECK (type IN ('benefit', 'cost')),  -- benefit: maior é melhor
    min_value    REAL,
    max_value    REAL,
    description  TEXT,
    is_active    INTEGER NOT NULL DEFAULT 1 CHECK (is_active IN (0, 1)),
    CHECK (min_value IS NULL OR max_value IS NULL OR min_value <= max_value)
);

-- Escala fundamental de Saaty (1..9)
CREATE TABLE saaty_scale (
    value        INTEGER PRIMARY KEY CHECK (value BETWEEN 1 AND 9),
    label        TEXT NOT NULL,
    description  TEXT
);

-- Índice de consistência aleatório (IA / RI) de Saaty por ordem da matriz
CREATE TABLE random_index (
    n            INTEGER PRIMARY KEY CHECK (n >= 1),
    ri           REAL NOT NULL CHECK (ri >= 0)
);

-- -----------------------------------------------------------------------------
-- 3. PARQUES DE CIÊNCIA E TECNOLOGIA (RF3, RF5)
-- -----------------------------------------------------------------------------

CREATE TABLE regions (
    id           INTEGER PRIMARY KEY AUTOINCREMENT,
    name         TEXT NOT NULL UNIQUE,
    nuts_code    TEXT                               -- NUTS II (ex.: PT11 = Norte)
);

CREATE TABLE parks (
    id           TEXT PRIMARY KEY,                  -- slug (ex.: 'uptec') ou UUID
    name         TEXT NOT NULL,
    city         TEXT NOT NULL DEFAULT '',
    region_id    INTEGER REFERENCES regions(id) ON DELETE SET NULL,
    address      TEXT,
    postal_code  TEXT,
    latitude     REAL CHECK (latitude  IS NULL OR latitude  BETWEEN -90  AND 90),
    longitude    REAL CHECK (longitude IS NULL OR longitude BETWEEN -180 AND 180),
    description  TEXT,
    website      TEXT,
    email        TEXT,
    phone        TEXT,
    source       TEXT NOT NULL DEFAULT 'manual' CHECK (source IN ('seed', 'manual', 'import')),
    import_id    INTEGER REFERENCES imports(id) ON DELETE SET NULL,
    is_active    INTEGER NOT NULL DEFAULT 1 CHECK (is_active IN (0, 1)),
    created_by   INTEGER REFERENCES users(id) ON DELETE SET NULL,
    created_at   TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
    updated_at   TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
    CHECK (length(trim(name)) > 0)
);
CREATE INDEX ix_parks_name   ON parks(name COLLATE NOCASE);
CREATE INDEX ix_parks_city   ON parks(city COLLATE NOCASE);
CREATE INDEX ix_parks_region ON parks(region_id);
CREATE INDEX ix_parks_active ON parks(is_active);

-- Valor de cada parque em cada critério (alternativa × critério).
-- Formato "longo": acrescentar um critério não obriga a alterar a tabela.
-- Cada valor guarda a sua ORIGEM, para se saber o que está confirmado:
--   official  → publicado pelo próprio parque (site, regulamento, tabela de preços)
--   listing   → anúncio de mercado (portal imobiliário)
--   assessment→ avaliação da equipa (escalas 1–5) fundamentada em fonte indicada
--   estimate  → estimativa por confirmar junto do parque
CREATE TABLE park_values (
    park_id      TEXT NOT NULL REFERENCES parks(id) ON DELETE CASCADE,
    criterion_id TEXT NOT NULL REFERENCES criteria(id) ON DELETE RESTRICT,
    value        REAL NOT NULL,
    source_type  TEXT NOT NULL DEFAULT 'estimate'
                 CHECK (source_type IN ('official', 'listing', 'assessment', 'estimate')),
    source_url   TEXT,
    source_note  TEXT,
    collected_at TEXT,                              -- data da recolha (AAAA-MM-DD)
    updated_at   TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
    PRIMARY KEY (park_id, criterion_id),
    CHECK (source_type = 'estimate' OR source_url IS NOT NULL)
) WITHOUT ROWID;
CREATE INDEX ix_park_values_criterion ON park_values(criterion_id, value);

-- Tipos de custo operacional (para além da renda por m²)
CREATE TABLE cost_types (
    id           TEXT PRIMARY KEY,                  -- rent, condo, energy, ...
    name         TEXT NOT NULL UNIQUE,
    basis        TEXT NOT NULL CHECK (basis IN ('per_m2_month', 'per_month', 'one_off')),
    description  TEXT
);

-- Custos operacionais adicionais de cada parque (condomínio, energia, adesão, ...)
CREATE TABLE park_costs (
    park_id      TEXT NOT NULL REFERENCES parks(id) ON DELETE CASCADE,
    cost_type_id TEXT NOT NULL REFERENCES cost_types(id) ON DELETE RESTRICT,
    amount       REAL NOT NULL CHECK (amount >= 0), -- € na base definida em cost_types.basis
    notes        TEXT,
    PRIMARY KEY (park_id, cost_type_id)
) WITHOUT ROWID;

-- -----------------------------------------------------------------------------
-- 4. IMPORTAÇÕES (RF4)
-- -----------------------------------------------------------------------------

CREATE TABLE imports (
    id             INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id        INTEGER REFERENCES users(id) ON DELETE SET NULL,
    file_name      TEXT NOT NULL,
    format         TEXT NOT NULL CHECK (format IN ('json', 'csv', 'xml')),
    status         TEXT NOT NULL DEFAULT 'pending'
                   CHECK (status IN ('pending', 'completed', 'partial', 'failed')),
    rows_total     INTEGER NOT NULL DEFAULT 0 CHECK (rows_total   >= 0),
    rows_created   INTEGER NOT NULL DEFAULT 0 CHECK (rows_created >= 0),
    rows_updated   INTEGER NOT NULL DEFAULT 0 CHECK (rows_updated >= 0),
    rows_failed    INTEGER NOT NULL DEFAULT 0 CHECK (rows_failed  >= 0),
    started_at     TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
    finished_at    TEXT,
    CHECK (rows_created + rows_updated + rows_failed <= rows_total)
);
CREATE INDEX ix_imports_user ON imports(user_id, started_at);

CREATE TABLE import_errors (
    id           INTEGER PRIMARY KEY AUTOINCREMENT,
    import_id    INTEGER NOT NULL REFERENCES imports(id) ON DELETE CASCADE,
    row_number   INTEGER,
    field        TEXT,
    message      TEXT NOT NULL
);
CREATE INDEX ix_import_errors_import ON import_errors(import_id);

-- -----------------------------------------------------------------------------
-- 5. SIMULAÇÕES AHP (RF6)
-- -----------------------------------------------------------------------------

CREATE TABLE simulations (
    id                  INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id             INTEGER REFERENCES users(id) ON DELETE SET NULL,
    name                TEXT NOT NULL,
    description         TEXT,
    input_mode          TEXT NOT NULL CHECK (input_mode IN ('simple', 'pairwise')),
    area_m2             REAL NOT NULL CHECK (area_m2 >= 0),
    months              INTEGER NOT NULL CHECK (months >= 0),
    status              TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'completed')),
    -- Consistência da matriz de critérios
    lambda_max          REAL,
    ci                  REAL,
    ri                  REAL,
    cr                  REAL,
    is_consistent       INTEGER CHECK (is_consistent IN (0, 1)),
    recommended_park_id TEXT REFERENCES parks(id) ON DELETE SET NULL,
    created_at          TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
    completed_at        TEXT,
    CHECK (status = 'draft' OR (cr IS NOT NULL AND completed_at IS NOT NULL))
);
CREATE INDEX ix_simulations_user ON simulations(user_id, created_at);
CREATE INDEX ix_simulations_recommended ON simulations(recommended_park_id);

-- Alternativas escolhidas para a simulação (nível 3 da hierarquia)
CREATE TABLE simulation_parks (
    simulation_id INTEGER NOT NULL REFERENCES simulations(id) ON DELETE CASCADE,
    park_id       TEXT NOT NULL REFERENCES parks(id) ON DELETE RESTRICT,
    park_name     TEXT NOT NULL,                   -- cópia do nome no momento da simulação
    PRIMARY KEY (simulation_id, park_id)
) WITHOUT ROWID;
CREATE INDEX ix_simulation_parks_park ON simulation_parks(park_id);

-- Fotografia dos valores usados (os parques podem ser editados depois e
-- a simulação tem de continuar reproduzível)
CREATE TABLE simulation_park_values (
    simulation_id INTEGER NOT NULL,
    park_id       TEXT NOT NULL,
    criterion_id  TEXT NOT NULL REFERENCES criteria(id),
    value         REAL NOT NULL,
    PRIMARY KEY (simulation_id, park_id, criterion_id),
    FOREIGN KEY (simulation_id, park_id)
        REFERENCES simulation_parks(simulation_id, park_id) ON DELETE CASCADE
) WITHOUT ROWID;

-- Modo simples: importância absoluta 1..9 de cada critério
CREATE TABLE simulation_importance (
    simulation_id INTEGER NOT NULL REFERENCES simulations(id) ON DELETE CASCADE,
    criterion_id  TEXT NOT NULL REFERENCES criteria(id),
    importance    INTEGER NOT NULL CHECK (importance BETWEEN 1 AND 9),
    PRIMARY KEY (simulation_id, criterion_id)
) WITHOUT ROWID;

-- Matriz de comparações par-a-par dos critérios. Guarda-se só o triângulo
-- superior (row.position < col.position); a recíproca a(j,i) = 1 / a(i,j).
-- Para n = 10 critérios são 45 comparações.
CREATE TABLE simulation_comparisons (
    simulation_id    INTEGER NOT NULL REFERENCES simulations(id) ON DELETE CASCADE,
    row_criterion_id TEXT NOT NULL REFERENCES criteria(id),
    col_criterion_id TEXT NOT NULL REFERENCES criteria(id),
    value            REAL NOT NULL CHECK (value BETWEEN 0.111111 AND 9.000001),
    PRIMARY KEY (simulation_id, row_criterion_id, col_criterion_id),
    CHECK (row_criterion_id <> col_criterion_id)
) WITHOUT ROWID;

-- Pesos finais dos critérios (vetor próprio principal)
CREATE TABLE simulation_weights (
    simulation_id INTEGER NOT NULL REFERENCES simulations(id) ON DELETE CASCADE,
    criterion_id  TEXT NOT NULL REFERENCES criteria(id),
    weight        REAL NOT NULL CHECK (weight BETWEEN 0 AND 1),
    PRIMARY KEY (simulation_id, criterion_id)
) WITHOUT ROWID;

-- Consistência das matrizes de alternativas (uma por critério)
CREATE TABLE simulation_alt_consistency (
    simulation_id INTEGER NOT NULL REFERENCES simulations(id) ON DELETE CASCADE,
    criterion_id  TEXT NOT NULL REFERENCES criteria(id),
    lambda_max    REAL NOT NULL,
    ci            REAL NOT NULL,
    ri            REAL NOT NULL,
    cr            REAL NOT NULL,
    is_consistent INTEGER NOT NULL CHECK (is_consistent IN (0, 1)),
    PRIMARY KEY (simulation_id, criterion_id)
) WITHOUT ROWID;

-- Resultado global por alternativa (ranking + custos operacionais)
CREATE TABLE simulation_results (
    simulation_id     INTEGER NOT NULL,
    park_id           TEXT NOT NULL,
    rank              INTEGER NOT NULL CHECK (rank >= 1),
    score             REAL NOT NULL CHECK (score BETWEEN 0 AND 1),
    monthly_rent      REAL NOT NULL DEFAULT 0 CHECK (monthly_rent  >= 0), -- preço/m² × área
    monthly_extra     REAL NOT NULL DEFAULT 0 CHECK (monthly_extra >= 0), -- park_costs mensais
    one_off_cost      REAL NOT NULL DEFAULT 0 CHECK (one_off_cost  >= 0), -- ex.: taxa de adesão
    monthly_cost      REAL NOT NULL CHECK (monthly_cost >= 0),            -- renda + extra
    total_cost        REAL NOT NULL CHECK (total_cost   >= 0),            -- mensal × meses + único
    PRIMARY KEY (simulation_id, park_id),
    UNIQUE (simulation_id, rank),
    FOREIGN KEY (simulation_id, park_id)
        REFERENCES simulation_parks(simulation_id, park_id) ON DELETE CASCADE
) WITHOUT ROWID;

-- Detalhe por alternativa × critério: desempenho, prioridade local e contribuição
CREATE TABLE simulation_result_details (
    simulation_id  INTEGER NOT NULL,
    park_id        TEXT NOT NULL,
    criterion_id   TEXT NOT NULL REFERENCES criteria(id),
    performance    REAL NOT NULL CHECK (performance    BETWEEN 0 AND 1), -- normalizado 0..1
    local_priority REAL NOT NULL CHECK (local_priority BETWEEN 0 AND 1),
    contribution   REAL NOT NULL CHECK (contribution   BETWEEN 0 AND 1), -- peso × prioridade local
    PRIMARY KEY (simulation_id, park_id, criterion_id),
    FOREIGN KEY (simulation_id, park_id)
        REFERENCES simulation_results(simulation_id, park_id) ON DELETE CASCADE
) WITHOUT ROWID;

-- Pontos fortes e fracos de cada alternativa
CREATE TABLE simulation_highlights (
    simulation_id INTEGER NOT NULL,
    park_id       TEXT NOT NULL,
    kind          TEXT NOT NULL CHECK (kind IN ('strength', 'weakness')),
    position      INTEGER NOT NULL CHECK (position >= 1),
    criterion_id  TEXT NOT NULL REFERENCES criteria(id),
    value         REAL NOT NULL,
    performance   REAL NOT NULL CHECK (performance BETWEEN 0 AND 1),
    PRIMARY KEY (simulation_id, park_id, kind, position),
    UNIQUE (simulation_id, park_id, kind, criterion_id),
    FOREIGN KEY (simulation_id, park_id)
        REFERENCES simulation_results(simulation_id, park_id) ON DELETE CASCADE
) WITHOUT ROWID;

-- -----------------------------------------------------------------------------
-- 6. EXPORTAÇÕES (RF7)
-- -----------------------------------------------------------------------------

CREATE TABLE exports (
    id            INTEGER PRIMARY KEY AUTOINCREMENT,
    simulation_id INTEGER NOT NULL REFERENCES simulations(id) ON DELETE CASCADE,
    user_id       INTEGER REFERENCES users(id) ON DELETE SET NULL,
    format        TEXT NOT NULL CHECK (format IN ('csv', 'json', 'txt', 'pdf', 'xml', 'xlsx')),
    file_name     TEXT NOT NULL,
    exported_at   TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
CREATE INDEX ix_exports_simulation ON exports(simulation_id);

-- -----------------------------------------------------------------------------
-- 7. AUDITORIA
-- -----------------------------------------------------------------------------

CREATE TABLE audit_log (
    id          INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id     INTEGER REFERENCES users(id) ON DELETE SET NULL,
    entity      TEXT NOT NULL,                     -- 'park', 'user', 'simulation', ...
    entity_id   TEXT NOT NULL,
    action      TEXT NOT NULL CHECK (action IN ('insert', 'update', 'delete')),
    details     TEXT,                              -- JSON com dados relevantes
    at          TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
CREATE INDEX ix_audit_entity ON audit_log(entity, entity_id);

-- -----------------------------------------------------------------------------
-- TRIGGERS — integridade e auditoria
-- -----------------------------------------------------------------------------

-- Valida os valores dos parques contra os limites do critério
CREATE TRIGGER trg_park_values_check_insert
BEFORE INSERT ON park_values
BEGIN
    SELECT RAISE(ABORT, 'Valor abaixo do mínimo permitido para o critério')
    WHERE EXISTS (SELECT 1 FROM criteria c
                  WHERE c.id = NEW.criterion_id AND c.min_value IS NOT NULL AND NEW.value < c.min_value);
    SELECT RAISE(ABORT, 'Valor acima do máximo permitido para o critério')
    WHERE EXISTS (SELECT 1 FROM criteria c
                  WHERE c.id = NEW.criterion_id AND c.max_value IS NOT NULL AND NEW.value > c.max_value);
END;

CREATE TRIGGER trg_park_values_check_update
BEFORE UPDATE OF value ON park_values
BEGIN
    SELECT RAISE(ABORT, 'Valor abaixo do mínimo permitido para o critério')
    WHERE EXISTS (SELECT 1 FROM criteria c
                  WHERE c.id = NEW.criterion_id AND c.min_value IS NOT NULL AND NEW.value < c.min_value);
    SELECT RAISE(ABORT, 'Valor acima do máximo permitido para o critério')
    WHERE EXISTS (SELECT 1 FROM criteria c
                  WHERE c.id = NEW.criterion_id AND c.max_value IS NOT NULL AND NEW.value > c.max_value);
END;

-- As comparações só guardam o triângulo superior da matriz
CREATE TRIGGER trg_comparisons_upper_triangle
BEFORE INSERT ON simulation_comparisons
BEGIN
    SELECT RAISE(ABORT, 'Guarde apenas o triângulo superior (posição da linha < posição da coluna)')
    WHERE (SELECT position FROM criteria WHERE id = NEW.row_criterion_id)
       >= (SELECT position FROM criteria WHERE id = NEW.col_criterion_id);
END;

-- updated_at automático
CREATE TRIGGER trg_users_updated_at
AFTER UPDATE ON users
WHEN NEW.updated_at = OLD.updated_at
BEGIN
    UPDATE users SET updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') WHERE id = NEW.id;
END;

CREATE TRIGGER trg_parks_updated_at
AFTER UPDATE ON parks
WHEN NEW.updated_at = OLD.updated_at
BEGIN
    UPDATE parks SET updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') WHERE id = NEW.id;
END;

CREATE TRIGGER trg_park_values_touch_park
AFTER UPDATE OF value ON park_values
BEGIN
    UPDATE park_values SET updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
     WHERE park_id = NEW.park_id AND criterion_id = NEW.criterion_id;
    UPDATE parks SET updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') WHERE id = NEW.park_id;
END;

-- Auditoria dos parques
CREATE TRIGGER trg_parks_audit_insert
AFTER INSERT ON parks
BEGIN
    INSERT INTO audit_log (user_id, entity, entity_id, action, details)
    VALUES (NEW.created_by, 'park', NEW.id, 'insert',
            json_object('name', NEW.name, 'source', NEW.source));
END;

CREATE TRIGGER trg_parks_audit_update
AFTER UPDATE OF name, city, region_id, description, website, is_active ON parks
BEGIN
    INSERT INTO audit_log (user_id, entity, entity_id, action, details)
    VALUES (NULL, 'park', NEW.id, 'update',
            json_object('old_name', OLD.name, 'new_name', NEW.name,
                        'old_active', OLD.is_active, 'new_active', NEW.is_active));
END;

CREATE TRIGGER trg_parks_audit_delete
AFTER DELETE ON parks
BEGIN
    INSERT INTO audit_log (user_id, entity, entity_id, action, details)
    VALUES (NULL, 'park', OLD.id, 'delete', json_object('name', OLD.name));
END;

-- -----------------------------------------------------------------------------
-- 8. PESQUISA DE TEXTO — FTS5 (RF5)
-- -----------------------------------------------------------------------------
-- Pesquisa por nome, cidade, região e descrição, sem distinção de acentos.
-- Exemplo:  SELECT park_id FROM parks_fts WHERE parks_fts MATCH 'porto*';

CREATE VIRTUAL TABLE parks_fts USING fts5(
    park_id UNINDEXED,
    name,
    city,
    region,
    description,
    tokenize = 'unicode61 remove_diacritics 2'
);

CREATE TRIGGER trg_parks_fts_insert
AFTER INSERT ON parks
BEGIN
    INSERT INTO parks_fts (park_id, name, city, region, description)
    VALUES (NEW.id, NEW.name, NEW.city,
            COALESCE((SELECT name FROM regions WHERE id = NEW.region_id), ''),
            COALESCE(NEW.description, ''));
END;

CREATE TRIGGER trg_parks_fts_update
AFTER UPDATE OF name, city, region_id, description ON parks
BEGIN
    DELETE FROM parks_fts WHERE park_id = OLD.id;
    INSERT INTO parks_fts (park_id, name, city, region, description)
    VALUES (NEW.id, NEW.name, NEW.city,
            COALESCE((SELECT name FROM regions WHERE id = NEW.region_id), ''),
            COALESCE(NEW.description, ''));
END;

CREATE TRIGGER trg_parks_fts_delete
AFTER DELETE ON parks
BEGIN
    DELETE FROM parks_fts WHERE park_id = OLD.id;
END;

-- -----------------------------------------------------------------------------
-- 9. VISTAS (RF2 — dashboard, RF5 — listagem, RF7 — exportação)
-- -----------------------------------------------------------------------------

-- Parques em formato "largo" (uma coluna por critério) — igual ao formato
-- usado pela aplicação e pelo CSV de importação/exportação.
CREATE VIEW v_parks_wide AS
SELECT p.id,
       p.name,
       p.city,
       r.name AS region,
       p.description,
       p.website,
       p.is_active,
       MAX(CASE WHEN v.criterion_id = 'zona'           THEN v.value END) AS zona,
       MAX(CASE WHEN v.criterion_id = 'rececionista'   THEN v.value END) AS rececionista,
       MAX(CASE WHEN v.criterion_id = 'wifi'           THEN v.value END) AS wifi,
       MAX(CASE WHEN v.criterion_id = 'salas'          THEN v.value END) AS salas,
       MAX(CASE WHEN v.criterion_id = 'estacionamento' THEN v.value END) AS estacionamento,
       MAX(CASE WHEN v.criterion_id = 'transportes'    THEN v.value END) AS transportes,
       MAX(CASE WHEN v.criterion_id = 'cantina'        THEN v.value END) AS cantina,
       MAX(CASE WHEN v.criterion_id = 'lazer'          THEN v.value END) AS lazer,
       MAX(CASE WHEN v.criterion_id = 'climatizacao'   THEN v.value END) AS climatizacao,
       MAX(CASE WHEN v.criterion_id = 'preco'          THEN v.value END) AS preco
  FROM parks p
  LEFT JOIN regions r     ON r.id = p.region_id
  LEFT JOIN park_values v ON v.park_id = p.id
 GROUP BY p.id;

-- Parques sem valor em algum critério ativo (dados incompletos)
CREATE VIEW v_parks_incomplete AS
SELECT p.id AS park_id, p.name, c.id AS missing_criterion_id, c.name AS missing_criterion
  FROM parks p
 CROSS JOIN criteria c
  LEFT JOIN park_values v ON v.park_id = p.id AND v.criterion_id = c.id
 WHERE c.is_active = 1 AND v.park_id IS NULL;

-- Qualidade dos dados: quantos valores de cada parque estão confirmados
CREATE VIEW v_park_data_quality AS
SELECT p.id AS park_id,
       p.name,
       COUNT(v.criterion_id)                                         AS total_values,
       SUM(v.source_type = 'official')                               AS official,
       SUM(v.source_type = 'listing')                                AS listing,
       SUM(v.source_type = 'assessment')                             AS assessment,
       SUM(v.source_type = 'estimate')                               AS estimate,
       ROUND(100.0 * SUM(v.source_type <> 'estimate') / COUNT(*), 1) AS pct_sourced
  FROM parks p
  JOIN park_values v ON v.park_id = p.id
 GROUP BY p.id
 ORDER BY pct_sourced DESC, p.name;

-- Valores por confirmar (lista de perguntas a enviar a cada parque)
CREATE VIEW v_park_values_to_confirm AS
SELECT p.name AS park, p.email, p.phone, c.name AS criterion, v.value, c.unit, v.source_note
  FROM park_values v
  JOIN parks p    ON p.id = v.park_id
  JOIN criteria c ON c.id = v.criterion_id
 WHERE v.source_type = 'estimate'
 ORDER BY p.name, c.position;

-- Custos operacionais de referência por parque (por m²/mês, mensais fixos e únicos)
CREATE VIEW v_park_operational_costs AS
SELECT p.id AS park_id,
       p.name,
       COALESCE((SELECT value FROM park_values WHERE park_id = p.id AND criterion_id = 'preco'), 0)
         + COALESCE((SELECT SUM(pc.amount) FROM park_costs pc JOIN cost_types ct ON ct.id = pc.cost_type_id
                      WHERE pc.park_id = p.id AND ct.basis = 'per_m2_month'), 0) AS cost_per_m2_month,
       COALESCE((SELECT SUM(pc.amount) FROM park_costs pc JOIN cost_types ct ON ct.id = pc.cost_type_id
                  WHERE pc.park_id = p.id AND ct.basis = 'per_month'), 0)        AS fixed_monthly_cost,
       COALESCE((SELECT SUM(pc.amount) FROM park_costs pc JOIN cost_types ct ON ct.id = pc.cost_type_id
                  WHERE pc.park_id = p.id AND ct.basis = 'one_off'), 0)          AS one_off_cost
  FROM parks p;

-- Indicadores principais do dashboard (uma linha)
CREATE VIEW v_dashboard_kpis AS
SELECT
    (SELECT COUNT(*) FROM parks WHERE is_active = 1)                           AS active_parks,
    (SELECT COUNT(*) FROM regions r WHERE EXISTS
        (SELECT 1 FROM parks p WHERE p.region_id = r.id AND p.is_active = 1))  AS regions_covered,
    (SELECT COUNT(*) FROM criteria WHERE is_active = 1)                        AS active_criteria,
    (SELECT COUNT(*) FROM users WHERE is_active = 1)                           AS active_users,
    (SELECT COUNT(*) FROM simulations WHERE status = 'completed')              AS completed_simulations,
    (SELECT ROUND(AVG(cr), 4) FROM simulations WHERE status = 'completed')     AS avg_cr,
    (SELECT ROUND(100.0 * AVG(is_consistent), 1) FROM simulations
      WHERE status = 'completed')                                              AS pct_consistent,
    (SELECT ROUND(AVG(value), 2) FROM park_values v JOIN parks p ON p.id = v.park_id
      WHERE v.criterion_id = 'preco' AND p.is_active = 1)                      AS avg_price_m2,
    (SELECT MAX(completed_at) FROM simulations)                                AS last_simulation_at,
    (SELECT COUNT(*) FROM exports)                                             AS total_exports;

-- Distribuição de parques e preço médio por região
CREATE VIEW v_dashboard_parks_by_region AS
SELECT COALESCE(r.name, '(sem região)')  AS region,
       COUNT(*)                          AS parks,
       ROUND(AVG(v.value), 2)            AS avg_price_m2,
       MIN(v.value)                      AS min_price_m2,
       MAX(v.value)                      AS max_price_m2
  FROM parks p
  LEFT JOIN regions r     ON r.id = p.region_id
  LEFT JOIN park_values v ON v.park_id = p.id AND v.criterion_id = 'preco'
 WHERE p.is_active = 1
 GROUP BY r.name
 ORDER BY parks DESC, region;

-- Quantas vezes cada parque foi recomendado / avaliado
CREATE VIEW v_dashboard_park_popularity AS
SELECT p.id AS park_id,
       p.name,
       (SELECT COUNT(*) FROM simulation_parks sp WHERE sp.park_id = p.id)                 AS times_evaluated,
       (SELECT COUNT(*) FROM simulations s WHERE s.recommended_park_id = p.id)            AS times_recommended,
       (SELECT ROUND(AVG(score), 4) FROM simulation_results sr WHERE sr.park_id = p.id)   AS avg_score,
       (SELECT ROUND(AVG(rank), 2)  FROM simulation_results sr WHERE sr.park_id = p.id)   AS avg_rank
  FROM parks p
 ORDER BY times_recommended DESC, avg_score DESC;

-- Peso médio de cada critério em todas as simulações (o que os utilizadores valorizam)
CREATE VIEW v_dashboard_criteria_weights AS
SELECT c.position,
       c.id   AS criterion_id,
       c.name AS criterion,
       COUNT(w.simulation_id)       AS simulations,
       ROUND(AVG(w.weight), 4)      AS avg_weight,
       ROUND(MIN(w.weight), 4)      AS min_weight,
       ROUND(MAX(w.weight), 4)      AS max_weight
  FROM criteria c
  LEFT JOIN simulation_weights w ON w.criterion_id = c.id
 GROUP BY c.id
 ORDER BY c.position;

-- Simulações por mês
CREATE VIEW v_dashboard_simulations_by_month AS
SELECT substr(created_at, 1, 7) AS month,
       COUNT(*)                 AS simulations,
       SUM(is_consistent)       AS consistent
  FROM simulations
 GROUP BY month
 ORDER BY month;

-- Resumo de cada simulação (histórico)
CREATE VIEW v_simulation_summary AS
SELECT s.id,
       s.name,
       u.username,
       s.input_mode,
       s.area_m2,
       s.months,
       s.status,
       (SELECT COUNT(*) FROM simulation_parks sp WHERE sp.simulation_id = s.id) AS alternatives,
       ROUND(s.cr, 4)        AS cr,
       s.is_consistent,
       p.name                AS recommended_park,
       ROUND(sr.score, 4)    AS recommended_score,
       ROUND(sr.total_cost, 2) AS recommended_total_cost,
       s.created_at,
       s.completed_at
  FROM simulations s
  LEFT JOIN users u               ON u.id = s.user_id
  LEFT JOIN parks p               ON p.id = s.recommended_park_id
  LEFT JOIN simulation_results sr ON sr.simulation_id = s.id AND sr.park_id = s.recommended_park_id;

-- Ranking completo de cada simulação (base para exportar resultados — RF7)
CREATE VIEW v_simulation_ranking AS
SELECT sr.simulation_id,
       sr.rank,
       sr.park_id,
       sp.park_name,
       ROUND(sr.score, 4)         AS score,
       ROUND(100.0 * sr.score, 2) AS score_pct,
       ROUND(sr.monthly_cost, 2)  AS monthly_cost,
       ROUND(sr.total_cost, 2)    AS total_cost,
       (SELECT group_concat(c.name, ', ') FROM
          (SELECT h.criterion_id FROM simulation_highlights h
            WHERE h.simulation_id = sr.simulation_id AND h.park_id = sr.park_id AND h.kind = 'strength'
            ORDER BY h.position) x JOIN criteria c ON c.id = x.criterion_id) AS strengths,
       (SELECT group_concat(c.name, ', ') FROM
          (SELECT h.criterion_id FROM simulation_highlights h
            WHERE h.simulation_id = sr.simulation_id AND h.park_id = sr.park_id AND h.kind = 'weakness'
            ORDER BY h.position) x JOIN criteria c ON c.id = x.criterion_id) AS weaknesses
  FROM simulation_results sr
  JOIN simulation_parks sp ON sp.simulation_id = sr.simulation_id AND sp.park_id = sr.park_id;

-- Pontos fortes e fracos legíveis
CREATE VIEW v_simulation_highlights AS
SELECT h.simulation_id,
       h.park_id,
       sp.park_name,
       h.kind,
       h.position,
       c.name AS criterion,
       h.value,
       c.unit,
       ROUND(h.performance, 3) AS performance
  FROM simulation_highlights h
  JOIN criteria c          ON c.id = h.criterion_id
  JOIN simulation_parks sp ON sp.simulation_id = h.simulation_id AND sp.park_id = h.park_id;

-- Matriz completa de comparações (reconstrói a diagonal e as recíprocas)
CREATE VIEW v_simulation_matrix AS
SELECT s.id AS simulation_id,
       ci.position AS row_pos, ci.id AS row_criterion_id,
       cj.position AS col_pos, cj.id AS col_criterion_id,
       CASE
         WHEN ci.id = cj.id THEN 1.0
         WHEN ci.position < cj.position THEN
              COALESCE((SELECT value FROM simulation_comparisons sc
                         WHERE sc.simulation_id = s.id AND sc.row_criterion_id = ci.id
                           AND sc.col_criterion_id = cj.id), 1.0)
         ELSE 1.0 / COALESCE((SELECT value FROM simulation_comparisons sc
                         WHERE sc.simulation_id = s.id AND sc.row_criterion_id = cj.id
                           AND sc.col_criterion_id = ci.id), 1.0)
       END AS value
  FROM simulations s
 CROSS JOIN criteria ci
 CROSS JOIN criteria cj
 WHERE ci.is_active = 1 AND cj.is_active = 1;
