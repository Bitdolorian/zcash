const http = require("http");
const fs = require("fs");
const path = require("path");
const { execSync } = require("child_process");

const CKPOOL_LOG_DIR = "/home/YOUR PATH/zcash/logs";
const DIFF1_SOLUTIONS = 536870912; // 2^29 solutions per Zcash difficulty 1.0
const START_TIME_SEC = Math.floor(Date.now() / 1000);
const HISTORY_FILE = "/home/YOUR PATH/zcash/exporter-history.json";
const AUTH_FILE = "/home/YOUR PATH/zcash/user-authorised.json";
let history = {};
let savedAuth = {};
try { history = JSON.parse(fs.readFileSync(HISTORY_FILE, "utf8")); } catch {}
try { savedAuth = JSON.parse(fs.readFileSync(AUTH_FILE, "utf8")); } catch {}
// Lock Dec 2, 2026 (1796191200) for existing user if not already earlier
if (!savedAuth["t1YourMinerAddressHere"] || savedAuth["t1YourMinerAddressHere"] > 1796191200) {
  savedAuth["t1YourMinerAddressHere"] = 1796191200;
  fs.writeFileSync(AUTH_FILE, JSON.stringify(savedAuth, null, 2));
}

function fetchLocal(port, urlPath) {
  return new Promise((resolve) => {
    const req = http.get({ hostname: "127.0.0.1", port, path: urlPath, timeout: 2000 }, (res) => {
      let data = "";
      res.on("data", (chunk) => (data += chunk));
      res.on("end", () => resolve(data));
    });
    req.on("error", () => resolve(""));
    req.on("timeout", () => { req.destroy(); resolve(""); });
  });
}

function fetchRpc(method) {
  return new Promise((resolve) => {
    const body = JSON.stringify({ jsonrpc: "1.0", id: "exporter", method, params: [] });
    const req = http.request(
      {
        hostname: "127.0.0.1",
        port: 8232,
        path: "/",
        method: "POST",
        headers: { "Content-Type": "text/plain", "Content-Length": Buffer.byteLength(body) },
      },
      (res) => {
        let data = "";
        res.on("data", (chunk) => (data += chunk));
        res.on("end", () => {
          try { resolve(JSON.parse(data).result || null); } catch { resolve(null); }
        });
      }
    );
    req.on("error", () => resolve(null));
    req.write(body);
    req.end();
  });
}

function parseMetric(text, name) {
  if (!text) return 0;
  let sum = 0;
  for (const line of text.split("\n")) {
    if (line.startsWith("#") || !line.trim()) continue;
    if (line.startsWith(name + " ") || line.startsWith(name + "{")) {
      const parts = line.trim().split(/\s+/);
      const val = parseFloat(parts[parts.length - 1]);
      if (!isNaN(val)) sum += val;
    }
  }
  return sum;
}

function getPoolUptime() {
  try {
    const output = execSync("pm2 jlist", { encoding: "utf-8", timeout: 5000 });
    const processes = JSON.parse(output);
    const poolProc = processes.find(p => p.pm2_env && p.pm2_env.name === "zcash-pool");
    if (poolProc && poolProc.pm2_env && poolProc.pm2_env.pm_uptime) {
      // pm_uptime is process start time in milliseconds since epoch
      // uptime = current time - start time
      return Math.floor((Date.now() - poolProc.pm2_env.pm_uptime) / 1000);
    }
  } catch (e) {
    console.error("Failed to get pool uptime from PM2:", e.message);
  }
  return 0;
}

function getRollingStats(name, lastShareMs, windowMs) {
  const now = Date.now();
  if (lastShareMs && now - lastShareMs > Math.max(120000, windowMs)) {
    return { solRate: 0, sps: 0 };
  }
  const pts = history[name];
  if (!pts || pts.length < 2) return { solRate: 0, sps: 0 };
  const cutoff = now - windowMs;
  let startIdx = 0;
  while (startIdx < pts.length - 2 && pts[startIdx].t < cutoff) startIdx++;
  const dt = (pts[pts.length - 1].t - pts[startIdx].t) / 1000;
  const dDiff = pts[pts.length - 1].diff - pts[startIdx].diff;
  const dShares = pts[pts.length - 1].shares - pts[startIdx].shares;
  if (dt <= 0) return { solRate: 0, sps: 0 };
  return {
    solRate: dDiff > 0 ? (dDiff * DIFF1_SOLUTIONS) / dt : 0,
    sps: dShares > 0 ? dShares / dt : 0,
  };
}

