//! Keeps API keys in the operating system's own password store.

use keyring::{Entry, Error};

const SERVICE: &str = "com.ownyourintelligence.deutschlehrerin";
const PROVIDERS: [&str; 3] = ["ANTHROPIC", "OPENAI", "GEMINI"];

/// Only known names, so the web page cannot reach any other entry.
fn entry(provider: &str) -> Result<Entry, String> {
    if !PROVIDERS.contains(&provider) {
        return Err("Unknown provider".into());
    }
    Entry::new(SERVICE, provider).map_err(|e| e.to_string())
}

#[tauri::command(async)]
pub fn get_api_key(provider: &str) -> Result<Option<String>, String> {
    match entry(provider)?.get_password() {
        Ok(key) => Ok(Some(key)),
        Err(Error::NoEntry) => Ok(None),
        Err(e) => Err(e.to_string()),
    }
}

#[tauri::command(async)]
pub fn set_api_key(provider: &str, key: &str) -> Result<(), String> {
    entry(provider)?.set_password(key).map_err(|e| e.to_string())
}

#[tauri::command(async)]
pub fn delete_api_key(provider: &str) -> Result<(), String> {
    match entry(provider)?.delete_credential() {
        Ok(()) | Err(Error::NoEntry) => Ok(()),
        Err(e) => Err(e.to_string()),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn refuses_unknown_providers() {
        assert!(get_api_key("SOMETHING_ELSE").is_err());
        assert!(set_api_key("SOMETHING_ELSE", "x").is_err());
        assert!(delete_api_key("SOMETHING_ELSE").is_err());
    }

    /// Uses the real password store. Run with `cargo test -- --ignored` on a test machine:
    /// it overwrites and removes a saved OpenAI key.
    #[test]
    #[ignore]
    fn saves_reads_and_removes_a_key() {
        set_api_key("OPENAI", "test-key").unwrap();
        assert_eq!(get_api_key("OPENAI").unwrap().as_deref(), Some("test-key"));
        delete_api_key("OPENAI").unwrap();
        assert_eq!(get_api_key("OPENAI").unwrap(), None);
        delete_api_key("OPENAI").unwrap();
    }
}
