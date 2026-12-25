//! Starts the local lookup service. It answers only this computer (127.0.0.1).

#![forbid(unsafe_code)]

#[tokio::main]
async fn main() -> std::io::Result<()> {
    // The browser tests choose a free port, so they never talk to a service that already runs.
    let port = std::env::var("CLASSIVAR_API_PORT").unwrap_or_else(|_| "8787".into());
    let listener = tokio::net::TcpListener::bind(format!("127.0.0.1:{port}")).await?;
    axum::serve(listener, classivar_api::app()).await
}
