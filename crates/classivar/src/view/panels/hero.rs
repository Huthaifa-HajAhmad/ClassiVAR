//! The result at the top of the explanation pane: the class, the points and the evidence track.

use super::*;

impl Workbench {
    /// Who this result is about, the class, the points and where they sit.
    pub(super) fn hero(&self, result: &Assessment, variant: Option<&str>, cx: &mut Context<Self>) -> AnyElement {
        // The gene the evidence was checked against, not text still being typed.
        let gene = self.case_gene.clone();
        let title = match variant {
            Some(name) => name.to_string(),
            None => "New assessment".to_string(),
        };
        // With the rail folded away, the case name moves here as one small line. A
        // withheld result has no readout, so it says here whose evidence it is.
        let rail = self.stage.rail_shown.get() || self.review_first();
        let header = div()
            .flex()
            .flex_wrap()
            .items_baseline()
            .gap_3()
            .when(!rail, |d| d.child(crate::look::heading().child(title)))
            .when(!rail && !gene.is_empty(), |d| d.child(crate::look::caption(cx).child(gene)))
            .when(result.class().is_none(), |d| d.child(crate::look::eyebrow(self.scope_words(), cx)));
        let hero = div().flex().flex_col().gap_4().child(header);
        match result.class() {
            Some(class) => self.hero_class(hero, result, class, cx),
            None if result.ba1_excluded() => hero_ba1_exception(hero, result, cx),
            None if !result.conflicts.is_empty() => hero_conflicts(hero, result, cx),
            None if result.both_sides_met => hero_both_sides(hero, result, cx),
            None if !result.combination_overuse.is_empty() => hero_overuse(hero, result),
            None if result.items.is_empty() && self.reported_only().is_some() => {
                let picture = self.empty_picture(result, cx);
                self.hero_reported(hero.child(picture), cx)
            }
            None if result.items.is_empty() => {
                let picture = self.empty_picture(result, cx);
                hero_empty(hero.child(picture), result, cx)
            }
            None => hero_empty(hero, result, cx),
        }
        .into_any_element()
    }

    /// The chosen picture with nothing on it (grey, no class colour), so the switch works
    /// before any evidence. The dial is drawn small until a criterion counts, so the
    /// empty state does not outweigh the page beside it.
    fn empty_picture(&self, result: &Assessment, cx: &mut Context<Self>) -> AnyElement {
        match self.picture {
            crate::settings::Picture::Dial => {
                let room = (self.stage.width.get().min(super::dial::EMPTY_ROOM.0), super::dial::EMPTY_ROOM.1);
                div().flex().justify_center().child(self.dial(result, None, room, false, cx)).into_any_element()
            }
            crate::settings::Picture::Column => {
                div().flex().justify_center().child(self.empty_column(cx)).into_any_element()
            }
            crate::settings::Picture::Track => self.empty_track(self.stage.width.get(), cx),
        }
    }

    /// A class is shown: the class banner with its review status, the evidence
    /// track, the selected criterion, and how the 2015 table compares.
    fn hero_class(&self, hero: Div, result: &Assessment, class: Class, cx: &mut Context<Self>) -> Div {
        // Stand-alone evidence fixes the class; the points total alone would not.
        let stand_alone = result
            .items
            .iter()
            .any(|i| i.counted && i.direction == Direction::Benign && i.strength == Strength::StandAlone);
        hero.child(self.class_with_breakdown(result, class, cx))
            .child(self.inspector(result, cx))
            .child(self.insights(result, class, cx))
            .when(stand_alone, |d| {
                d.child(crate::look::caption(cx).child(
                    "Stand-alone benign evidence (BA1) fixes the class at Benign, whatever else is applied. The points total is shown for transparency.",
                ))
            })
            .when(class == Class::Vus, |d| d.child(self.vus_note(result.vus_tier.as_deref(), cx)))
    }

    /// Whether the rule set names a VUS sub-tier. Where the total sits in the VUS range
    /// is in the "Inside the class" card above.
    pub(super) fn vus_note(&self, tier: Option<&str>, cx: &mut Context<Self>) -> AnyElement {
        let tiers = self.rules.vus_tiers.iter().map(|t| t.name.as_str()).collect::<Vec<_>>().join(", ");
        let tier_note = if let Some(tier) = tier {
            format!("The loaded rule file gives official point ranges for the sub-tiers; this variant falls in {tier}.")
        } else if self.rules.vus_tiers.is_empty() {
            "The loaded rule file defines no VUS sub-tiers.".to_string()
        } else {
            format!(
                "Sub-tiers ({tiers}) have no official point ranges yet, so ClassiVAR does not name one for new evidence."
            )
        };
        crate::look::caption(cx).child(tier_note).into_any_element()
    }
}

