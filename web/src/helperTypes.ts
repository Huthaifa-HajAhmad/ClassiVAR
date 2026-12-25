// What the evidence helpers send to the engine. Their answers are generated types.
import type { Inheritance } from './generated/engine';

export interface PopulationInput {
  frequency: number | null;
  alleles: number | null;
  filtering_frequency: number | null;
  absent: boolean;
  /** A lookup saw copies of the allele, so it cannot be absent. */
  seen: boolean;
  inheritance: Inheritance | null;
  architecture: {
    prevalence: number;
    penetrance: number;
    allelic_contribution: number;
    genetic_contribution: number;
  } | null;
  gene_ba1: number | null;
  gene_bs1: number | null;
  gene_pm2: number | null;
}

export interface LocusInput {
  diagnostic_yield: number | null;
  variants_on_allele: number;
  segregation_counts: { kind_id: string; count: number }[];
  pp1_allowed: boolean;
}

export interface DeNovoInput {
  counts: [number, number][];
  recessive_without_second_variant: boolean;
}
