import { variantSourcesFor } from '../../lib/variantNotation';
import { LookupCard, type LookupCardProps } from '../LookupCard';

const VARIANT_SOURCES = [
  {
    endpoint: 'gnomad',
    buttonLabel: 'Check gnomAD v4.1',
    emptyText: 'gnomAD v4.1 returned no data for this GRCh38 HGVS.',
  },
  {
    endpoint: 'protvar',
    buttonLabel: 'Check ProtVar',
    emptyText: 'EMBL-EBI ProtVar returned no protein mappings for this GRCh38 HGVS.',
  },
  {
    endpoint: 'vep',
    buttonLabel: 'Check REVEL & SpliceAI',
    emptyText: 'Ensembl VEP returned no REVEL, SpliceAI or PubMed annotations for this GRCh38 change.',
    sameScoresAs: 'gnomad',
  },
] as const;

/** ProtVar covers single-base changes only. For another change that the other sources cover, a note replaces its card. */
function skipsProtvar(hgvs: string): boolean {
  const covered = variantSourcesFor(hgvs);
  return covered.length > 0 && !covered.includes('protvar');
}

interface VariantSourceCardsProps {
  hgvs: string;
  predictionTool: string | null;
  isKept: NonNullable<LookupCardProps['isActionDisabled']>;
  onKeep: NonNullable<LookupCardProps['onAction']>;
}

/** One card for each source that is asked about the variant itself. */
export function VariantSourceCards({ hgvs, predictionTool, isKept, onKeep }: VariantSourceCardsProps) {
  return VARIANT_SOURCES.map((source) => source.endpoint === 'protvar' && skipsProtvar(hgvs) ? (
    <p key={source.endpoint} id="protvar-not-covered" className="t-caption">
      ProtVar covers single-base changes only, so it is not asked about this variant.
    </p>
  ) : (
    <LookupCard
      key={source.endpoint}
      id={source.endpoint}
      {...source}
      query={hgvs}
      failureShownAbove
      predictionTool={predictionTool}
      actionLabel="Keep as observation"
      isActionDisabled={isKept}
      onAction={onKeep}
    />
  ));
}
