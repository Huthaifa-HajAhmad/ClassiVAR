// Generated from the Rust types by crates/classivar-wasm/examples/ts_types.rs. Do not edit.

/**
 * The five official classes. Ordered from most benign to most pathogenic.
 */
export type ClassKey = "benign" | "likely_benign" | "vus" | "likely_pathogenic" | "pathogenic";

/**
 * How much weight one piece of evidence carries.
 *
 * There is deliberately no ordering on this type: `StandAlone` is worth the same
 * points as `VeryStrong`, so a plain "bigger than" would be misleading. Compare
 * points through the rule set instead.
 */
export type Strength = "supporting" | "moderate" | "strong" | "very_strong" | "stand_alone";

/**
 * A human reference genome build.
 */
export type GenomeBuild = "GRCh37" | "GRCh38";

/**
 * How a condition is inherited. The criteria that depend on it (PM3, BS2, BP2,
 * the recessive rule of PS2, and population limits) read it from here.
 */
export type Inheritance = "autosomal_dominant" | "autosomal_recessive" | "x_linked" | "semidominant" | "mitochondrial" | "unknown";

/**
 * The curator's own answer to: does this gene cause this disease?
 */
export type GeneDecision = "not_decided" | "established" | "not_established";

export type ReviewDecision = "does_not_apply" | "deferred";

export type Origin = "unknown" | "documented" | "reconstructed";

/**
 * Names one rule set. Saved results and records carry this, so a result can be
 * matched to the rules that produced it.
 */
export type RuleSetRef = { id: string, version: string, 
/**
 * Fingerprint (SHA-256 hash) of the rule file, the same one reviewers sign.
 * Two files can carry the same version by mistake; their fingerprints still
 * differ, also when only a comment changed. Rules written in program code are
 * not part of it. Absent in cases saved before fingerprints were recorded, and
 * for rules that were not read from a file.
 */
sha256?: string, };

/**
 * One criterion the curator applied, at the strength they chose.
 */
export type Applied = { code: string, strength: Strength, 
/**
 * The strength-guide answer that set this strength, when a guide was used.
 * Kept in the case file so the reason for the strength is not lost. Old
 * files have no field and load with `None`.
 */
situation?: string | null, 
/**
 * The gene-level answer (PVS1: Abou Tayoun 2018, Table 1) that lowered the
 * guide's strength, when the criterion has that question. Old files have none.
 */
gene_level?: string | null, 
/**
 * Why the curator chose this strength, in their own words or from a helper
 * (for example "REVEL 0.95, Pejaver 2022"). Old files have no field.
 */
reason?: string | null, };

/**
 * A condition: its name, its MONDO id when known, and its inheritance.
 */
export type Condition = { name: string, 
/**
 * For example `MONDO:0011450`. Two conditions with different ids differ.
 */
mondo?: string | null, inheritance: Inheritance, };

/**
 * What the ClinGen Allele Registry said the variant is. Every field the
 * registry did not give is `None`; nothing here is filled in by guess.
 */
export type VariantIdentity = { 
/**
 * The registry's canonical id, for example `CA003404`. None when the
 * registry checked the variant but has not registered it.
 */
allele_id: string | null, 
/**
 * Genomic HGVS on GRCh38, for example `NC_000017.11:g.43057065dup`.
 */
grch38: string | null, grch37: string | null, 
/**
 * HGVS on the MANE Select transcript, for example `NM_007294.4:c.5266dup`.
 */
mane_select: string | null, 
/**
 * When the registry names no MANE Select transcript: its RefSeq coding
 * names (`NM_…:c.…`), one per transcript, at most `MAX_CODING_NAMES`.
 * Empty when there is a MANE Select name. Files saved before this field
 * existed open with it empty.
 */
coding: Array<string>, 
/**
 * The protein change on that transcript, as the registry writes it.
 */
protein: string | null, 
/**
 * The gene of the MANE Select transcript.
 */
gene: string | null, clinvar_variation: number | null, dbsnp: number | null, 
/**
 * The service that checked it, and the UTC date (`YYYY-MM-DD`).
 */
checked_with: string, checked_on: string, };

/**
 * Where an earlier record came from, when it was imported from ClinVar.
 */
