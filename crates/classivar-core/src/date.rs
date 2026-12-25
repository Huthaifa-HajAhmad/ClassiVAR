//! A calendar-date check shared by the rule file and the gene sources.

/// Is `text` a real date written `YYYY-MM-DD`? The month and the day must exist
/// in that year, so `2024-02-30` and `2023-02-29` are refused and `2024-02-29` is not.
pub fn is_calendar_date(text: &str) -> bool {
    let layout_ok = text.len() == 10
        && text.char_indices().all(|(i, c)| if i == 4 || i == 7 { c == '-' } else { c.is_ascii_digit() });
    if !layout_ok {
        return false;
    }
    let (Ok(year), Ok(month), Ok(day)) =
        (text[..4].parse::<u32>(), text[5..7].parse::<u32>(), text[8..].parse::<u32>())
    else {
        return false;
    };
    // Year zero is not a usable calendar year in this application; keep it distinct from "unknown".
    if year == 0 {
        return false;
    }
    let leap = year % 4 == 0 && (year % 100 != 0 || year % 400 == 0);
    let days_in_month = match month {
        1 | 3 | 5 | 7 | 8 | 10 | 12 => 31,
        4 | 6 | 9 | 11 => 30,
        2 if leap => 29,
        2 => 28,
        _ => return false,
    };
    (1..=days_in_month).contains(&day)
}

/// Precision of the date supplied by a lab or entered by the curator.
#[derive(Debug, Clone, Copy, PartialEq, Eq, PartialOrd, Ord, serde::Serialize, serde::Deserialize)]
#[serde(try_from = "SavedDate", into = "SavedDate")]
pub struct ReportDate(u16, u8, u8);

#[derive(serde::Serialize, serde::Deserialize)]
#[serde(untagged)]
enum SavedDate {
    Year(u16),
    Exact(String),
    Unknown(()),
}

impl From<ReportDate> for SavedDate {
    fn from(d: ReportDate) -> Self {
        match d {
            ReportDate(0, _, _) => Self::Unknown(()),
            ReportDate(y, 0, _) => Self::Year(y),
            _ => Self::Exact(d.to_string()),
        }
    }
}
impl TryFrom<SavedDate> for ReportDate {
    type Error = String;
    fn try_from(d: SavedDate) -> Result<Self, String> {
        match d {
            SavedDate::Year(y) if (crate::MIN_YEAR..=crate::MAX_YEAR).contains(&y) => Ok(Self::year(y)),
            SavedDate::Year(y) => {
                Err(format!("The report year {y} is not between {} and {}", crate::MIN_YEAR, crate::MAX_YEAR))
            }
            SavedDate::Unknown(()) => Ok(Self(0, 0, 0)),
            SavedDate::Exact(s) => {
                let d = Self::from_evaluation(Some(&s));
                d.known_year().map(|_| d).ok_or_else(|| format!("Invalid report date: {s}"))
            }
        }
    }
}
impl ReportDate {
    pub fn year(year: u16) -> Self {
        if year == 0 {
            return Self::unknown();
        }
        Self(year.clamp(crate::MIN_YEAR, crate::MAX_YEAR), 0, 0)
    }
    pub fn unknown() -> Self {
        Self(0, 0, 0)
    }
    pub fn from_evaluation(text: Option<&str>) -> Self {
        let Some(s) = text.filter(|s| is_calendar_date(s)) else { return Self::unknown() };
        let Ok(year) = s[..4].parse::<u16>() else { return Self::unknown() };
        if !(crate::MIN_YEAR..=crate::MAX_YEAR).contains(&year) {
            return Self::unknown();
        }
        let Ok(month) = s[5..7].parse::<u8>() else { return Self::unknown() };
        let Ok(day) = s[8..].parse::<u8>() else { return Self::unknown() };
        Self(year, month, day)
    }
    pub fn known_year(self) -> Option<u16> {
        (self.0 != 0).then_some(self.0)
    }
    pub fn definitely_after(self, other: Self) -> bool {
        self.0 != 0
            && other.0 != 0
            && (self.0 > other.0 || (self.0 == other.0 && self.1 != 0 && other.1 != 0 && self > other))
    }
}

impl std::fmt::Display for ReportDate {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        match *self {
            Self(0, _, _) => f.write_str("Date unknown"),
            Self(y, 0, _) => write!(f, "{y}"),
            Self(y, m, d) => write!(f, "{y:04}-{m:02}-{d:02}"),
        }
    }
}

#[cfg(test)]
mod tests {
    use super::{ReportDate, is_calendar_date};

    #[test]
    fn february_ends_on_the_28th_or_on_the_29th_in_a_leap_year() {
        for real in ["2023-02-28", "2024-02-29", "2000-02-29"] {
            assert!(is_calendar_date(real), "{real}");
        }
        for made_up in ["2023-02-29", "2024-02-30", "1900-02-29", "2024-02-00", "0000-02-01"] {
            assert!(!is_calendar_date(made_up), "{made_up}");
        }
    }

    #[test]
    fn a_report_is_later_only_when_the_dates_prove_it() {
        let date = |text: &str| ReportDate::from_evaluation(Some(text));
        let (year_2020, year_2021) = (ReportDate::year(2020), ReportDate::year(2021));
        for (later, earlier) in [
            (year_2021, year_2020),
            (date("2021-01-01"), year_2020),
            (year_2021, date("2020-12-31")),
            (date("2020-02-01"), date("2020-01-31")),
            (date("2020-01-02"), date("2020-01-01")),
        ] {
            assert!(later.definitely_after(earlier), "{later} is after {earlier}");
            assert!(!earlier.definitely_after(later), "{earlier} is not after {later}");
        }
        // A year alone cannot settle the order inside that year, and an unknown date settles nothing.
        for (a, b) in [
            (year_2020, date("2020-12-31")),
            (year_2020, year_2020),
            (date("2020-05-05"), date("2020-05-05")),
            (ReportDate::unknown(), date("2020-05-05")),
            (ReportDate::unknown(), ReportDate::unknown()),
        ] {
            assert!(!a.definitely_after(b) && !b.definitely_after(a), "{a} and {b} have no proven order");
        }
    }

    #[test]
    fn real_dates_pass() {
        assert!(is_calendar_date("2026-11-11"));
        assert!(is_calendar_date("2024-02-29"));
        assert!(is_calendar_date("2000-02-29"));
        assert!(is_calendar_date("2026-12-31"));
    }

    #[test]
    fn days_that_do_not_exist_are_refused() {
        assert!(!is_calendar_date("2024-02-30"));
        assert!(!is_calendar_date("2023-02-29"));
        assert!(!is_calendar_date("1900-02-29"));
        assert!(!is_calendar_date("2026-04-31"));
        assert!(!is_calendar_date("2026-13-01"));
        assert!(!is_calendar_date("2026-00-10"));
        assert!(!is_calendar_date("2026-01-00"));
    }

    #[test]
    fn text_that_is_not_laid_out_as_a_date_is_refused() {
        assert!(!is_calendar_date(""));
        assert!(!is_calendar_date("2026-1-11"));
        assert!(!is_calendar_date("2026/11/11"));
        assert!(!is_calendar_date("2026-11-1x"));
        assert!(!is_calendar_date("２０２６-11-11"));
    }
}
