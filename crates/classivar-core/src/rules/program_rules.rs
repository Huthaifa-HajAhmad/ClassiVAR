//! Rules the program code applies and the rule file only describes, so a reviewer can
//! sign them. As settings, a wrong rule file could switch them off or change a formula.
//! The loader refuses a file that leaves one out, and a test for each kind holds every
//! description against what the program does (`tests/safety.rs`, `tests/calculations.rs`).

use serde::Deserialize;

/// One rule in words.
#[derive(Debug, Clone, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct ProgramRule<Id> {
    pub id: Id,
    pub text: String,
    pub source: String,
    /// True when the rule goes further than its source or differs from it.
    #[serde(default)]
    pub program_choice: bool,
}

/// About when a class is lowered, fixed or not shown.
pub type SafetyRule = ProgramRule<SafetyRuleId>;
/// How an evidence helper or the scoring gets from numbers to a strength.
pub type Calculation = ProgramRule<CalculationId>;

/// The closed list of rules of one kind.
pub trait ProgramRuleId: Copy + PartialEq + 'static {
    const ALL: &'static [Self];
    /// The id as the rule file writes it.
    fn name(self) -> &'static str;
}

/// Writes the list of ids once, so the names and `ALL` can never miss one.
macro_rules! program_rule_ids {
    ($type:ident { $($(#[$about:meta])* $variant:ident = $name:literal,)+ }) => {
        #[derive(Debug, Clone, Copy, PartialEq, Eq, Deserialize)]
        pub enum $type {
            $($(#[$about])* #[serde(rename = $name)] $variant,)+
        }

        impl ProgramRuleId for $type {
            const ALL: &'static [Self] = &[$(Self::$variant,)+];

            fn name(self) -> &'static str {
                match self {
                    $(Self::$variant => $name,)+
                }
            }
        }
    };
}

program_rule_ids!(SafetyRuleId {
    /// See `assess/gene_limit.rs`.
    DoubtfulGeneLink = "doubtful_gene_link",
    /// See `assess/ba1_exception.rs`.
    Ba1Exception = "ba1_exception",
    /// The next three: see `RuleSet::assess_as`.
    StandAloneBenign = "stand_alone_benign",
    StandAloneBenignConflict = "stand_alone_benign_conflict",
    BothSidesMet = "both_sides_met",
});

program_rule_ids!(CalculationId {
    /// See `population_groups.rs`.
    PopulationGroup = "population_group",
    /// The next five: see `population.rs`.
    PopulationBa1 = "population_ba1",
    CredibleFrequencyDominant = "credible_frequency_dominant",
    CredibleFrequencyRecessive = "credible_frequency_recessive",
    PopulationBs1 = "population_bs1",
    PopulationPm2 = "population_pm2",
    /// The next nine: see `read.rs`.
    PredictorScore = "predictor_score",
    FunctionalControls = "functional_controls",
    FunctionalOddspath = "functional_oddspath",
    Pp1Points = "pp1_points",
    Pp4SharedYield = "pp4_shared_yield",
    LocusTotal = "locus_total",
    DeNovoTotal = "de_novo_total",
    Pm3Total = "pm3_total",
    StrengthLimit = "strength_limit",
    /// See `Criterion::strength_for`.
    GeneLevelSteps = "gene_level_steps",
    /// See `assess/pairs.rs`.
    CombinationLimit = "combination_limit",
    /// See `assess/item.rs`.
    DiscouragedCriteria = "discouraged_criteria",
    /// See `Counting::AsRecorded` and `carry.rs`.
    EarlierReports = "earlier_reports",
});
