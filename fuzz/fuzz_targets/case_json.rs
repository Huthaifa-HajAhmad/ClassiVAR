#![no_main]

libfuzzer_sys::fuzz_target!(|data: &[u8]| {
    classivar_fuzz::case_json(data);
});
