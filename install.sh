#!/bin/bash
set -e

# =============================================================================
# Zcash Pool + Zakura Node Installer
# Auto-detects your home directory and sets up everything.
# =============================================================================

RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
NC='\033[0m'

print_info()  { echo -e "${BLUE}[INFO]${NC}  $1"; }
print_ok()    { echo -e "${GREEN}[OK]${NC}    $1"; }
print_warn()  { echo -e "${YELLOW}[WARN]${NC}  $1"; }
print_err()   { echo -e "${RED}[ERR]${NC}   $1"; }

# -----------------------------------------------------------------------------
# Detect current user and install path
# -----------------------------------------------------------------------------
CURRENT_USER=$(whoami)
INSTALL_PATH="/home/$CURRENT_USER"
ZCASH_DIR="$INSTALL_PATH/zcash"

print_info "Detected user: $CURRENT_USER"
print_info "Install path: $ZCASH_DIR"

# -----------------------------------------------------------------------------
# Verify we're inside zcash.copy
# -----------------------------------------------------------------------------
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
SCRIPT_NAME="$(basename "$SCRIPT_DIR")"

if [ "$SCRIPT_NAME" != "zcash.copy" ]; then
    print_err "Please run this script from inside the zcash.copy directory."
    print_err "Current directory: $SCRIPT_DIR"
    exit 1
fi

# -----------------------------------------------------------------------------
# Ask for miner address
# -----------------------------------------------------------------------------
echo ""
print_info "=== Zcash Pool Installation ==="
echo ""

read -rp "Enter your Zcash transparent address (t1...): " MINER_ADDR
while [ -z "$MINER_ADDR" ]; do
    print_err "Miner address cannot be empty"
    read -rp "Enter your Zcash transparent address (t1...): " MINER_ADDR
done

if [[ ! "$MINER_ADDR" =~ ^t1 ]]; then
    print_warn "Address does not start with 't1'. Continuing anyway..."
fi

print_info "Miner address: $MINER_ADDR"
echo ""

# -----------------------------------------------------------------------------
# Install system dependencies
# -----------------------------------------------------------------------------
print_info "Updating package lists..."
sudo apt-get update -qq

print_info "Installing core dependencies..."
sudo apt-get install -y -qq \
    curl wget git build-essential pkg-config libssl-dev \
    libpq-dev postgresql postgresql-contrib \
    nodejs npm
print_ok "System dependencies installed"

# -----------------------------------------------------------------------------
# Install pm2
# -----------------------------------------------------------------------------
if command -v pm2 &>/dev/null; then
    print_ok "pm2 already installed: $(pm2 --version)"
else
    print_info "Installing pm2..."
    sudo npm install -g pm2
    print_ok "pm2 installed"
fi

# -----------------------------------------------------------------------------
# Install Rust
# -----------------------------------------------------------------------------
if command -v cargo &>/dev/null; then
    print_ok "Rust/cargo already installed: $(cargo --version)"
else
    print_info "Installing Rust (this may take a while)..."
    curl --proto '=https' --tlsv1.2 -sSf https://sh.rustup.rs | sh -s -- -y
    source "$HOME/.cargo/env"
    print_ok "Rust installed"
fi

# -----------------------------------------------------------------------------
# Configure zakurad.toml with user's miner address
# -----------------------------------------------------------------------------
print_info "Configuring zakurad.toml..."
sed -i "s|miner_address = \"t1YourMinerAddressHere\"|miner_address = \"$MINER_ADDR\"|" "$SCRIPT_DIR/zakurad.toml"
print_ok "zakurad.toml updated"

# -----------------------------------------------------------------------------
# Configure ecosystem.config.js with user's path
# -----------------------------------------------------------------------------
print_info "Configuring ecosystem.config.js..."
sed -i "s|/home/YOUR PATH|$INSTALL_PATH|g" "$SCRIPT_DIR/ecosystem.config.js"
print_ok "ecosystem.config.js updated"

# Update zakurad.toml cache_dir path
sed -i "s|/home/YOUR PATH|$INSTALL_PATH|g" "$SCRIPT_DIR/zakurad.toml"
print_ok "zakurad.toml updated"

# Update zcash-exporter.js paths
sed -i "s|/home/YOUR PATH|$INSTALL_PATH|g" "$SCRIPT_DIR/zcash-exporter.js"
print_ok "zcash-exporter.js updated"

# Update example files
sed -i "s|/home/YOUR PATH|$INSTALL_PATH|g" "$SCRIPT_DIR/pool/crates/zcash-pool-server/examples/run_pool.rs"
sed -i "s|/home/YOUR PATH|$INSTALL_PATH|g" "$SCRIPT_DIR/pool/crates/zcash-pool-server/examples/run_pool_solo.rs"
print_ok "Example files updated"

# -----------------------------------------------------------------------------
# Install ckstats Node.js dependencies
# -----------------------------------------------------------------------------
print_info "Installing ckstats dependencies..."
cd "$SCRIPT_DIR/ckstats"
if command -v pnpm &>/dev/null; then
    pnpm install
else
    npm install
fi
print_ok "ckstats dependencies installed"

# -----------------------------------------------------------------------------
# Build the Zcash pool (Rust)
# -----------------------------------------------------------------------------
print_info "Building Zcash pool server (this may take 10-20 minutes)..."
cd "$SCRIPT_DIR/pool"
source "$HOME/.cargo/env" 2>/dev/null || true
cargo build --release -p zcash-pool-server --example run_pool
print_ok "Pool server built"

# -----------------------------------------------------------------------------
# Run updater.sh to get latest Zakura binary
# -----------------------------------------------------------------------------
print_info "Running Zakura updater..."
cd "$SCRIPT_DIR"
chmod +x updater.sh
./updater.sh -d "$INSTALL_PATH" -n zcash -s
print_ok "Zakura binary updated"

# -----------------------------------------------------------------------------
# Start everything with pm2
# -----------------------------------------------------------------------------
print_info "Starting all services with pm2..."
cd "$SCRIPT_DIR"
pm2 delete ecosystem.config.js 2>/dev/null || true
pm2 start ecosystem.config.js
pm2 save

print_ok "All services started"

# -----------------------------------------------------------------------------
# Done
# -----------------------------------------------------------------------------
echo ""
print_ok "=========================================="
print_ok "  Installation complete!"
print_ok "=========================================="
echo ""
print_info "Services running:"
pm2 list
echo ""
print_info "Useful commands:"
echo "  pm2 list                          - View all services"
echo "  pm2 logs                          - View all logs"
echo "  pm2 logs zcash                    - View Zakura node logs"
echo "  pm2 logs zcash-pool               - View pool server logs"
echo "  pm2 stop all                      - Stop all services"
echo "  pm2 restart all                   - Restart all services"
echo ""
print_info "ckstats dashboard: http://localhost:8088"
print_info "Pool Stratum port: 3333"
print_info "Zakura RPC: http://127.0.0.1:8232"
echo ""
print_warn "Make sure your firewall allows ports 3333, 8088, 8232, 8233"
echo ""
