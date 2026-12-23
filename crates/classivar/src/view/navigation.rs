//! Keyboard navigation for the active workbench panel.
use super::*;

impl Workbench {
    /// Scroll the pane under the mouse pointer (the criteria list when the
    /// pointer is over neither pane) with Page Up, Page Down, Home and End.
    /// Home and End belong to a text box while one has focus.
    pub(super) fn scroll_with_key(&mut self, key: &str, window: &mut Window, cx: &mut Context<Self>) {
        // The confirmation window covers the screen: keys must not scroll what is behind it.
        if self.confirm.is_some() {
            return;
        }
        if matches!(key, "home" | "end") {
            let own = [&self.boxes.variant, &self.boxes.gene, &self.boxes.record_name, &self.boxes.reason];
            if own
                .into_iter()
                .chain(self.helpers.text_boxes())
                .chain(self.investigation.editor.iter().flat_map(|editor| &editor.inputs))
                .any(|input| input.read(cx).focus_handle(cx).is_focused(window))
            {
                return;
            }
        }
        // A pane that is not drawn keeps its last place, so ask first whether it is on the screen.
        let over_result =
            self.explanation_shown() && self.handles.result_scroll.bounds().contains(&window.mouse_position());
        let handle = if over_result {
            &self.handles.result_scroll
        } else if self.stage.page.borrow().is_empty() {
            &self.handles.criteria_scroll
        } else {
            &self.handles.page_scroll
        };
        let furthest = handle.max_offset().y.abs();
        let page = handle.bounds().size.height * 0.9;
        let now = handle.offset().y;
        let target = match key {
            "pagedown" => now - page,
            "pageup" => now + page,
            "home" => px(0.),
            _ => -furthest,
        };
        let target = target.max(-furthest).min(px(0.));
        handle.set_offset(point(handle.offset().x, target));
        cx.notify();
    }

    /// What Escape does: answer "Cancel" to a question, otherwise close the page opened
    /// over the current step (the primer, the observation editor, the review summary, the
    /// labs timeline, the gene sources, a strength guide, a reason prompt, a criterion's
    /// page or an open helper). The step itself stays.
    pub(super) fn escape(&mut self, window: &mut Window, cx: &mut Context<Self>) {
        if self.confirm.is_some() {
            self.cancel_confirm(window, cx);
        } else if self.review_layout.primer {
            self.review_layout.primer = false;
            cx.notify();
        } else if self.investigation.editor.is_some() && self.about.is_none() {
            self.leave_investigation();
            cx.notify();
        } else if self.review_layout.summary {
            self.review_layout.summary = false;
            cx.notify();
        } else if self.gene_cards_open {
            self.gene_cards_open = false;
            cx.notify();
        } else if self.guide_open.is_some() {
            self.close_guide();
            cx.notify();
        } else if self.raising.take().is_some() || self.about.take().is_some() || self.close_helpers() {
            cx.notify();
        }
    }
}
