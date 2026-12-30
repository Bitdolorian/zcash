<p align="center">
  <img src="assets/zcash.jpg" width="700" alt="CKPool-DigiByte Stack">
</p>

Zcash Solo Mining Pool

A Stratum V2 mining pool for Zcash built on the Zakura node. Miners work independently and keep their full block reward minus a 2 percent donation fee to the pool operator.

Features

Solo mining with no PPS or PPLNS share splitting. Miners keep one hundred percent of their block reward minus a two percent donation. Includes Zakura node integration, Stratum V2 and Job Declaration support, a ckstats dashboard, and a one-command installer.

Installation

Clone this repository, then run:

bash install.sh

The installer will detect your user, ask for your Zcash transparent address, install pm2 Rust and PostgreSQL if missing, build the pool server, download the latest Zakura binary, configure all paths, and start every service with pm2.

Configuration

Edit pool.toml for pool settings including the donation fee percentage and donation address. Edit zakurad.toml for your node settings. Edit ecosystem.config.js if you need to adjust process limits or log paths.

Services

- zakurad: Zcash node on port 8232
- zcash-pool: Stratum V2 pool on port 3333
- zcash-translator: Stratum V1 to V2 proxy on port 3033
- zcash-exporter: Metrics exporter
- ckstats-zec: Dashboard on port 8088

License

MIT and Apache 2.0
