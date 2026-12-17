-- =============================================================================
--  D4SP — Consultas de referência por requisito funcional
--  Parâmetros no formato :nome (SQLite / Microsoft.Data.Sqlite / better-sqlite3).
--  Executar sempre  PRAGMA foreign_keys = ON;  ao abrir a ligação.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- RF1 — Autenticação
-- -----------------------------------------------------------------------------

-- 1. Obter dados para verificar a password (a verificação PBKDF2 é feita no código)
SELECT u.id, u.username, u.full_name, r.code AS role,
       u.password_hash, u.password_salt, u.password_iterations, u.password_algorithm,
       u.is_active, u.locked_until, u.failed_attempts, u.must_change_password
  FROM users u JOIN roles r ON r.id = u.role_id
 WHERE u.username = :username OR u.email = :username;

-- 2a. Login com sucesso
UPDATE users SET failed_attempts = 0, locked_until = NULL,
                 last_login_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
 WHERE id = :user_id;
INSERT INTO sessions (user_id, token_hash, expires_at, ip_address, user_agent)
VALUES (:user_id, :token_sha256,
        strftime('%Y-%m-%dT%H:%M:%fZ', 'now',
                 '+' || (SELECT value FROM settings WHERE key = 'session_hours') || ' hours'),
        :ip, :user_agent);
INSERT INTO login_audit (user_id, username_attempted, success, ip_address)
VALUES (:user_id, :username, 1, :ip);

-- 2b. Login falhado (bloqueia após max_failed_logins tentativas)
UPDATE users
   SET failed_attempts = failed_attempts + 1,
       locked_until = CASE
         WHEN failed_attempts + 1 >= (SELECT CAST(value AS INTEGER) FROM settings WHERE key = 'max_failed_logins')
         THEN strftime('%Y-%m-%dT%H:%M:%fZ', 'now',
                       '+' || (SELECT value FROM settings WHERE key = 'lockout_minutes') || ' minutes')
         ELSE locked_until END
 WHERE id = :user_id;
INSERT INTO login_audit (user_id, username_attempted, success, reason, ip_address)
VALUES (:user_id, :username, 0, 'wrong_password', :ip);

-- 3. Validar sessão (token enviado pelo cliente → SHA-256 → procurar)
SELECT s.user_id, u.username, r.code AS role
  FROM sessions s JOIN users u ON u.id = s.user_id JOIN roles r ON r.id = u.role_id
 WHERE s.token_hash = :token_sha256
   AND s.revoked_at IS NULL
   AND s.expires_at > strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
   AND u.is_active = 1;

-- 4. Logout
UPDATE sessions SET revoked_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') WHERE token_hash = :token_sha256;

-- 5. Limpeza de sessões expiradas
DELETE FROM sessions WHERE expires_at < strftime('%Y-%m-%dT%H:%M:%fZ', 'now', '-7 days');

-- -----------------------------------------------------------------------------
-- RF2 — Dashboard
-- -----------------------------------------------------------------------------
SELECT * FROM v_dashboard_kpis;                  -- cartões de indicadores
SELECT * FROM v_dashboard_parks_by_region;       -- gráfico de barras por região
SELECT * FROM v_dashboard_criteria_weights;      -- peso médio de cada critério
SELECT * FROM v_dashboard_park_popularity;       -- parques mais recomendados
SELECT * FROM v_dashboard_simulations_by_month;  -- evolução mensal
SELECT * FROM v_simulation_summary ORDER BY created_at DESC LIMIT 5;  -- últimas simulações

-- Comparação do preço/m² de todos os parques (gráfico)
SELECT name, preco FROM v_parks_wide WHERE is_active = 1 ORDER BY preco;

-- -----------------------------------------------------------------------------
-- RF3 — Introduzir um novo parque (numa transação)
-- -----------------------------------------------------------------------------
BEGIN;
INSERT INTO parks (id, name, city, region_id, description, website, source, created_by)
VALUES (:id, :name, :city, :region_id, :description, :website, 'manual', :user_id);
INSERT INTO park_values (park_id, criterion_id, value) VALUES
  (:id, 'zona', :zona), (:id, 'rececionista', :rececionista), (:id, 'wifi', :wifi),
  (:id, 'salas', :salas), (:id, 'estacionamento', :estacionamento),
  (:id, 'transportes', :transportes), (:id, 'cantina', :cantina), (:id, 'lazer', :lazer),
  (:id, 'climatizacao', :climatizacao), (:id, 'preco', :preco);
COMMIT;

-- Editar um valor
UPDATE park_values SET value = :value WHERE park_id = :id AND criterion_id = :criterion_id;

-- Remover: parques usados em simulações não podem ser apagados (FK) → desativar
UPDATE parks SET is_active = 0 WHERE id = :id;

-- -----------------------------------------------------------------------------
-- RF4 — Importar parques
-- -----------------------------------------------------------------------------
-- 1. Abrir o registo da importação
INSERT INTO imports (user_id, file_name, format, rows_total) VALUES (:user_id, :file_name, :format, :rows_total);
-- 2. Por cada linha válida: "upsert" do parque e dos valores
INSERT INTO parks (id, name, city, region_id, description, source, import_id, created_by)
VALUES (:id, :name, :city, (SELECT id FROM regions WHERE name = :region), :description, 'import', :import_id, :user_id)
ON CONFLICT(id) DO UPDATE SET name = excluded.name, city = excluded.city,
       region_id = excluded.region_id, description = excluded.description, import_id = excluded.import_id;
