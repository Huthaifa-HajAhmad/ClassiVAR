//! Workspace sizing and temporary navigation state for the curator's review.

#[derive(Default)]
pub(super) struct ReviewLayout {
    pub case_open: bool,
    pub primer: bool,
    pub explain_step: bool,
    pub summary: bool,
    pub table_open: bool,
    pub history_open: bool,
}

#[cfg(test)]
mod tests {
    use crate::settings::PanelWidth;

    #[test]
    fn questions_take_most_of_the_window_and_guides_get_more_space() {
        assert_eq!(PanelWidth::Balanced.review_width(960., 0., false), 928.);
        assert!(PanelWidth::Balanced.review_width(1240., 0., false) > 620.);
        assert!(
            PanelWidth::Balanced.review_width(1920., 252., true)
                > PanelWidth::Balanced.review_width(1920., 252., false)
        );
        // The dial needs 420 px to keep its scale labels apart, also with the timeline open.
        assert_eq!(1240. - 32. - 252. - PanelWidth::Balanced.review_width(1240., 252., false) - 16., 420.);
    }
}
