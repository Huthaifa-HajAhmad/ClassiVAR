//! Find the notices shipped with this build before opening them with the system.
use std::path::PathBuf;

pub(super) fn bundled_licenses() -> Result<PathBuf, String> {
    let executable = std::env::current_exe().map_err(|error| error.to_string())?;
    let folder = executable.parent().ok_or("The application folder could not be found")?;
    let candidates = [
        folder.join("THIRD-PARTY-LICENSES.html"),
        folder.join("resources/THIRD-PARTY-LICENSES.html"),
        folder.join("../Resources/THIRD-PARTY-LICENSES.html"),
    ];
    if let Some(path) = candidates.into_iter().find(|path| path.is_file()) {
        return Ok(path);
    }
    #[cfg(debug_assertions)]
    {
        let source = PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("../../THIRD-PARTY-LICENSES.html");
        if source.is_file() {
            return Ok(source);
        }
    }
    Err("The bundled license file could not be found. The online notices are available below.".into())
}