async function tick() {
  try {
    fs.mkdirSync(path.join(CKPOOL_LOG_DIR, "pool"), { recursive: true });
    fs.mkdirSync(path.join(CKPOOL_LOG_DIR, "users"), { recursive: true });

    const [chain, poolMetrics] = await Promise.all([
      fetchRpc("getblockchaininfo"),
      fetchLocal(9191, "/metrics"),
    ]);

    let payoutState = { miners: {} };
    try {
      payoutState = JSON.parse(fs.readFileSync("/home/YOUR PATH/zcash/payout-state.json", "utf8"));
    } catch {}

    const now = Date.now();
    const userMap = new Map();
    let total1m = 0, total5m = 0, total15m = 0, total1h = 0, total1d = 0, total7d = 0;
    let sps1m = 0, sps5m = 0, sps15m = 0, sps1h = 0;
    let totalShares = 0;
    let activeWorkers = 0;

    for (const [fullName, info] of Object.entries(payoutState.miners || {})) {
      const diff = info.total_difficulty || 0;
      const shares = info.total_shares || 0;
      const lastMs = info.last_share_unix_ms || 0;

      if (!history[fullName]) history[fullName] = [];
      const pts = history[fullName];
      if (pts.length === 0 || pts[pts.length - 1].shares !== shares) {
        pts.push({ t: lastMs || now, diff, shares });
      }
      while (pts.length > 2 && now - pts[0].t > 7 * 86400000) pts.shift();

      const r1m = getRollingStats(fullName, lastMs || null, 120000);
      const r5m = getRollingStats(fullName, lastMs || null, 300000);
      const r15m = getRollingStats(fullName, lastMs || null, 900000);
      const r1h = getRollingStats(fullName, lastMs || null, 3600000);
      const r1d = getRollingStats(fullName, lastMs || null, 86400000);
      const r7d = getRollingStats(fullName, lastMs || null, 7 * 86400000);

      if (r5m.solRate > 0 || (lastMs && now - lastMs <= 120000)) activeWorkers += 1;

      total1m += r1m.solRate;
      total5m += r5m.solRate;
      total15m += r15m.solRate;
      total1h += r1h.solRate; total1d += r1d.solRate; total7d += r7d.solRate;

      sps1m += r1m.sps;
      sps5m += r5m.sps;
      sps15m += r15m.sps;
      sps1h += r1h.sps;

      const address = fullName.includes(".") ? fullName.split(".")[0] : fullName;
      const bestShare = Math.max(1, Math.round(diff * 1e6));
      totalShares += shares;

      if (!userMap.has(address)) {
        userMap.set(address, {
          authorised: (() => {
            if (!savedAuth[address]) {
              savedAuth[address] = START_TIME_SEC;
              fs.writeFileSync(AUTH_FILE, JSON.stringify(savedAuth, null, 2));
            }
            return savedAuth[address];
          })(),
          hashrate1m: "0",
          hashrate5m: "0",
          hashrate1hr: "0",
          hashrate1d: "0",
          hashrate7d: "0",
          lastshare: 0,
          workers: 0,
          shares: 0,
          bestshare: 0,
          bestever: 0,
          worker: [],
        });
      }

      const u = userMap.get(address);
      const lastSec = Math.floor(lastMs / 1000);
      const hr1mInt = Math.round(r1m.solRate);
      const hr5mInt = Math.round(r5m.solRate);
      const hr1hInt = Math.round(r1h.solRate);
      const hr1dInt = Math.round(r1d.solRate);
      const hr7dInt = Math.round(r7d.solRate);

      u.hashrate1m = String(Number(u.hashrate1m) + hr1mInt);
      u.hashrate5m = String(Number(u.hashrate5m) + hr5mInt);
      u.hashrate1hr = String(Number(u.hashrate1hr) + hr1hInt);
      u.hashrate1d = String(Number(u.hashrate1d) + hr1dInt);
      u.hashrate7d = String(Number(u.hashrate7d) + hr7dInt);
      u.lastshare = Math.max(u.lastshare, lastSec);
      u.workers += 1;
      u.shares += shares;
      u.bestshare = Math.max(u.bestshare, bestShare);
      u.bestever = Math.max(u.bestever, bestShare);

      u.worker.push({
        workername: fullName,
        hashrate1m: String(hr1mInt),
        hashrate5m: String(hr5mInt),
        hashrate1hr: String(hr1hInt),
        hashrate1d: String(hr1dInt),
        hashrate7d: String(hr7dInt),
        lastshare: lastSec,
        shares: String(shares),
        bestshare: String(bestShare),
        bestever: String(bestShare),
      });
    }

    const accepted = Math.round(parseMetric(poolMetrics, "sovright_pool_shares_accepted_total")) || totalShares;
    const rawNetDiff = chain && chain.difficulty ? Number(chain.difficulty) : 1;
    const netDiff = String(Math.round(rawNetDiff));
    const totalWorkerEntries = Object.keys(payoutState.miners || {}).length;

    const poolStatus = [
      JSON.stringify({
        runtime: getPoolUptime(),
        lastupdate: Math.floor(now / 1000),
        Users: userMap.size,
        Workers: activeWorkers,
        Idle: Math.max(0, totalWorkerEntries - activeWorkers),
        Disconnected: 0,
      }),
      JSON.stringify({
        hashrate1m: String(Math.round(total1m)),
        hashrate5m: String(Math.round(total5m)),
        hashrate15m: String(Math.round(total15m)),
        hashrate1hr: String(Math.round(total1h)),
        hashrate6hr: String(Math.round(total1h)),
        hashrate1d: String(Math.round(total1d)),
        hashrate7d: String(Math.round(total7d)),
      }),
      JSON.stringify({
        diff: netDiff,
        accepted: String(accepted),
        rejected: String(Math.round(parseMetric(poolMetrics, "sovright_pool_shares_rejected_total")) || 0),
        bestshare: String(Math.max(1, ...Array.from(userMap.values()).map((u) => u.bestshare))),
        SPS1m: sps1m.toFixed(2),
        SPS5m: sps5m.toFixed(2),
        SPS15m: sps15m.toFixed(2),
        SPS1h: sps1h.toFixed(2),
      }),
    ].join("\n") + "\n";

    fs.writeFileSync(path.join(CKPOOL_LOG_DIR, "pool", "pool.status"), poolStatus);

    fs.writeFileSync(HISTORY_FILE, JSON.stringify(history));
    for (const [address, uData] of userMap.entries()) {
      fs.writeFileSync(path.join(CKPOOL_LOG_DIR, "users", address), JSON.stringify(uData, null, 2));
    }
  } catch (err) {
    console.error("zcash-exporter error:", err.message);
  }
}

tick();
setInterval(tick, 10000);
console.log("zcash-exporter running ->", CKPOOL_LOG_DIR);
