#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)"
cd "$SCRIPT_DIR"

PORT="${PORT:-3000}"
DEV_MODE=0
FORCE_REBUILD=0

print_usage() {
  cat <<EOF
Chasers LAN Server Launcher (Linux)

Usage:
  ./host-lan.sh [options]

Options:
  -p, --port <PORT>   Port to bind (default: 3000, or \$PORT)
      --dev           Run in Vite dev middleware mode (instead of production dist/)
      --rebuild       Force rebuild of frontend production bundle before starting
  -h, --help          Show this help message

Examples:
  ./host-lan.sh
  ./host-lan.sh --port 8080
  ./host-lan.sh --rebuild
EOF
}

while [[ $# -gt 0 ]]; do
  case "$1" in
    -p|--port)
      if [[ -z "${2:-}" ]]; then
        echo "Error: --port requires a value." >&2
        exit 1
      fi
      PORT="$2"
      shift 2
      ;;
    --dev)
      DEV_MODE=1
      shift
      ;;
    --rebuild)
      FORCE_REBUILD=1
      shift
      ;;
    -h|--help)
      print_usage
      exit 0
      ;;
    *)
      echo "Unknown option: $1" >&2
      print_usage
      exit 1
      ;;
  esac
done

if ! [[ "$PORT" =~ ^[0-9]+$ ]] || (( PORT < 1 || PORT > 65535 )); then
  echo "Error: Invalid port '$PORT'. Must be 1-65535." >&2
  exit 1
fi

if ! command -v node >/dev/null 2>&1; then
  echo "Error: Node.js is not installed. Please install Node.js 18+ first." >&2
  exit 1
fi

if ! command -v npm >/dev/null 2>&1; then
  echo "Error: npm is not installed." >&2
  exit 1
fi

NODE_MAJOR="$(node -p "process.versions.node.split('.')[0]")"
NODE_MINOR="$(node -p "process.versions.node.split('.')[1]")"
if (( NODE_MAJOR < 18 )); then
  echo "Error: Node.js 18+ is required (found $(node -v))." >&2
  exit 1
fi

if [[ ! -d "$SCRIPT_DIR/node_modules" ]]; then
  echo "[Chasers LAN] Installing dependencies..."
  npm install
fi

if [[ "$DEV_MODE" -eq 0 ]]; then
  if [[ "$FORCE_REBUILD" -eq 1 || ! -f "$SCRIPT_DIR/dist/index.html" ]]; then
    echo "[Chasers LAN] Building production bundle..."
    npm run build
  fi
fi

# Collect local LAN IPv4 addresses
mapfile -t LAN_IPS < <(
  node -e '
    const os = require("os");
    const nets = os.networkInterfaces();
    const out = new Set();
    for (const key of Object.keys(nets)) {
      for (const n of nets[key] || []) {
        if (n.family === "IPv4" && !n.internal) out.add(n.address);
      }
    }
    for (const ip of out) console.log(ip);
  ' 2>/dev/null || true
)

echo ""
echo "=========================================================="
echo "  CHASERS — LAN MULTIPLAYER SERVER"
echo "=========================================================="
echo "  Mode:   $([[ "$DEV_MODE" -eq 1 ]] && echo "Development (Vite)" || echo "Production (dist/)")"
echo "  Port:   $PORT"
echo "  Local:  http://localhost:$PORT"
if [[ ${#LAN_IPS[@]} -gt 0 ]]; then
  echo ""
  echo "  Share on Wi-Fi / LAN (open in any phone or PC browser):"
  for ip in "${LAN_IPS[@]}"; do
    echo "    -> http://$ip:$PORT"
  done
else
  echo "  LAN IP: Could not detect non-loopback IPv4 automatically."
fi
echo ""
echo "  In game: click 'LAN Party' -> 'Host LAN Room' or 'Join'"
echo "  Press Ctrl+C to stop the server."
echo "=========================================================="

# Helpful firewall check (non-blocking)
if command -v ufw >/dev/null 2>&1 && ufw status 2>/dev/null | grep -qi "Status: active"; then
  if ! ufw status 2>/dev/null | grep -qE "\b$PORT(/tcp)?\b"; then
    echo "[Hint] UFW firewall is active. If LAN devices cannot connect, run:"
    echo "       sudo ufw allow $PORT/tcp"
    echo ""
  fi
fi

export PORT
if [[ "$DEV_MODE" -eq 1 ]]; then
  export NODE_ENV=development
  exec npx tsx "$SCRIPT_DIR/server.ts"
else
  export NODE_ENV=production
  # Node >= 22.18 runs erasable TypeScript natively; older Node uses tsx
  if (( NODE_MAJOR > 22 )) || (( NODE_MAJOR == 22 && NODE_MINOR >= 18 )); then
    exec node "$SCRIPT_DIR/server.ts"
  elif (( NODE_MAJOR == 22 && NODE_MINOR >= 6 )); then
    exec node --experimental-strip-types "$SCRIPT_DIR/server.ts"
  else
    exec npx tsx "$SCRIPT_DIR/server.ts"
  fi
fi