INSERT INTO park_values (park_id, criterion_id, value) VALUES (:id, :criterion_id, :value)
ON CONFLICT(park_id, criterion_id) DO UPDATE SET value = excluded.value;
-- 3. Por cada linha inválida
INSERT INTO import_errors (import_id, row_number, field, message) VALUES (:import_id, :row, :field, :message);
-- 4. Fechar
UPDATE imports SET rows_created = :created, rows_updated = :updated, rows_failed = :failed,
       status = CASE WHEN :failed = 0 THEN 'completed' WHEN :failed < rows_total THEN 'partial' ELSE 'failed' END,
       finished_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
 WHERE id = :import_id;

-- -----------------------------------------------------------------------------
-- RF5 — Pesquisar parques
-- -----------------------------------------------------------------------------
-- Pesquisa de texto livre (nome, cidade, região, descrição; ignora acentos; prefixo com *)
SELECT w.*
  FROM parks_fts f JOIN v_parks_wide w ON w.id = f.park_id
 WHERE parks_fts MATCH :texto            -- ex.: 'porto*', 'lisboa OR oeiras'
   AND w.is_active = 1
 ORDER BY bm25(parks_fts);

-- Pesquisa com filtros (deixar o parâmetro NULL para ignorar o filtro)
SELECT *
  FROM v_parks_wide
 WHERE is_active = 1
   AND (:region     IS NULL OR region = :region)
   AND (:max_preco  IS NULL OR preco  <= :max_preco)
   AND (:min_wifi   IS NULL OR wifi   >= :min_wifi)
   AND (:min_salas  IS NULL OR salas  >= :min_salas)
   AND (:texto_like IS NULL OR name LIKE '%' || :texto_like || '%' OR city LIKE '%' || :texto_like || '%')
 ORDER BY name;

-- -----------------------------------------------------------------------------
-- RF6 — Simulação AHP
-- -----------------------------------------------------------------------------
-- Dados de entrada para o motor AHP
SELECT id, type FROM criteria WHERE is_active = 1 ORDER BY position;
SELECT * FROM v_parks_wide WHERE id IN (/* parques escolhidos */ 'uptec', 'tecmaia');
SELECT n, ri FROM random_index;
SELECT key, value FROM settings;

-- Gravar: ver a função run_simulation() em build_database.py, que preenche por ordem
--   simulations → simulation_parks → simulation_park_values → simulation_importance
--   → simulation_comparisons → simulation_weights → simulation_alt_consistency
--   → simulation_results → simulation_result_details → simulation_highlights

-- Ler o resultado de uma simulação
SELECT * FROM v_simulation_summary  WHERE id = :simulation_id;
SELECT * FROM v_simulation_ranking  WHERE simulation_id = :simulation_id ORDER BY rank;
SELECT * FROM v_simulation_highlights WHERE simulation_id = :simulation_id ORDER BY park_id, kind, position;

-- Pesos dos critérios
SELECT c.name, ROUND(100 * w.weight, 2) AS peso_pct
  FROM simulation_weights w JOIN criteria c ON c.id = w.criterion_id
 WHERE w.simulation_id = :simulation_id ORDER BY w.weight DESC;

-- Contribuição de cada critério para a pontuação de cada parque (gráfico empilhado)
SELECT sp.park_name, c.name AS criterio, ROUND(d.contribution, 4) AS contribuicao
  FROM simulation_result_details d
  JOIN criteria c ON c.id = d.criterion_id
  JOIN simulation_parks sp ON sp.simulation_id = d.simulation_id AND sp.park_id = d.park_id
 WHERE d.simulation_id = :simulation_id
 ORDER BY sp.park_name, c.position;

-- Matriz 10×10 completa (com diagonal e recíprocas)
SELECT row_criterion_id, col_criterion_id, value
  FROM v_simulation_matrix WHERE simulation_id = :simulation_id ORDER BY row_pos, col_pos;

-- Custos operacionais
SELECT sp.park_name, sr.monthly_rent, sr.monthly_extra, sr.monthly_cost, sr.one_off_cost, sr.total_cost
  FROM simulation_results sr
  JOIN simulation_parks sp ON sp.simulation_id = sr.simulation_id AND sp.park_id = sr.park_id
 WHERE sr.simulation_id = :simulation_id ORDER BY sr.total_cost;

-- Histórico de simulações de um utilizador
SELECT * FROM v_simulation_summary WHERE username = :username ORDER BY created_at DESC;

-- -----------------------------------------------------------------------------
-- RF7 — Exportar resultados
-- -----------------------------------------------------------------------------
-- Conteúdo a exportar (CSV/XML/PDF): ranking + custos + pontos fortes/fracos
SELECT rank, park_name, score_pct, monthly_cost, total_cost, strengths, weaknesses
  FROM v_simulation_ranking WHERE simulation_id = :simulation_id ORDER BY rank;

-- Exportação em JSON diretamente pelo SQLite
SELECT json_object(
         'simulacao', s.name,
         'rc', s.cr,
         'consistente', json(CASE s.is_consistent WHEN 1 THEN 'true' ELSE 'false' END),
         'pesos', (SELECT json_group_object(criterion_id, weight) FROM simulation_weights
                    WHERE simulation_id = s.id),
         'ranking', (SELECT json_group_array(json_object('posicao', rank, 'parque', park_name,
                                                         'pontuacao', score, 'custo_total', total_cost))
                       FROM (SELECT * FROM v_simulation_ranking WHERE simulation_id = s.id ORDER BY rank)))
  FROM simulations s WHERE s.id = :simulation_id;

-- Registar a exportação
INSERT INTO exports (simulation_id, user_id, format, file_name) VALUES (:simulation_id, :user_id, :format, :file_name);
