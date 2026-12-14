//! On-demand explanations for the guided questions. They have no access to scoring.
use super::focus::{reading, tagged};
use super::*;
use classivar_core::rules::ReviewStep;

type Pair = (&'static str, &'static str);
struct Concept {
    term: &'static str,
    parts: [Pair; 2],
    question: &'static str,
}

// Definitions and comparisons follow the evidence sections of Richards et al. (2015).
const CONCEPTS: &[(&str, Concept)] = &[
    (
        "population",
        Concept {
            term: "Allele frequency",
            parts: [
                ("Alternate copies · AC", "How many copies carried this variant?"),
                ("Copies examined · AN", "How many copies could the study actually read here?"),
            ],
            question: "Frequency = AC ÷ AN. Zero copies observed and zero copies examined mean different things. Which population was sampled?",
        },
    ),
    (
        "variant-type",
        Concept {
            term: "Transcripts",
            parts: [
                ("DNA change", "The genomic coordinate identifies the change on a reference genome."),
                (
                    "Transcript effect",
                    "A transcript is an RNA copy of a gene. The same change may affect different transcripts differently.",
                ),
            ],
            question: "A missense change replaces an amino acid. Which transcript and protein did the report use?",
        },
    ),
    (
        "predictors",
        Concept {
            term: "Prediction scores",
            parts: [
                ("Input", "A model can use sequence patterns or conservation across species."),
                ("Output", "A score estimates an effect. Different tools may use the same inputs."),
            ],
            question: "Which effect was predicted, and what does the score measure? Check for shared inputs before treating predictions as independent.",
        },
    ),
    (
        "functional",
        Concept {
            term: "Functional studies",
            parts: [
                ("Experiment", "An assay measures a biological activity, such as how a protein works."),
                ("Controls", "Known samples show how well the test distinguishes different effects."),
            ],
            question: "Does the activity measured by the experiment relate to how this condition develops?",
        },
    ),
    (
        "case-data",
        Concept {
            term: "Case evidence",
            parts: [
                ("Who was studied?", "Compare people with the condition and the group used for comparison."),
                ("What was observed?", "Phenotype means the features or symptoms observed in a person."),
            ],
            question: "Do the reports describe different people, or could the same person appear in several publications?",
        },
    ),
    (
        "segregation",
        Concept {
            term: "Segregation",
            parts: [
                ("Family members", "Follow who carries the variant across the family."),
                ("Clinical features", "Compare who has the condition, including age at examination."),
            ],
            question: "Segregation describes how the variant and the condition travel together in a family. Which relatives were actually tested?",
        },
    ),
    (
        "de-novo",
        Concept {
            term: "De novo",
            parts: [
                ("Individual", "A de novo change arises for the first time in the individual."),
                ("Parents", "Look for each parent’s test result and how the family relationship was established."),
            ],
            question: "A missing parental test differs from a negative result. What did the study confirm?",
        },
    ),
    (
        "other-allele",
        Concept {
            term: "Phase",
            parts: [
                ("Cis · same copy", "A and B together on one copy of the gene."),
                ("Trans · opposite copies", "A on one copy and B on the other."),
            ],
            question: "Phase tells you which copy carries each change. Did the source establish phase or leave it unknown?",
        },
    ),
    (
        "other-cause",
        Concept {
            term: "Alternative explanations",
            parts: [
                ("Finding", "Which clinical features does the other finding explain?"),
                ("Remaining features", "Which features still need an explanation?"),
            ],
            question: "Does the source explain why the other finding accounts for the condition being assessed?",
        },
    ),
    (
        "other-sources",
        Concept {
            term: "Lab statements",
            parts: [
                ("Reported conclusion", "A submitter’s interpretation for a particular condition and date."),
                ("Underlying evidence", "The observations, experiments or publications the submitter describes."),
            ],
            question: "Which claims can you trace to an original source? Several submissions can cite the same study.",
        },
    ),
];

fn concept(id: &str) -> Option<&'static Concept> {
    CONCEPTS.iter().find(|(key, _)| *key == id).map(|(_, topic)| topic)
}

impl Workbench {
    pub(super) fn concept_button(&self, step: &ReviewStep, cx: &mut Context<Self>) -> Option<Div> {
        let term = concept(&step.id)?.term;
        let open = self.review_layout.explain_step;
        let label = if open { "Hide explanation".into() } else { format!("Explain {}", term.to_lowercase()) };
        let button = Button::new("explain-step").small().outline().label(label).toggled(open).on_click(cx.listener(
            |this, _, _, cx| {
                this.review_layout.explain_step = !this.review_layout.explain_step;
                cx.notify();
            },
        ));
        Some(tagged("explain-step".into(), button))
    }

    pub(super) fn concept_panel(&self, step: &ReviewStep, cx: &App) -> Option<Div> {
        if !self.review_layout.explain_step {
            return None;
        }
        let topic = concept(&step.id)?;
        let columns = topic.parts.into_iter().enumerate().map(|(index, (title, text))| {
            crate::look::card(cx)
                .flex_1()
                .min_w(px(170.))
                .flex()
                .flex_col()
                .gap_2()
                .child(div().font_weight(FontWeight::SEMIBOLD).child(title))
                .when(step.id == "other-allele", |column| column.child(phase_diagram(index == 0, cx)))
                .child(reading(text))
        });
        Some(tagged(
            format!("concept-{}", step.id),
            div()
                .flex()
                .flex_col()
                .gap_2()
                .child(div().flex().flex_wrap().gap_2().children(columns))
                .child(reading(topic.question))
                .child(
                    div().flex().child(
                        Button::new("concept-source")
                            .small()
                            .ghost()
                            .label("ACMG/AMP · Richards et al. 2015")
                            .accessibility_label("Read the ACMG and AMP guidelines on PubMed Central")
                            .on_click(|_, _, cx| cx.open_url("https://pmc.ncbi.nlm.nih.gov/articles/PMC4544753/")),
                    ),
                ),
        ))
    }
}

/// The two rows are copies of the gene. Each letter marks a different change.
fn phase_diagram(same_copy: bool, cx: &App) -> Div {
    let copy = |first, second| {
        let mark = |present, label: &'static str| {
            crate::look::figure(14., cx)
                .w(px(26.))
                .text_center()
                .rounded_md()
                .when(present, |d| d.bg(cx.theme().foreground).text_color(cx.theme().background).child(label))
        };
        div()
            .flex()
            .items_center()
            .h(px(22.))
            .rounded_full()
            .bg(cx.theme().border)
            .justify_around()
            .child(mark(first, "A"))
            .child(mark(second, "B"))
    };
    div().flex().flex_col().gap_2().child(copy(true, same_copy)).child(copy(false, !same_copy))
}