export type RecordSource = { 
/**
 * The ClinVar submission, for example `SCV000145419`.
 */
accession: string, 
/**
 * ClinVar's review status of the submission, as ClinVar writes it.
 */
review_status: string, 
/**
 * The date the lab last evaluated the variant, `YYYY-MM-DD`, if given.
 */
last_evaluated: string | null, 
/**
 * Criteria codes the lab named in its comment, as written (for example
 * "PP5, PS4_moderate, PVS1"). Shown as text; they are applied only by the curator.
 */
stated_criteria: string | null, 
/**
 * Submitter's relevant classification/evidence comments, as written (bounded).
 */
narrative: string, 
/**
 * Valid PubMed IDs cited by the submission.
 */
pubmed_ids: Array<string>, 
/**
 * UTC date of the import, `YYYY-MM-DD`.
 */
imported_on: string, };

/**
 * What an earlier record (for example a lab in ClinVar) said and used.
 */
export type SavedRecord = { label: string, year: number | string | null, 
/**
 * None until the curator says what the record reported.
 */
class: ClassKey | null, 
/**
 * The VUS sub-tier the record named (for example "VUS-low"), if any. Older
 * files do not have this field, so it may be missing.
 */
reported_tier?: string | null, 
/**
 * The condition the record classified the variant for, if known.
 */
condition?: Condition | null, 
/**
 * Where the record came from, if it was imported.
 */
source?: RecordSource | null, criteria: Array<Applied>, };

/**
 * A finding can be checked independently, even when a lab's reasoning is unknown.
 * Links tell the reader where to look. They never apply a criterion.
 */
export type Observation = { source: string, finding: string, reason: string, origin: Origin, verified: boolean, codes: Array<string>, report: number | null, };

/**
 * Saved review answers, including entries from rules no longer in use.
 */
export type CaseReview = { decisions: { [key in string]: ReviewDecision }, observations?: Array<Observation>, facts: { [key in string]: string }, 
/**
 * The prediction tool the curator chose for this case, before seeing any score: an id
 * of `[[predictors]]`. It decides which score is read as evidence and applies nothing.
 */
prediction_tool?: string, };

export type CaseFile = { format: number, 
/**
 * The version of ClassiVAR that wrote the file.
 */
app_version: string, 
/**
 * UTC date of saving, `YYYY-MM-DD`.
 */
saved_on: string, 
/**
 * The rules in use when the file was saved.
 */
rule_set: RuleSetRef, variant: string, gene: string, gene_decision: GeneDecision, today: Array<Applied>, records: Array<SavedRecord>, 
/**
 * Report chosen when several evaluation dates could be the latest.
 */
comparison_record?: number, 
/**
 * The variant as the ClinGen Allele Registry identified it, if it was checked.
 */
identity: VariantIdentity | null, 
/**
 * The condition the case classifies the variant for, if named.
 */
condition: Condition | null, 
/**
 * Explicit review answers; absent in cases saved before guided review.
 */
review?: CaseReview, };

export type CriterionGuide = { id: string, label: string, strength: Strength, };

export type CriterionGeneLevel = { id: string, label: string, };

export type ClassMinPoints = { pathogenic: number, likelyPathogenic: number, vus: number, likelyBenign: number, };

export type Criterion = { code: string, title: string, description: string, strengths: Array<Strength>, 
/**
 * Every strength an earlier report may have recorded, also those above today's limit.
 */
recordedStrengths: Array<Strength>, defaultStrength: Strength, discouraged: boolean, guides: Array<CriterionGuide>, geneLevels: Array<CriterionGeneLevel>, };

export type AssessmentItem = { code: string, points: number, counted: boolean, };

export type Assessment = { status: string, points: number, classification: string | null, reasons: Array<string>, items: Array<AssessmentItem>, warnings: Array<string>, classMinPoints: ClassMinPoints, };

export type OpenedCase = { caseFile: CaseFile, notes: Array<string>, 
/**
 * What to say about the rules the case was saved with, when they are not proven to be today's.
 */
rulesNote: string | null, 
/**
 * The case was saved with other rules, so its class may differ.
 */
rulesDiffer: boolean, };

export type RecognizedStatus = "empty" | "valid" | "needs_build" | "problem";

/**
 * Fields that do not apply are left out of the JSON.
 */
