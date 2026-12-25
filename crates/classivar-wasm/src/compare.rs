//! Explains today's class against an earlier report and against the 2015 table.
//! The comparison and its words come from `classivar-core`; this file only connects them to a case.

use crate::compare_dto::{
    CombiningTableDto, ReportComparisonDto, TableGroupDto, TableLineDto, TableNeedDto, VerdictDto,
};
use crate::engine::{today_limits, with_active_rules};
use classivar_core::combining_table::{Counts, explain as table};
use classivar_core::reevaluate::explain as words;
use classivar_core::{
    Assessment, CaseFile, Condition, ConditionMatch, RuleSet, SavedRecord, Submission, TableRow, comparison_index,
};

/// Compare today's evidence with the chosen earlier report, or with the latest one.
pub fn compare_reports(case_json: &str) -> Result<String, String> {
    with_active_rules(|rules, _| {
        let case = CaseFile::from_json(case_json, rules).map_err(|error| error.to_string())?;
        serde_json::to_string(&comparison(rules, &case)).map_err(|error| error.to_string())
    })
}

/// The 2015 combining table for today's evidence, or `null` where the table explains nothing.
pub fn combining_table(case_json: &str) -> Result<String, String> {
    with_active_rules(|rules, _| {
        let case = CaseFile::from_json(case_json, rules).map_err(|error| error.to_string())?;
        let result = rules.assess_today(&case.today, today_limits(rules, &case)).map_err(|error| error.to_string())?;
        let dto = table::is_shown(&result).then(|| table_dto(rules, &result));
        serde_json::to_string(&dto).map_err(|error| error.to_string())
    })
}

fn comparison(rules: &RuleSet, case: &CaseFile) -> ReportComparisonDto {
    let matches = |record: &SavedRecord| Condition::compare(case.condition.as_ref(), record.condition.as_ref());
    let reports: Vec<_> = case.records.iter().map(|record| (record.year, matches(record))).collect();
    let comparable: Vec<usize> = (0..reports.len()).filter(|&i| reports[i].1 != ConditionMatch::Different).collect();
    let compared = comparison_index(&reports, case.comparison_record);
    let empty = ReportComparisonDto { comparable, compared, verdict: None, changes: Vec::new(), note: None };
    if reports.is_empty() {
        return empty;
    }
    let explained = match compared {
        Some(index) => explain_change(rules, case, &case.records[index], reports[index].1),
        None if empty.comparable.is_empty() => {
            Err("Every report is for a different condition than this case, so none is compared.".to_string())
        }
        None => Err("The dates do not show which report is the latest. Choose the report to compare with.".to_string()),
    };
    match explained {
        Ok((verdict, changes, note)) => ReportComparisonDto { verdict: Some(verdict), changes, note, ..empty },
        Err(note) => ReportComparisonDto { note: Some(note), ..empty },
    }
}

/// The verdict, what changed, and a note when the changes cannot be known. `Err` says why there is no verdict.
type Explained = Result<(VerdictDto, Vec<String>, Option<String>), String>;

fn explain_change(rules: &RuleSet, case: &CaseFile, record: &SavedRecord, condition: ConditionMatch) -> Explained {
    let Some(submission) = submission(record, condition) else {
        return Err(format!(
            "{}, {} states no class, so there is nothing to compare today's class with.",
            record.label, record.year
        ));
    };
    let result = rules.reevaluate_selected(&[submission], &case.today, today_limits(rules, case), Some(0));
    let today = result.today.as_ref().map_err(|error| format!("Today's evidence cannot be scored: {error}."))?;
    let (Some(verdict), Some(today_class)) = (result.verdict, today.class()) else {
        return Err(words::no_verdict_hint(today, true).to_string());
    };
    let report = &result.records[0];
    let (symbol, title) = words::verdict_title(verdict);
    let verdict = VerdictDto {
        symbol: symbol.to_string(),
        title: title.to_string(),
        detail: words::verdict_detail(verdict, report, today, today_class),
        caution: words::condition_caution(report),
    };
    let there = words::report_name(report);
    if record.criteria.is_empty() {
        // Every criterion of today would look new, but nobody knows what the report used.
        let note = format!(
            "No criteria are entered for {there}, so ClassiVAR cannot say what changed. Enter the criteria it used under \"Reconstruct this report\"."
        );
        return Ok((verdict, Vec::new(), Some(note)));
    }
    let changes = result.reasons.iter().map(|reason| words::reason_text(reason, &there, rules)).collect();
    Ok((verdict, changes, None))
}

/// The report as the engine compares it, or `None` when it states no class.
fn submission(record: &SavedRecord, condition: ConditionMatch) -> Option<Submission> {
    Some(Submission {
        label: record.label.clone(),
        year: record.year,
        reported_class: record.class?,
        reported_tier: record.reported_tier.clone(),
        rule_set: None,
        condition,
        criteria: record.criteria.clone(),
    })
}

fn table_dto(rules: &RuleSet, result: &Assessment) -> CombiningTableDto {
    let counts = Counts::from_items(&result.items);
    let given: Vec<_> = result.table_rows.iter().map(|row| row.class).collect();
    let line = |row: &TableRow| TableLineDto {
        text: row.text(),
        met: result.table_rows.contains(row),
        notes: row
            .added_by
            .as_ref()
            .map(|by| format!("added by {by}"))
            .into_iter()
            .chain(table::hint(row, &counts, &given))
            .collect(),
        needs: table::pips(row, &counts).into_iter().map(|(held, asked)| TableNeedDto { held, asked }).collect(),
    };
    let groups = table::GROUPS.into_iter().map(|class| TableGroupDto {
        class_key: class,
        label: class.label().to_string(),
        met: table::tally(class, &result.table_rows, &rules.combining_table).0,
        rows: rules.combining_table.iter().filter(|row| row.class == class).map(line).collect(),
    });
    CombiningTableDto { summary: table::summary(result), groups: groups.collect() }
}
