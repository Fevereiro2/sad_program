// Tipos partilhados entre o backend (server/) e o frontend (client/).

export type CriterionId =
  | 'zona'
  | 'rececionista'
  | 'wifi'
  | 'salas'
  | 'estacionamento'
  | 'transportes'
  | 'cantina'
  | 'lazer'
  | 'climatizacao'
  | 'preco';

/** benefit: quanto maior melhor · cost: quanto menor melhor */
export type CriterionType = 'benefit' | 'cost';

export interface Criterion {
  id: CriterionId;
  name: string;
  unit: string;
  type: CriterionType;
  description: string;
  min?: number;
  max?: number;
}

export type ParkValues = Record<CriterionId, number>;

export interface Park {
  id: string;
  name: string;
  city: string;
  address?: string;
  latitude?: number;
  longitude?: number;
  geocoding?: boolean;
  region: string;
  description?: string;
  website?: string;
  values: ParkValues;
}

export interface ConsistencyResult {
  lambdaMax: number;
  ci: number;
  ri: number;
  cr: number;
  consistent: boolean;
}

export interface Highlight {
  criterion: CriterionId;
  label: string;
  value: number;
  unit: string;
  /** Desempenho normalizado 0..1 dentro do conjunto de alternativas */
  performance: number;
}

export interface ParkResult {
  park: Park;
  rank: number;
  score: number;
  /** Contribuição de cada critério para a pontuação final (peso × prioridade local) */
  contributions: Record<CriterionId, number>;
  localPriorities: Record<CriterionId, number>;
  monthlyCost: number;
  totalCost: number;
  strengths: Highlight[];
  weaknesses: Highlight[];
}

export interface EvaluateRequest {
  parkIds: string[];
  /** Matriz n×n de comparações par-a-par dos critérios (escala de Saaty) na ordem de CRITERIA */
  matrix: number[][];
  areaM2: number;
  months: number;
}

export interface EvaluateResponse {
  criteria: Criterion[];
  weights: Record<CriterionId, number>;
  consistency: ConsistencyResult;
  alternativesConsistency: Record<CriterionId, ConsistencyResult>;
  results: ParkResult[];
  recommended: ParkResult;
  generatedAt: string;
  input: EvaluateRequest;
  /** Id da simulação guardada na base de dados (definido pelo servidor). */
  simulationId?: number;
}