export type RecognizedNotation = { status: RecognizedStatus, kind: string, label: string, transcript?: string, gene?: string, protein?: string, 
/**
 * The build the description itself names.
 */
embeddedBuild?: GenomeBuild, 
/**
 * The build to look it up on: the named one, else the selected one.
 */
effectiveBuild?: GenomeBuild, needsBuild: boolean, buildConflict?: string, 
/**
 * True when one id can name several alleles.
 */
ambiguousId?: boolean, message?: string, };

export type RuleMeta = { id: string, name: string, version: string, status: string, statusLabel: string, note: string | null, isCustom: boolean, };

export type RuleSource = { id: string, citation: string, doi: string | null, url: string | null, };

export type GuideDetail = { id: string, label: string, situation: string, strength: Strength | null, };

export type GeneLevelDetail = { id: string, label: string, situation: string, steps: number | null, };

export type CriterionDetail = { code: string, direction: string, title: string, description: string, strengths: Array<Strength>, recordedStrengths: Array<Strength>, points: { [key in string]: number }, defaultStrength: Strength, maxStrength: Strength | null, originalStrength: Strength | null, source: string, strengthSource: string, discouraged: boolean, note: string | null, guideSource: string | null, geneLevelSource: string | null, guides: Array<GuideDetail>, geneLevels: Array<GeneLevelDetail>, };

export type RuleFact = { id: string, question: string, answers: Array<string>, };

export type RuleHint = { fact: string, answer: string, text: string, source: string, note: string, };

export type ReviewStep = { id: string, name: string, question: string, criteria: Array<string>, helper: string | null, hints: Array<RuleHint>, };

export type ExclusivePair = { a: string, b: string, reason: string, source: string, currentOnly: boolean, };

export type RulesBundle = { meta: RuleMeta, 
/**
 * What a case saved under these rules names.
 */
reference: RuleSetRef, classMinPoints: ClassMinPoints, sources: Array<RuleSource>, criteria: Array<CriterionDetail>, facts: Array<RuleFact>, path: Array<ReviewStep>, exclusivePairs: Array<ExclusivePair>, helpers: HelperTables, };

export type ReviewProgress = { reviewed: number, deferred: number, total: number, };

export type StepPlan = { id: string, index: number, name: string, question: string, criteria: Array<string>, helper: string | null, progress: ReviewProgress, matchingHints: Array<RuleHint>, deferredCodes: Array<string>, unreviewedCodes: Array<string>, appliedCodes: Array<string>, observationCount: number, };

export type SuggestedStep = { id: string, index: number, name: string, question: string, rankKind: 'hint' | 'deferred' | 'observation' | 'unreviewed', reason: string, missingCodes: Array<string>, knownFindings: Array<string>, };

export type ReviewPlan = { status: string, ruleSetId: string, ruleSetVersion: string, ruleMismatch: boolean, ruleMismatchMessage: string | null, totalProgress: ReviewProgress, setAside: Array<string>, criteriaStates: { [key in string]: string }, steps: Array<StepPlan>, suggestedOrder: Array<SuggestedStep>, nextStep: SuggestedStep | null, rivals: { [key in string]: Array<string> }, ba1Exception: boolean, };

export type GuideStrengthResult = { strength: Strength | null, reason: string | null, };

export type Cutoff = { strength: Strength, at: number, };

export type PopulationTable = { ba1Source: string, ba1Frequency: number, ba1MinAlleles: number, bs1Source: string, pm2Source: string, notes: Array<string>, };

export type PredictorTable = { id: string, name: string, source: string, reference: string, note: string | null, calibrated: Strength | null, minScore: number | null, maxScore: number | null, eligibility: string | null, pathogenic: Array<Cutoff>, benign: Array<Cutoff>, };

export type FunctionalTable = { source: string, controlsModerateMin: number, pathogenic: Array<Cutoff>, benign: Array<Cutoff>, };

export type YieldStep = { at: number, points: number, };

export type SegregationKind = { id: string, label: string, pointsEach: number, note: string | null, };

export type LocusTable = { source: string, capPoints: number, yieldTextMinimum: number, homogeneityText: string, notes: Array<string>, pp4Yield: Array<YieldStep>, segregation: Array<SegregationKind>, };

export type NonSegregationSituation = { id: string, label: string, applies: boolean, text: string, };

export type NonSegregationTable = { source: string, strength: Strength, situations: Array<NonSegregationSituation>, };

export type DeNovoPhenotype = { id: string, label: string, confirmed: number, unconfirmed: number, maxPoints: number | null, };

