use roxmltree::Node;

/// Truncate `text` to at most `max_chars`, appending `"…"` when shortened.
pub fn truncate_narrative(text: &str, max_chars: usize) -> String {
    let text = text.trim();
    if max_chars == 0 {
        return String::new();
    }
    if text.chars().count() <= max_chars {
        return text.to_string();
    }
    if max_chars == 1 {
        return "…".to_string();
    }
    let head: String = text.chars().take(max_chars - 1).collect();
    let cut = head
        .char_indices()
        .rfind(|(_, c)| c.is_whitespace())
        .filter(|(byte_idx, _)| head[..*byte_idx].chars().count() >= max_chars / 2)
        .map_or(head.as_str(), |(byte_idx, _)| &head[..byte_idx]);
    format!("{}…", cut.trim_end())
}

fn normalize_space(text: &str) -> String {
    text.split_whitespace().collect::<Vec<_>>().join(" ")
}

fn is_private_comment(node: Node) -> bool {
    node.attribute("Type").is_some_and(|t| t.eq_ignore_ascii_case("private"))
}

fn under_any_tag(node: Node, stop: Node, tags: &[&str]) -> bool {
    node.ancestors().skip(1).take_while(|a| *a != stop).any(|a| tags.iter().any(|t| a.has_tag_name(*t)))
}

/// Keep original submitter classification and observation-evidence comments, excluding
/// private notes, method boilerplate, and verbatim study-description mirrors.
pub(super) fn relevant_comments(assertion: Node, classification: Node) -> Vec<String> {
    let study_desc = super::text_of(assertion, "StudyDescription").map(normalize_space);
    let mut kept = Vec::new();
    let mut push = |node: Node| {
        if is_private_comment(node) {
            return;
        }
        let Some(raw) = node.text() else { return };
        let text = normalize_space(raw);
        if !text.is_empty() && !kept.iter().any(|seen| seen == &text) {
            kept.push(text);
        }
    };
    for node in classification.descendants().filter(|n| n.has_tag_name("Comment")) {
        push(node);
    }
    for obs in assertion.children().filter(|n| n.has_tag_name("ObservedIn")) {
        for node in obs.descendants().filter(|n| n.has_tag_name("Comment") && !under_any_tag(*n, obs, &["Method"])) {
            push(node);
        }
    }
    for node in assertion.children().filter(|n| n.has_tag_name("Comment")) {
        if let Some(raw) = node.text()
            && study_desc.as_deref() != Some(normalize_space(raw).as_str())
        {
            push(node);
        }
    }
    kept
}

/// Extract valid, deduplicated PubMed IDs from assertion citations and `PMID` mentions.
pub(super) fn extract_pubmed_ids(assertion: Node, comments: &[String]) -> Vec<String> {
    let mut ids = Vec::new();
    let mut push = |raw: &str| {
        let candidate = raw.trim();
        if ids.len() < classivar_core::case::MAX_PUBMED_IDS
            && classivar_core::case::is_valid_pubmed_id(candidate)
            && !ids.iter().any(|seen| seen == candidate)
        {
            ids.push(candidate.to_string());
        }
    };
    for citation in assertion
        .descendants()
        .filter(|n| n.has_tag_name("Citation") && !under_any_tag(*n, assertion, &["Method", "TraitSet", "MeasureSet"]))
    {
        for id in citation
            .descendants()
            .filter(|n| n.has_tag_name("ID") && n.attribute("Source").is_some_and(|s| s.eq_ignore_ascii_case("PubMed")))
        {
            if let Some(text) = id.text() {
                push(text);
            }
        }
    }
    for comment in comments {
        for pmid in comment_pmids(comment) {
            push(&pmid);
        }
    }
    ids
}

fn comment_pmids(text: &str) -> Vec<String> {
    let mut found = Vec::new();
    let bytes = text.as_bytes();
    let mut i = 0;
    while i + 4 <= bytes.len() {
        let word_start = i == 0 || !(bytes[i - 1].is_ascii_alphanumeric() || bytes[i - 1] == b'_');
        if word_start && bytes[i..i + 4].eq_ignore_ascii_case(b"PMID") {
            let mut j = i + 4;
            if j < bytes.len() && bytes[j].eq_ignore_ascii_case(&b's') {
                j += 1;
            }
            if j < bytes.len() && !(bytes[j].is_ascii_alphanumeric() || bytes[j] == b'_') {
                j = scan_pmid_list(&text[j..], &mut found) + j;
                i = j;
                continue;
            }
        }
        i += 1;
    }
    found
}

fn scan_pmid_list(rest: &str, found: &mut Vec<String>) -> usize {
    let bytes = rest.as_bytes();
    let mut pos = 0;
    while pos < bytes.len() && (bytes[pos].is_ascii_whitespace() || bytes[pos] == b':') {
        pos += 1;
    }
    loop {
        while pos < bytes.len() && (bytes[pos].is_ascii_whitespace() || matches!(bytes[pos], b',' | b';' | b'&' | b'/'))
        {
            pos += 1;
        }
        if rest[pos..].len() >= 3
            && rest.as_bytes()[pos..pos + 3].eq_ignore_ascii_case(b"and")
            && rest.as_bytes().get(pos + 3).is_some_and(u8::is_ascii_whitespace)
        {
            pos += 3;
            while pos < bytes.len() && bytes[pos].is_ascii_whitespace() {
                pos += 1;
            }
        }
        let start = pos;
        while pos < bytes.len() && bytes[pos].is_ascii_alphanumeric() {
            pos += 1;
        }
        let token = &rest[start..pos];
        if !classivar_core::case::is_valid_pubmed_id(token) {
            return start;
        }
        found.push(token.to_string());
    }
}
