-- =============================================================================
--  D4SP — Base de dados SQLite — DADOS INICIAIS (seed)
--  Dados de referência + parques de exemplo.
--  Os utilizadores (passwords com salt aleatório) e as simulações de exemplo
--  são criados pelo script build_database.py.
--
--  NOTA: os valores dos parques são ILUSTRATIVOS (iguais a server/data/seed.json)
--        e devem ser substituídos pelos dados recolhidos pela equipa.
-- =============================================================================

PRAGMA foreign_keys = ON;

-- -----------------------------------------------------------------------------
-- Configuração
-- -----------------------------------------------------------------------------
INSERT INTO settings (key, value, description) VALUES
  ('schema_version',      '1',     'Versão do esquema da base de dados'),
  ('cr_threshold',        '0.1',   'Rácio de Consistência máximo aceitável (Saaty)'),
  ('strength_threshold',  '0.7',   'Desempenho normalizado mínimo para ponto forte'),
  ('weakness_threshold',  '0.3',   'Desempenho normalizado máximo para ponto fraco'),
  ('max_highlights',      '3',     'Nº máximo de pontos fortes/fracos por parque'),
  ('saaty_max_ratio',     '9',     'Diferença máxima de desempenho mapeada para 9 na escala de Saaty'),
  ('currency',            'EUR',   'Moeda dos custos'),
  ('session_hours',       '8',     'Duração de uma sessão de login (horas)'),
  ('max_failed_logins',   '5',     'Tentativas falhadas antes de bloquear a conta'),
  ('lockout_minutes',     '15',    'Minutos de bloqueio após exceder as tentativas'),
  ('password_iterations', '100000','Iterações PBKDF2-SHA256 para novas passwords');

-- -----------------------------------------------------------------------------
-- Perfis de utilizador (RF1)
-- -----------------------------------------------------------------------------
INSERT INTO roles (id, code, name, description) VALUES
  (1, 'admin',   'Administrador', 'Gere utilizadores, parques, importações e configuração'),
  (2, 'analyst', 'Analista',      'Cria/edita/importa parques e realiza simulações'),
  (3, 'user',    'Utilizador',    'Consulta parques, realiza e exporta simulações');

-- -----------------------------------------------------------------------------
-- Critérios (mesma ordem e limites de shared/criteria.ts)
-- -----------------------------------------------------------------------------
INSERT INTO criteria (id, position, name, unit, type, min_value, max_value, description) VALUES
  ('zona',           1, 'Zona geográfica',        '1–5',      'benefit', 1, 5,
   'Atratividade da localização: proximidade a centros urbanos, universidades e clientes.'),
  ('rececionista',   2, 'Rececionista',           'h/dia',    'benefit', 0, 24,
   'Horas diárias com serviço de receção/atendimento.'),
  ('wifi',           3, 'Rede Wi-Fi',             'Mbps',     'benefit', 0, NULL,
   'Velocidade da rede Wi-Fi disponibilizada.'),
  ('salas',          4, 'Salas para reuniões',    'salas',    'benefit', 0, NULL,
   'Número de salas de reunião disponíveis para as empresas residentes.'),
  ('estacionamento', 5, 'Estacionamento',         'lugares',  'benefit', 0, NULL,
   'Lugares de estacionamento disponíveis.'),
  ('transportes',    6, 'Transportes públicos',   'linhas',   'benefit', 0, NULL,
   'Linhas de transporte público com paragem a menos de 500 m.'),
  ('cantina',        7, 'Cantina ou restaurante', '1–5',      'benefit', 1, 5,
   'Oferta e qualidade de restauração no parque (1 = inexistente, 5 = excelente).'),
  ('lazer',          8, 'Área de lazer',          '1–5',      'benefit', 1, 5,
   'Espaços verdes, de descanso e de convívio (1 = inexistente, 5 = excelente).'),
  ('climatizacao',   9, 'Climatização',           '1–5',      'benefit', 1, 5,
   'Qualidade do sistema de climatização dos espaços (1 = inexistente, 5 = excelente).'),
  ('preco',         10, 'Preço por m²',           '€/m²/mês', 'cost',    0, NULL,
   'Custo mensal de arrendamento por metro quadrado (quanto menor, melhor).');