export type DeNovoTable = { source: string, recessiveText: string, notes: Array<string>, thresholds: Array<Cutoff>, phenotypes: Array<DeNovoPhenotype>, };

export type Pm3Row = { id: string, label: string, points: number, maxPoints: number | null, };

export type Pm3Table = { source: string, notes: Array<string>, rows: Array<Pm3Row>, thresholds: Array<Cutoff>, };

export type HelperTables = { population: PopulationTable | null, predictors: Array<PredictorTable>, functional: FunctionalTable | null, locusEvidence: LocusTable | null, nonSegregation: NonSegregationTable | null, deNovo: DeNovoTable | null, pm3: Pm3Table | null, };

export type EvidenceReading = { code: string, published: Strength, strength: Strength, };

export type PopulationFinding = { code: string, reading: EvidenceReading | null, why: string, };

export type PopulationResult = { maxCredibleFrequency: number | null, findings: Array<PopulationFinding>, };

export type LocusChoice = { pp1: EvidenceReading | null, pp4: EvidenceReading | null, };

export type LocusReading = { pp1Points: number, pp4Points: number, sum: number, total: number, capped: boolean, belowTextMinimum: boolean, choices: Array<LocusChoice>, };

/**
 * One continental group's frequency.
 */
export type GroupFrequency = { label: string, observed: number, tested: number, frequency: number, };

/**
 * The highest continental frequency, and what the curator must know beside it.
 */
export type ContinentalReading = { highest: GroupFrequency, 
/**
 * False when no continental group has the number of alleles that BA1 needs.
 */
enough_for_ba1: boolean, 
/**
 * A group with a higher frequency but too few alleles for BA1.
 */
too_small: GroupFrequency | null, 
/**
 * Copies seen only in groups that do not count, such as founder populations.
 */
observed_elsewhere: number, };

export type NonSegregationReading = { situationId: string, applies: boolean, text: string, reading: EvidenceReading | null, };

export type DeNovoReading = { points: number, evidence: EvidenceReading | null, pm6: EvidenceReading | null, loweredForRecessive: boolean, };

export type Pm3Reading = { points: number, evidence: EvidenceReading | null, };

export type ComparisonVerdict = { symbol: string, title: string, detail: string, 
/**
 * Set when the report's condition is not confirmed to be the case's.
 */
caution: string | null, };

/**
 * Today compared with one earlier report. `note` says what is missing when there is no `verdict`.
 */
export type ReportComparison = { 
/**
 * Reports that may be compared, as places in the case's list: those not for another condition.
 */
comparable: Array<number>, 
/**
 * The report in use: the curator's choice, or the only one the dates allow to be the latest.
 */
compared: number | null, verdict: ComparisonVerdict | null, 
/**
 * What differs, one sentence each.
 */
changes: Array<string>, note: string | null, };

export type TableNeed = { held: number, asked: number, };

export type TableLine = { text: string, met: boolean, 
/**
 * Who added the row after 2015, and what a part-way row still needs.
 */
notes: Array<string>, 
/**
 * For each need of the row: how many criteria count towards it, and how many it asks for.
 */
needs: Array<TableNeed>, };

/**
 * The rows that give one class.
 */
export type TableGroup = { classKey: ClassKey, label: string, 
/**
 * How many of the rows are met.
 */
met: number, rows: Array<TableLine>, };

/**
 * The 2015 combining table with today's evidence marked.
 */
export type CombiningTable = { summary: string, groups: Array<TableGroup>, };

export const MAX_VARIANT_CHARS = 300;
export const MAX_CONDITION_CHARS = 200;
export const MAX_LAB_CHARS = 60;
export const MAX_GENE_SYMBOL_CHARS = 20;
export const MAX_REASON_CHARS = 500;
export const MAX_OBSERVATION_CHARS = 2000;
export const MAX_OBSERVATIONS = 100;
export const MAX_REVIEW_NAME_CHARS = 80;
export const MAX_REVIEW_ENTRIES = 300;
export const MAX_RECORDS = 30;
export const MAX_SOURCE_CHARS = 300;
export const MAX_NARRATIVE_CHARS = 2000;
export const MAX_PUBMED_IDS = 20;
export const MAX_PUBMED_ID_CHARS = 12;
export const MIN_YEAR = 1950;
export const MAX_YEAR = 2100;
