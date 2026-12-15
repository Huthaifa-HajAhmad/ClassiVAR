//! Choosing one of the earlier reports: a row of chips for a few, a menu for many.

use std::rc::Rc;

use gpui_kit::component::menu::{DropdownMenu, PopupMenuItem};

use super::*;

/// From this many earlier reports on, a report is chosen from a menu, not a row of chips.
pub(super) const MENU_FROM: usize = 5;

/// What choosing a report does: `Some(i)` is earlier report `i`, `None` is today's.
pub(super) type Pick = Rc<dyn Fn(&mut Workbench, Option<usize>, &mut Window, &mut Context<Workbench>)>;

impl Workbench {
    /// One segment per earlier record (`{prefix}-{i}`), and Today last when asked.
    pub(super) fn report_segments(
        &self,
        prefix: &str,
        chosen: Option<usize>,
        today: bool,
        pick: &Pick,
        cx: &mut Context<Self>,
    ) -> Vec<Button> {
        let mut choices: Vec<(String, String, Option<usize>)> = (self.records.iter().enumerate())
            .map(|(i, r)| (format!("{prefix}-{i}"), format!("{} · {}", r.label, r.year), Some(i)))
            .collect();
        if today {
            choices.push((format!("{prefix}-today"), "Today (you)".to_string(), None));
        }
        choices
            .into_iter()
            .map(|(id, label, choice)| {
                let pick = pick.clone();
                crate::look::segment(id, label, chosen == choice, cx).on_click(cx.listener(
                    move |this, _, window, cx| {
                        pick(this, choice, window, cx);
                        cx.notify();
                    },
                ))
            })
            .collect()
    }

    /// The same choice as a menu button, for a list too long for one row of chips.
    pub(super) fn report_menu(
        &self,
        id: &str,
        chosen: Option<usize>,
        today: bool,
        pick: Pick,
        cx: &mut Context<Self>,
    ) -> AnyElement {
        let mut items: Vec<(String, Option<usize>)> =
            self.records.iter().enumerate().map(|(i, r)| (format!("{} · {}", r.label, r.year), Some(i))).collect();
        if today {
            items.push(("Today (you)".to_string(), None));
        }
        let current =
            items.iter().find(|(_, choice)| *choice == chosen).map_or("Choose a report", |(l, _)| l).to_string();
        let this = cx.entity().downgrade();
        crate::look::secondary_button(id.to_string(), format!("{current} ▾"), cx)
            .small()
            .accessibility_label(format!("Report: {current}. Choose another"))
            .dropdown_menu(move |mut menu, _, _| {
                for (label, choice) in items.clone() {
                    let (this, pick) = (this.clone(), pick.clone());
                    menu = menu.item(PopupMenuItem::new(label).checked(choice == chosen).on_click(
                        move |_, window, cx| {
                            let _ = this.update(cx, |this, cx| {
                                pick(this, choice, window, cx);
                                cx.notify();
                            });
                        },
                    ));
                }
                menu
            })
            .into_any_element()
    }
}