/// BA1 counts for a variant on ClinGen's BA1 exception list: no class until BA1 is removed.
fn hero_ba1_exception(hero: Div, result: &Assessment, cx: &App) -> Div {
    hero.child(notice(
        "Class withheld: this variant is on ClinGen's BA1 exception list (July 2018), so BA1 must not be applied.",
        warning_fill(),
        warning_ink(),
    ))
    .child(crate::look::body().child(
        "These variants are common but may still be pathogenic or uncertain (Ghosh 2018). Remove BA1 and score the rest of the evidence.",
    ))
    .children(also_withheld_because(result).into_iter().map(|reason| crate::look::body().child(format!("• Also: {reason}"))))
    .child(crate::look::caption(cx).child(format!("Points so far: {} (not a classification).", result.total_points)))
}

/// The other reasons the class is withheld, so removing BA1 is not the only advice shown.
fn also_withheld_because(result: &Assessment) -> Vec<String> {
    let mut reasons: Vec<String> =
        result.conflicts.iter().map(|c| format!("{} and {} cannot both apply. {}", c.a, c.b, c.reason)).collect();
    if result.both_sides_met {
        reasons.push("the evidence meets a pathogenic and a benign rule of the 2015 table.".to_string());
    }
    reasons.extend(result.combination_overuse.iter().map(|over| {
        format!("{} + {} are {} points together; the limit is {}.", over.a, over.b, over.points, over.max_points)
    }));
    reasons
}

/// Criteria that contradict each other: no class until one of each pair is removed.
fn hero_conflicts(hero: Div, result: &Assessment, cx: &App) -> Div {
    hero.child(notice(
        "Class withheld: some criteria contradict each other. Remove one of each pair to see a class.",
        warning_fill(),
        warning_ink(),
    ))
    .children(
        result
            .conflicts
            .iter()
            .map(|c| crate::look::body().child(format!("• {} and {} cannot both apply. {}", c.a, c.b, c.reason))),
    )
    .child(crate::look::caption(cx).child(format!("Points so far: {} (not a classification).", result.total_points)))
}

/// Evidence meets a pathogenic and a benign rule of the 2015 table: the points would hide the conflict.
fn hero_both_sides(hero: Div, result: &Assessment, cx: &App) -> Div {
    let side = |direction: Direction| {
        result
            .items
            .iter()
            .filter(|item| item.counted && item.direction == direction)
            .map(|item| item.code.as_str())
            .collect::<Vec<_>>()
            .join(", ")
    };
    let has_ba1 = result.items.iter().any(|item| item.counted && item.code == "BA1");
    hero.child(notice(
        "Needs expert judgment: this evidence meets a pathogenic rule and a benign rule at the same time.",
        warning_fill(),
        warning_ink(),
    ))
    .child(crate::look::body().child(format!(
        "Pathogenic side: {}. Benign side: {}. The 2015 guidance calls this uncertain (VUS). The points alone would add up to {} and say {}, which hides the conflict, so ClassiVAR shows no class. Check that each criterion really applies.",
        side(Direction::Pathogenic),
        side(Direction::Benign),
        result.total_points,
        result.points_class.label()
    )))
    .when(has_ba1, |card| {
        card.child(crate::look::caption(cx).child(
            "BA1 is stand-alone, but the pathogenic evidence here reaches a pathogenic rule on its own. A well-known pathogenic variant can be common (founder effect, reduced penetrance), which is why ClinGen keeps a BA1 exception list. Check that list before calling this Benign.",
        ))
    })
}

/// Two criteria together go over a published combined limit.
fn hero_overuse(hero: Div, result: &Assessment) -> Div {
    hero.child(notice(
        "Needs expert judgment: two criteria together exceed a published combined limit.",
        warning_fill(),
        warning_ink(),
    ))
    .children(result.combination_overuse.iter().map(|over| {
        crate::look::body().child(format!(
            "{} + {} are {} points together; the limit is {}. {} Lower one of them (or remove one) to get a class.",
            over.a, over.b, over.points, over.max_points, over.reason
        ))
    }))
}

