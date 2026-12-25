//! "What the 2015 table says": every row of the ACMG/AMP 2015 combining table
//! (with its three later additions), grouped by class, with the rows the evidence
//! meets marked. It shows the second way to reach a class, next to the points.
//!
//! The words, the hints and the counts come from `classivar_core::combining_table::explain`,
//! which the browser uses too. This file only draws them.

use classivar_core::combining_table::{
    Counts,
    explain::{GROUPS, hint, pips, summary, tally},
};
use classivar_core::{Assessment, Class, TableRow};

use super::*;

/// One row of the table: a check when the evidence meets it, its text, a note
/// for the ClinGen row and what a part-way row still needs, and one dot per
/// criterion it asks for, filled where the evidence holds one.
fn table_line(row: &TableRow, met: bool, hint: Option<String>, counts: &Counts, cx: &App) -> Div {
    let theme = cx.theme();
    let (ink, muted) = (theme.foreground, theme.muted_foreground);
    let colour = direction_colour(row.side());
    let mark =
        div().size(px(18.)).flex_none().flex().items_center().justify_center().rounded_full().when(met, |mark| {
            mark.bg(colour)
                .child(crate::look::caption(cx).text_color(direction_ink()).font_weight(FontWeight::BOLD).child("✓"))
        });
    let notes: Vec<String> = row.added_by.as_ref().map(|by| format!("added by {by}")).into_iter().chain(hint).collect();
    let words = div()
        .flex_1()
        .min_w_0()
        .flex()
        .flex_col()
        .child(
            crate::look::body()
                .text_color(if met { ink } else { muted })
                .when(met, |text| text.font_weight(FontWeight::SEMIBOLD))
                .child(if met { format!("{} · met", row.text()) } else { row.text() }),
        )
        .when(!notes.is_empty(), |words| words.child(crate::look::caption(cx).child(notes.join(" · "))));
    let mut dots = div().flex_none().flex().items_center().gap_2();
    for (held, asked) in pips(row, counts) {
        let group = (0..asked).map(|i| {
            let dot = div().size(px(7.)).rounded_full();
            if i < held { dot.bg(colour) } else { dot.border_1().border_color(muted.opacity(0.6)) }
        });
        dots = dots.child(div().flex().gap_1().children(group));
    }
    div()
        .flex()
        .items_center()
        .gap_3()
        .px_2()
        .py_2()
        .rounded(px(7.))
        .when(met, |line| line.bg(theme.popover))
        .child(mark)
        .child(words)
        .child(dots)
}

impl Workbench {
    /// The 2015 combining table with the rows the evidence meets marked. Shown
    /// only where the class is shown, like the points scale.
    pub(super) fn combining_table(&self, result: &Assessment, cx: &mut Context<Self>) -> AnyElement {
        let counts = Counts::from_items(&result.items);
        // The classes the evidence already has. A row that would give one of them
        // again is worth no hint: adding to it would change nothing.
        let given: Vec<Class> = result.table_rows.iter().map(|row| row.class).collect();
        let groups = GROUPS.into_iter().map(|class| {
            let rows =
                self.rules.combining_table.iter().filter(|row| row.class == class).map(|row| {
                    table_line(row, result.table_rows.contains(row), hint(row, &counts, &given), &counts, cx)
                });
            crate::look::card(cx)
                .flex_1()
                .min_w(px(300.))
                .flex()
                .flex_col()
                .gap_1()
                .child(group_head(class, tally(class, &result.table_rows, &self.rules.combining_table), cx))
                .children(rows)
        });
        div()
            .flex()
            .flex_col()
            .gap_3()
            .child(crate::look::body().child(summary(result)))
            .child(div().flex().flex_wrap().gap_3().children(groups))
            .child(crate::look::caption(cx).child(
                "≥ means \"at least\". Each row lists what the evidence on one side must hold; each dot is one criterion it asks for, filled where your evidence holds one. A row that is part of the way met says what it still needs.",
            ))
            .into_any_element()
    }
}

/// The class a group gives, on its own colour, and how many of its rows are met.
fn group_head(class: Class, (met, rows): (usize, usize), cx: &App) -> Div {
    let dark = cx.theme().is_dark();
    let count = if met == 0 { format!("{rows} rows") } else { format!("{met} of {rows} met") };
    div()
        .flex()
        .items_center()
        .justify_between()
        .pb_1()
        .child(
            crate::look::caption(cx)
                .px_2()
                .py_1()
                .rounded_full()
                .font_weight(FontWeight::SEMIBOLD)
                .bg(class_fill(class, dark))
                .text_color(class_ink(class, dark))
                .child(class.label()),
        )
        .child(crate::look::eyebrow(count, cx))
}
