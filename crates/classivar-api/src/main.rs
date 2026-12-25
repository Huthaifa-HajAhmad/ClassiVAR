//! Starts the local lookup service. It answers only this computer (127.0.0.1).

#![forbid(unsafe_code)]

#[tokio::main]
async fn main() -> std::io::Result<()> {
    let listener = tokio::net::TcpListener::bind("127.0.0.1:8787").await?;
    axum::serve(listener, classivar_api::app()).await
}