/// Nothing counts yet, so there is no class to show.
fn hero_empty(hero: Div, result: &Assessment, cx: &App) -> Div {
    let small = if result.items.is_empty() {
        "No criterion counts yet. A class appears when you apply one in step 4, Criteria."
    } else {
        "Only criteria that no longer count are applied. Apply at least one that counts."
    };
    let muted = cx.theme().muted_foreground;
    hero.child(
        div()
            .flex()
            .flex_col()
            .items_center()
            .gap_1()
            .child(crate::look::display().text_color(muted).child("No class yet"))
            .child(crate::look::body().text_center().text_color(muted).child(small)),
    )
}

/// How the 2015 combining table (with its later additions) compares with the points.
pub(super) fn classic_comparison(result: &Assessment) -> String {
    let mut counted = result.items.iter().filter(|item| item.counted);
    if result.class() == Some(Class::LikelyBenign)
        && result.classic_class == Some(Class::Vus)
        && let (Some(item), None) = (counted.next(), counted.next())
        && item.direction == Direction::Benign
        && item.strength == Strength::Supporting
    {
        return format!(
            "Only {} counts, at Supporting strength. The points give Likely benign. The 2015 table gives Uncertain significance (VUS).",
            item.code
        );
    }
    match (result.classic_class, result.frameworks_agree()) {
        (Some(c), Some(true)) => format!("The 2015 table (with its later additions) also gives {}.", c.label()),
        (Some(c), _) => format!(
            "The 2015 table (with its later additions) gives {}. It differs from the points; the two methods are not identical.",
            c.label()
        ),
        (None, _) => "The 2015 table gives no class while the evidence contradicts itself.".to_string(),
    }
}

#[cfg(test)]
mod tests {
    use classivar_core::{Applied, RuleSet, Strength};

    use super::{also_withheld_because, classic_comparison};

    #[test]
    fn the_ba1_notice_also_names_the_other_reasons_the_class_is_withheld() {
        let rules = RuleSet::builtin().unwrap();
        let alone = rules.assess(&[Applied::new("BA1", Strength::StandAlone)]).unwrap().on_ba1_exception_list();
        assert!(also_withheld_because(&alone).is_empty());
        // BA1 and PM2 contradict each other, so removing BA1 alone does not bring a class back.
        let both = rules
            .assess(&[Applied::new("BA1", Strength::StandAlone), Applied::new("PM2", Strength::Supporting)])
            .unwrap()
            .on_ba1_exception_list();
        let reasons = also_withheld_because(&both);
        assert_eq!(reasons.len(), 1, "{reasons:?}");
        assert!(reasons[0].contains("PM2 and BA1 cannot both apply"), "{reasons:?}");
    }

    #[test]
    fn the_comparison_explains_a_single_supporting_benign_result() {
        let rules = RuleSet::builtin().unwrap();
        let one = Applied::new("BP4", Strength::Supporting);
        let ignored = Applied::new("BP6", Strength::Supporting);
        let result = rules.assess(&[one.clone(), ignored]).unwrap();
        let line = classic_comparison(&result);
        for detail in ["BP4", "Supporting", "Likely benign", "VUS"] {
            assert!(line.contains(detail), "{line}");
        }
        let two = rules.assess(&[one, Applied::new("BP7", Strength::Supporting)]).unwrap();
        assert!(classic_comparison(&two).contains("also gives"));
    }

    #[test]
    fn the_comparison_says_when_the_two_methods_agree_differ_or_do_not_apply() {
        let rules = RuleSet::builtin().unwrap();
        let agree = rules
            .assess(&[Applied::new("PM2", Strength::Supporting), Applied::new("PP3", Strength::Supporting)])
            .unwrap();
        assert!(classic_comparison(&agree).contains("also gives"), "{}", classic_comparison(&agree));
        // PVS1 alone is 8 points (Likely pathogenic) while the 2015 table calls it uncertain.
        let situation = rules.criterion("PVS1").unwrap().situation_for(Strength::VeryStrong).unwrap().to_string();
        let differ = rules
            .assess(&[Applied::guided("PVS1", Strength::VeryStrong, situation).with_gene_level("established")])
            .unwrap();
        assert!(classic_comparison(&differ).contains("It differs from the points"), "{}", classic_comparison(&differ));
        let contradiction = rules
            .assess(&[Applied::new("PP3", Strength::Supporting), Applied::new("BP4", Strength::Supporting)])
            .unwrap();
        assert!(
            classic_comparison(&contradiction).contains("contradicts itself"),
            "{}",
            classic_comparison(&contradiction)
        );
    }
}
