//! Run a basic pool server with low initial difficulty for ~50-100 Sol/s rigs
use zcash_pool_server::{PoolConfig, PoolServer};

#[tokio::main]
async fn main() -> Result<(), Box<dyn std::error::Error>> {
    tracing_subscriber::fmt::init();

    let config = PoolConfig {
        listen_addr: "0.0.0.0:3032".parse()?,
        zebra_url: "http://127.0.0.1:8232".to_string(),
        metrics_addr: Some("127.0.0.1:9191".parse()?),
        payout_state_path: Some("/home/YOUR PATH/zcash/payout-state.json".into()),
        initial_difficulty: 0.0000001,
        target_shares_per_minute: 5.0,
        relay_enabled: false,
        template_poll_ms: 10000,
        ..Default::default()
    };

    println!("=== Zcash Pool Server ===");
    println!("Stratum V2 Listening on: {}", config.listen_addr);
    println!("Initial Difficulty: {}", config.initial_difficulty);

    let server = PoolServer::new(config)?;
    server.run().await?;

    Ok(())
}
