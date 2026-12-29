//! Run a solo-mining pool with a 2% donation fee.
//!
//! In solo mining mode, each miner works independently and keeps the full
//! block reward minus the donation fee. There is no PPS/PPLNS share splitting.
//!
//! Usage: cargo run --release --example run_pool_solo -p zcash-pool-server
//!
//! Required env vars:
//!   DONATION_ADDRESS   Transparent Zcash address that receives the 2% fee

use zcash_pool_server::{PoolConfig, PoolServer};

#[tokio::main]
async fn main() -> Result<(), Box<dyn std::error::Error>> {
    tracing_subscriber::fmt::init();

    let donation_address = std::env::var("DONATION_ADDRESS")
        .map_err(|_| "DONATION_ADDRESS env var is required for solo mining with donation fee")?;

    let config = PoolConfig {
        listen_addr: "0.0.0.0:3333".parse()?,
        zebra_url: "http://127.0.0.1:8232".to_string(),
        metrics_addr: Some("127.0.0.1:9090".parse()?),
        payout_state_path: Some("/home/YOUR PATH/zcash/payout-state.json".into()),
        initial_difficulty: 1.0,
        target_shares_per_minute: 5.0,
        nonce_1_len: 4,
        template_poll_ms: 1000,
        relay_enabled: false,
        // Solo mining settings
        solo_mining: true,
        donation_fee_percent: 2.0,
        donation_address: Some(donation_address),
        ..Default::default()
    };

    config.validate()?;

    println!("=== Zcash Solo Mining Pool ===");
    println!("Stratum V2 Listening on: {}", config.listen_addr);
    println!("Solo mining: enabled");
    println!("Donation fee: {}%", config.donation_fee_percent);
    println!("Donation address: {}", config.donation_address.unwrap());

    let server = PoolServer::new(config)?;
    server.run().await?;

    Ok(())
}