-- -----------------------------------------------------------------------------
-- Escala fundamental de Saaty
-- -----------------------------------------------------------------------------
INSERT INTO saaty_scale (value, label, description) VALUES
  (1, 'Igual importância',                'Os dois critérios contribuem igualmente para o objetivo'),
  (2, 'Igual a moderada',                 'Valor intermédio'),
  (3, 'Moderadamente mais importante',    'A experiência favorece ligeiramente um critério'),
  (4, 'Moderada a forte',                 'Valor intermédio'),
  (5, 'Fortemente mais importante',       'A experiência favorece fortemente um critério'),
  (6, 'Forte a muito forte',              'Valor intermédio'),
  (7, 'Muito fortemente mais importante', 'Dominância demonstrada na prática'),
  (8, 'Muito forte a extrema',            'Valor intermédio'),
  (9, 'Extremamente mais importante',     'Evidência a favor de um critério com o maior grau de certeza');

-- -----------------------------------------------------------------------------
-- Índice aleatório (IA/RI) de Saaty — igual a RANDOM_INDEX em shared/ahp.ts
-- -----------------------------------------------------------------------------
INSERT INTO random_index (n, ri) VALUES
  (1, 0), (2, 0), (3, 0.58), (4, 0.90), (5, 1.12), (6, 1.24), (7, 1.32), (8, 1.41),
  (9, 1.45), (10, 1.49), (11, 1.51), (12, 1.48), (13, 1.56), (14, 1.57), (15, 1.59);

-- -----------------------------------------------------------------------------
-- Tipos de custo operacional (a renda vem do critério 'preco')
-- -----------------------------------------------------------------------------
INSERT INTO cost_types (id, name, basis, description) VALUES
  ('services',   'Serviços comuns / condomínio', 'per_m2_month', 'Limpeza de zonas comuns, segurança, manutenção'),
  ('energy',     'Energia e água',               'per_month',    'Consumos mensais estimados'),
  ('internet',   'Internet dedicada',            'per_month',    'Acesso dedicado para além do Wi-Fi do parque'),
  ('parking',    'Estacionamento',               'per_month',    'Lugar de estacionamento reservado'),
  ('membership', 'Taxa de adesão / incubação',   'one_off',      'Pagamento único à entrada no parque'),
  ('deposit',    'Caução',                       'one_off',      'Caução de arrendamento');

-- -----------------------------------------------------------------------------
-- Regiões (NUTS II, versão 2013)
-- -----------------------------------------------------------------------------
INSERT INTO regions (id, name, nuts_code) VALUES
  (1, 'Norte',                         'PT11'),
  (2, 'Centro',                        'PT16'),
  (3, 'Área Metropolitana de Lisboa',  'PT17'),
  (4, 'Alentejo',                      'PT18'),
  (5, 'Algarve',                       'PT15'),
  (6, 'Região Autónoma dos Açores',    'PT20'),
  (7, 'Região Autónoma da Madeira',    'PT30');

-- -----------------------------------------------------------------------------
-- Parques de exemplo (de server/data/seed.json)
-- -----------------------------------------------------------------------------
INSERT INTO parks (id, name, city, region_id, description, website, source) VALUES
  ('taguspark', 'Taguspark', 'Oeiras', 3, 'Parque de ciência e tecnologia junto a Lisboa, com forte presença de empresas TIC.', NULL, 'seed'),
  ('lispolis', 'Lispolis', 'Lisboa', 3, 'Polo tecnológico dentro da cidade de Lisboa.', NULL, 'seed'),
  ('uptec', 'UPTEC', 'Porto', 1, 'Parque de ciência e tecnologia da Universidade do Porto.', NULL, 'seed'),
  ('tecmaia', 'TECMAIA', 'Maia', 1, 'Parque de ciência e tecnologia da Maia, próximo do aeroporto do Porto.', NULL, 'seed'),
  ('avepark', 'Avepark', 'Guimarães', 1, 'Parque de ciência e tecnologia do Vale do Ave.', NULL, 'seed'),
  ('ipn', 'Instituto Pedro Nunes', 'Coimbra', 2, 'Incubadora e centro de transferência de tecnologia ligado à Universidade de Coimbra.', NULL, 'seed'),
  ('sanjotec', 'Sanjotec', 'São João da Madeira', 1, 'Centro empresarial e tecnológico em São João da Madeira.', NULL, 'seed'),
  ('parkurbis', 'Parkurbis', 'Covilhã', 2, 'Parque de ciência e tecnologia da Covilhã, junto à Universidade da Beira Interior.', NULL, 'seed'),
  ('madan', 'Madan Parque', 'Almada', 3, 'Parque de ciência e tecnologia junto à NOVA FCT, na Caparica.', NULL, 'seed');

