-- D4SP — esquema da base de dados (SQLite)
PRAGMA foreign_keys = ON;

-- Os 10 critérios de avaliação (ordem = posição na matriz AHP)
CREATE TABLE IF NOT EXISTS criteria (
  id          TEXT PRIMARY KEY,
  position    INTEGER NOT NULL UNIQUE,
  name        TEXT NOT NULL,
  unit        TEXT NOT NULL,
  type        TEXT NOT NULL CHECK (type IN ('benefit', 'cost')),
  min_value   REAL,
  max_value   REAL,
  description TEXT NOT NULL DEFAULT ''
);

-- Parques de Ciência e Tecnologia (alternativas)
CREATE TABLE IF NOT EXISTS parks (
  id          TEXT PRIMARY KEY,
  name        TEXT NOT NULL,
  address     TEXT,                          -- morada (opcional; sem ela o mapa usa a cidade)
  latitude    REAL CHECK (latitude IS NULL OR latitude BETWEEN -90 AND 90),
  longitude   REAL CHECK (longitude IS NULL OR longitude BETWEEN -180 AND 180),
  city        TEXT NOT NULL DEFAULT '',
  region      TEXT NOT NULL DEFAULT '',
  description TEXT,
  website     TEXT,
  created_at  TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at  TEXT NOT NULL DEFAULT (datetime('now'))
);

-- Valor de cada parque em cada critério
CREATE TABLE IF NOT EXISTS park_values (
  park_id      TEXT NOT NULL REFERENCES parks(id) ON DELETE CASCADE,
  criterion_id TEXT NOT NULL REFERENCES criteria(id),
  value        REAL NOT NULL,
  PRIMARY KEY (park_id, criterion_id)
);

-- Histórico de simulações AHP
CREATE TABLE IF NOT EXISTS simulations (
  id                  INTEGER PRIMARY KEY AUTOINCREMENT,
  created_at          TEXT NOT NULL DEFAULT (datetime('now')),
  area_m2             REAL NOT NULL,
  months              INTEGER NOT NULL,
  matrix_json         TEXT NOT NULL,          -- matriz 10×10 de comparações dos critérios
  consistency_ratio   REAL NOT NULL,
  lambda_max          REAL NOT NULL,
  recommended_park_id TEXT REFERENCES parks(id) ON DELETE SET NULL,
  recommended_name    TEXT NOT NULL
);

-- Pesos dos critérios calculados em cada simulação
CREATE TABLE IF NOT EXISTS simulation_weights (
  simulation_id INTEGER NOT NULL REFERENCES simulations(id) ON DELETE CASCADE,
  criterion_id  TEXT NOT NULL REFERENCES criteria(id),
  weight        REAL NOT NULL,
  PRIMARY KEY (simulation_id, criterion_id)
);

-- Ranking de cada simulação (guarda o nome para o histórico sobreviver à remoção do parque)
CREATE TABLE IF NOT EXISTS simulation_results (
  simulation_id INTEGER NOT NULL REFERENCES simulations(id) ON DELETE CASCADE,
  park_id       TEXT REFERENCES parks(id) ON DELETE SET NULL,
  park_name     TEXT NOT NULL,
  rank          INTEGER NOT NULL,
  score         REAL NOT NULL,
  monthly_cost  REAL NOT NULL,
  total_cost    REAL NOT NULL,
  PRIMARY KEY (simulation_id, rank)
);

CREATE INDEX IF NOT EXISTS idx_park_values_criterion ON park_values(criterion_id);
CREATE INDEX IF NOT EXISTS idx_simulation_results_park ON simulation_results(park_id);
