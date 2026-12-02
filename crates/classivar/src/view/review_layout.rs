//! Workspace sizing and temporary navigation state for the curator's review.

#[derive(Default)]
pub(super) struct ReviewLayout {
    pub case_open: bool,
    pub summary: bool,
    pub table_open: bool,
    pub history_open: bool,
}

/// The review fills narrow windows. Wide windows keep a readable result alongside it.
pub(super) fn review_width(window: f32, rail: f32, focused: bool) -> f32 {
    let available = window - 32. - rail;
    if window < 1100. {
        return available;
    }
    let result = if focused { 420. } else { (available * 0.36).clamp(420., 540.) };
    available - result - 16.
}

#[cfg(test)]
mod tests {
    use super::review_width;

    #[test]
    fn questions_take_most_of_the_window_and_guides_get_more_space() {
        assert_eq!(review_width(960., 0., false), 928.);
        assert!(review_width(1240., 0., false) > 620.);
        assert!(review_width(1920., 252., true) > review_width(1920., 252., false));
        // The dial needs 420 px to keep its scale labels apart, also with the timeline open.
        assert_eq!(1240. - 32. - 252. - review_width(1240., 252., false) - 16., 420.);
    }
}