INSERT INTO park_values (park_id, criterion_id, value) VALUES
  ('taguspark', 'zona', 5), ('taguspark', 'rececionista', 12), ('taguspark', 'wifi', 1000), ('taguspark', 'salas', 18), ('taguspark', 'estacionamento', 900), ('taguspark', 'transportes', 6), ('taguspark', 'cantina', 5), ('taguspark', 'lazer', 4), ('taguspark', 'climatizacao', 5), ('taguspark', 'preco', 14.5),
  ('lispolis', 'zona', 5), ('lispolis', 'rececionista', 10), ('lispolis', 'wifi', 500), ('lispolis', 'salas', 8), ('lispolis', 'estacionamento', 250), ('lispolis', 'transportes', 9), ('lispolis', 'cantina', 4), ('lispolis', 'lazer', 2), ('lispolis', 'climatizacao', 4), ('lispolis', 'preco', 16),
  ('uptec', 'zona', 5), ('uptec', 'rececionista', 10), ('uptec', 'wifi', 1000), ('uptec', 'salas', 14), ('uptec', 'estacionamento', 300), ('uptec', 'transportes', 8), ('uptec', 'cantina', 4), ('uptec', 'lazer', 3), ('uptec', 'climatizacao', 4), ('uptec', 'preco', 12),
  ('tecmaia', 'zona', 4), ('tecmaia', 'rececionista', 9), ('tecmaia', 'wifi', 500), ('tecmaia', 'salas', 10), ('tecmaia', 'estacionamento', 600), ('tecmaia', 'transportes', 4), ('tecmaia', 'cantina', 4), ('tecmaia', 'lazer', 4), ('tecmaia', 'climatizacao', 4), ('tecmaia', 'preco', 9),
  ('avepark', 'zona', 3), ('avepark', 'rececionista', 8), ('avepark', 'wifi', 300), ('avepark', 'salas', 7), ('avepark', 'estacionamento', 500), ('avepark', 'transportes', 2), ('avepark', 'cantina', 3), ('avepark', 'lazer', 5), ('avepark', 'climatizacao', 4), ('avepark', 'preco', 6.5),
  ('ipn', 'zona', 4), ('ipn', 'rececionista', 10), ('ipn', 'wifi', 600), ('ipn', 'salas', 9), ('ipn', 'estacionamento', 150), ('ipn', 'transportes', 5), ('ipn', 'cantina', 3), ('ipn', 'lazer', 3), ('ipn', 'climatizacao', 4), ('ipn', 'preco', 10),
  ('sanjotec', 'zona', 3), ('sanjotec', 'rececionista', 9), ('sanjotec', 'wifi', 400), ('sanjotec', 'salas', 6), ('sanjotec', 'estacionamento', 200), ('sanjotec', 'transportes', 3), ('sanjotec', 'cantina', 2), ('sanjotec', 'lazer', 3), ('sanjotec', 'climatizacao', 5), ('sanjotec', 'preco', 7.5),
  ('parkurbis', 'zona', 2), ('parkurbis', 'rececionista', 8), ('parkurbis', 'wifi', 300), ('parkurbis', 'salas', 6), ('parkurbis', 'estacionamento', 400), ('parkurbis', 'transportes', 2), ('parkurbis', 'cantina', 3), ('parkurbis', 'lazer', 4), ('parkurbis', 'climatizacao', 3), ('parkurbis', 'preco', 5),
  ('madan', 'zona', 4), ('madan', 'rececionista', 9), ('madan', 'wifi', 500), ('madan', 'salas', 7), ('madan', 'estacionamento', 350), ('madan', 'transportes', 5), ('madan', 'cantina', 4), ('madan', 'lazer', 4), ('madan', 'climatizacao', 4), ('madan', 'preco', 10.5);
