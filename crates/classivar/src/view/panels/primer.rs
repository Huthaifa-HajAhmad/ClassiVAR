//! An on-demand key to the evidence editor. All point ranges come from the open rules.
use super::focus::{Page, page_part, reading, tagged};
use super::welcome_preview::zone_range;
use super::*;

impl Workbench {
    pub(super) fn primer_button(&self, cx: &mut Context<Self>) -> Div {
        let button = Button::new("classification-guide").small().outline().label("How classification works").on_click(
            cx.listener(|this, _, _, cx| {
                this.review_layout.primer = true;
                cx.notify();
            }),
        );
        tagged("classification-guide".into(), button)
    }

    pub(super) fn primer_back(&self, cx: &mut Context<Self>) -> Div {
        self.back_button(
            ("guide-return".into(), "guide-return".into()),
            "Close the classification guide".into(),
            |this| this.review_layout.primer = false,
            cx,
        )
    }

    pub(super) fn primer_page(&self, width: f32, cx: &mut Context<Self>) -> AnyElement {
        let page = Page {
            id: "classification-guide-page".into(),
            back: self.primer_back(cx),
            kicker: "ACMG/AMP".into(),
            title: crate::look::question().child("How classification works").into_any_element(),
            intro: None,
            body: self.primer_body(cx),
            footer: None,
        };
        self.focus_page(width, page, cx)
    }

    pub(super) fn primer_body(&self, cx: &App) -> Div {
        let steps = [
            ("Observation", "What did you find, and where?"),
            ("Criterion", "Which rule fits that finding?"),
            ("Strength", "How much weight does it carry?"),
            ("Class", "What do the decisions support?"),
        ];
        let route = steps.iter().enumerate().map(|(i, (title, question))| {
            crate::look::card(cx)
                .flex_1()
                .min_w(px(120.))
                .flex()
                .flex_col()
                .gap_1()
                .child(crate::look::eyebrow(format!("{} · {title}", i + 1), cx))
                .child(reading(*question))
        });
        let directions = div()
            .flex()
            .flex_wrap()
            .gap_2()
            .child(direction_key(Direction::Benign, "−  Toward benign"))
            .child(direction_key(Direction::Pathogenic, "+  Toward pathogenic"));
        div().flex().flex_col().gap_5()
            .child(div().flex().flex_wrap().gap_2().children(route))
            .child(page_part("Which way does the evidence point?",cx).child(directions)
                .child(reading("A criterion is a test for one piece of evidence. Its code identifies the test. Check the strength for this variant before counting it."))
                .child(reading("In the points model, stronger evidence changes the total by more. The 2015 table checks combinations of strengths separately.")))
            .child(self.class_key(cx))
            .child(decision_key(cx))
            .child(page_part("Reading a lab report",cx)
                .child(reading("A lab can mention a criterion without applying it. Compare its explanation with the original source. Mark your own reconstruction separately.")))
            .child(page_part("Terms",cx)
                .child(reading("ACMG/AMP · American College of Medical Genetics and Genomics and Association for Molecular Pathology"))
                .child(reading("Allele frequency · The fraction of gene copies in a dataset that carry the variant."))
                .child(reading("Segregation · Whether the variant and the condition occur together in a family."))
                .child(reading("De novo · A change that arose for the first time in the individual.")))
    }

    fn class_key(&self, cx: &App) -> Div {
        let scale = scale_for(self.rules);
        let dark = cx.theme().is_dark();
        let rows = scale.zones.iter().map(|&(class, from, to)| {
            div()
                .flex()
                .items_center()
                .flex_wrap()
                .gap_3()
                .rounded_md()
                .px_3()
                .py_1()
                .bg(class_fill(class, dark))
                .text_color(class_ink(class, dark))
                .child(div().w(px(38.)).font_weight(FontWeight::SEMIBOLD).child(class.short()))
                .child(div().flex_1().min_w_0().child(class.label()))
                .child(div().text_sm().child(zone_range(from, to, &scale)))
        });
        page_part("The five classes · points model",cx).debug_selector(||"class-key".into())
            .child(tagged("guide-rules-status".into(),super::picture::status_pill(self.rules,cx)))
            .child(div().flex().flex_col().gap_1().children(rows))
            .child(reading("These ranges apply only when the rules allow a class. No evidence counted means no class yet. A withheld class means a check blocked the result. Uncertain significance is a classification."))
    }
}

fn decision_key(cx: &App) -> Div {
    let choices = [
        ("Apply", "The evidence meets the rule. Count it at the strength you can justify."),
        ("Does not apply", "You checked the evidence and the rule does not fit."),
        ("Defer", "You need more information. Keep the question open without counting it."),
    ];
    let rows = choices.iter().map(|(label, detail)| {
        div()
            .flex()
            .gap_3()
            .child(div().w(px(125.)).font_weight(FontWeight::SEMIBOLD).child(*label))
            .child(reading(*detail).flex_1().min_w_0())
    });
    page_part("What can I decide?", cx).children(rows)
}

fn direction_key(direction: Direction, label: &'static str) -> Div {
    div()
        .flex_1()
        .min_w(px(154.))
        .px_3()
        .py_2()
        .rounded_md()
        .text_center()
        .bg(direction_colour(direction))
        .text_color(direction_ink())
        .font_weight(FontWeight::SEMIBOLD)
        .child(label)
}

pub(super) fn direction_words(direction: Direction) -> &'static str {
    match direction {
        Direction::Benign => "Toward benign",
        Direction::Pathogenic => "Toward pathogenic",
    }
}
