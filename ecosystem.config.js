module.exports = {
  apps: [
    {
      name: "zcash",
      script: "/home/YOUR PATH/zcash/bin/zakurad",
      args: "-c /home/YOUR PATH/zcash/zakurad.toml start",
      cwd: "/home/YOUR PATH/zcash",
      interpreter: "none",
      autorestart: true,
      watch: false,
      max_restarts: 10,
      restart_delay: 5000,
      kill_timeout: 15000,
      env: {
        RUST_LOG: "info"
      }
    },
    {
      name: "zcash-pool",
      script: "/home/YOUR PATH/zcash/pool/target/release/examples/run_pool",
      cwd: "/home/YOUR PATH/zcash/pool",
      interpreter: "none",
      autorestart: true,
      watch: false,
      max_restarts: 20,
      restart_delay: 5000,
      out_file: "/home/YOUR PATH/zcash/logs/sovright-out.log",
      env: {
        RUST_LOG: "info"
      }
    },
    {
      name: "zcash-translator",
      script: "/home/YOUR PATH/zcash/pool/target/release/sovright-v1-stratum-proxy",
      args: "--listen 0.0.0.0:3033 --upstream 127.0.0.1:3032 --metrics-enabled --metrics-listen 127.0.0.1:9192 --log-level info",
      cwd: "/home/YOUR PATH/zcash/pool",
      interpreter: "none",
      autorestart: true,
      watch: false,
      max_restarts: 20,
      restart_delay: 5000,
    },
    {
      name: "zcash-exporter",
      script: "/home/YOUR PATH/zcash/zcash-exporter.js",
      cwd: "/home/YOUR PATH/zcash",
      autorestart: true,
      watch: false,
    },
    {
      name: "ckstats-zec",
      script: "./node_modules/next/dist/bin/next",
      args: "start -p 8088",
      cwd: "/home/YOUR PATH/zcash/ckstats",
      autorestart: true,
      watch: false,
      env: {
        NODE_ENV: "production",
        PORT: "8088"
      }
    }
  ]
};
