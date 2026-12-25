//! Damaged answers: each reader gets real recorded answers with random edits.
//! It may refuse them, but it must never panic. The edits repeat, so a failure
//! repeats too. `CLASSIVAR_TEST_SEED` and `CLASSIVAR_TEST_ROUNDS` change them;
//! the scheduled run uses new ones.

/// splitmix64: a small random generator with a repeatable sequence.
struct Rng(u64);

impl Rng {
    fn below(&mut self, limit: usize) -> usize {
        self.0 = self.0.wrapping_add(0x9e37_79b9_7f4a_7c15);
        let mut z = self.0;
        z = (z ^ (z >> 30)).wrapping_mul(0xbf58_476d_1ce4_e5b9);
        z = (z ^ (z >> 27)).wrapping_mul(0x94d0_49bb_1331_11eb);
        ((z ^ (z >> 31)) % limit as u64) as usize
    }
}

fn setting(name: &str, otherwise: usize) -> usize {
    let value = std::env::var(name).map_or(otherwise, |text| text.parse().expect("a whole number"));
    println!("{name}={value}");
    value
}

/// Text that often breaks a reader: empty values, extreme numbers, wrong types, a multi-byte letter.
const SPLICES: [&str; 10] = ["", "null", "-1", "1e999", "[]", "{}", "\"\"", "é", "<", "18446744073709551616"];

/// Between one and four edits: replace, remove or repeat a short piece, or cut the end off.
fn damage(rng: &mut Rng, original: &str) -> String {
    let mut letters: Vec<char> = original.chars().collect();
    for _ in 0..=rng.below(4) {
        let start = rng.below(letters.len() + 1);
        let end = (start + rng.below(12)).min(letters.len());
        match rng.below(12) {
            0 => letters.truncate(start),
            1..=3 => {
                letters.drain(start..end);
            }
            4..=6 => {
                let piece = letters[start..end].to_vec();
                letters.splice(start..start, piece);
            }
            _ => {
                letters.splice(start..end, SPLICES[rng.below(SPLICES.len())].chars());
            }
        }
    }
    letters.into_iter().collect()
}

/// Give `read` many damaged copies of `answer`. The original must be accepted, or the test reaches nothing.
pub(crate) fn survives(answer: &str, read: impl Fn(&str) -> bool) {
    assert!(read(answer), "the undamaged answer must be accepted");
    let mut rng = Rng(setting("CLASSIVAR_TEST_SEED", 1) as u64);
    let mut accepted = 0;
    for _ in 0..setting("CLASSIVAR_TEST_ROUNDS", 300) {
        accepted += usize::from(read(&damage(&mut rng, answer)));
    }
    assert!(accepted > 0, "every damaged answer was refused at once, so the edits are too strong");
}
