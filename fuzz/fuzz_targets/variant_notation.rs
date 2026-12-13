#![no_main]

libfuzzer_sys::fuzz_target!(|data: &[u8]| {
    classivar_fuzz::variant_notation(data);
});
