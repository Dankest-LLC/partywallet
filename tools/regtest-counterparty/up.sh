#!/usr/bin/env bash

set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
COMPOSE=(docker compose -f "$SCRIPT_DIR/docker-compose.yml")
NODE_BIN="$(command -v node)"
BITCOIN_RPC_PORT="${BITCOIN_RPC_PORT:-18443}"
COUNTERPARTY_API_PORT="${COUNTERPARTY_API_PORT:-24000}"
API_URL="http://127.0.0.1:${COUNTERPARTY_API_PORT}/v2/"
WALLET_NAME="partywallet-regtest"

for port_name in BITCOIN_RPC_PORT COUNTERPARTY_API_PORT; do
  port="${!port_name}"
  if [[ ! "$port" =~ ^[0-9]+$ ]] || (( 10#$port < 1 || 10#$port > 65535 )); then
    echo "up.sh: $port_name must be a valid TCP port" >&2
    exit 2
  fi
  if [[ "$port" == "24005" || "$port" == "28335" ]]; then
    echo "up.sh: $port_name cannot use Dogeparty port $port" >&2
    exit 2
  fi
done
export BITCOIN_RPC_PORT COUNTERPARTY_API_PORT

for command in docker curl; do
  if ! command -v "$command" >/dev/null 2>&1; then
    echo "up.sh: required command not found: $command" >&2
    exit 2
  fi
done

if [[ ! -x "$NODE_BIN" ]]; then
  echo "up.sh: Node 22 not found at $NODE_BIN" >&2
  exit 2
fi

LOCK_DIR="${TMPDIR:-/tmp}"
LOCK_DIR="${LOCK_DIR%/}/partywallet-regtest-counterparty.lock"
LOCK_WAIT_SECONDS="${REGTEST_LOCK_WAIT_SECONDS:-900}"
LOCK_OWNER_DIR="$LOCK_DIR/pid.$$"
lock_held=0

release_lock() {
  if [[ "$lock_held" -eq 1 ]]; then
    lock_held=0
    rmdir "$LOCK_OWNER_DIR" 2>/dev/null || true
    rmdir "$LOCK_DIR" 2>/dev/null || true
  fi
}

reclaim_stale_lock() {
  local owner
  local owner_pid
  for owner in "$LOCK_DIR"/pid.*; do
    [[ -d "$owner" ]] || continue
    owner_pid="${owner##*pid.}"
    if [[ "$owner_pid" =~ ^[0-9]+$ ]] && ! kill -0 "$owner_pid" 2>/dev/null; then
      rmdir "$owner" 2>/dev/null || true
      rmdir "$LOCK_DIR" 2>/dev/null || true
    fi
  done
}

acquire_lock() {
  local waited=0
  until mkdir "$LOCK_DIR" 2>/dev/null; do
    reclaim_stale_lock
    if mkdir "$LOCK_DIR" 2>/dev/null; then
      break
    fi
    if (( waited >= LOCK_WAIT_SECONDS )); then
      echo "up.sh: timed out after ${LOCK_WAIT_SECONDS}s waiting for the regtest stack lock at $LOCK_DIR" >&2
      exit 1
    fi
    sleep 1
    waited=$((waited + 1))
  done
  lock_held=1
  mkdir "$LOCK_OWNER_DIR"
}

trap release_lock EXIT
trap 'exit 130' INT
trap 'exit 143' TERM
acquire_lock

"${COMPOSE[@]}" up -d bitcoind

bitcoin_cli() {
  "${COMPOSE[@]}" exec -T bitcoind bitcoin-cli \
    -regtest \
    -rpcconnect=127.0.0.1 \
    -rpcport=18443 \
    -rpcuser=rpc \
    -rpcpassword=rpc \
    "$@"
}

wallet_cli() {
  bitcoin_cli -rpcwallet="$WALLET_NAME" "$@"
}

for attempt in $(seq 1 60); do
  if bitcoin_cli getblockchaininfo >/dev/null 2>&1; then
    break
  fi
  if [[ "$attempt" -eq 60 ]]; then
    echo "up.sh: bitcoind did not become ready" >&2
    exit 1
  fi
  sleep 1
done

wallets="$(bitcoin_cli listwallets)"
if ! printf '%s' "$wallets" | "$NODE_BIN" -e '
  let input = "";
  process.stdin.on("data", chunk => input += chunk);
  process.stdin.on("end", () => process.exit(JSON.parse(input).includes(process.argv[1]) ? 0 : 1));
' "$WALLET_NAME"; then
  wallet_dir="$(bitcoin_cli listwalletdir)"
  if printf '%s' "$wallet_dir" | "$NODE_BIN" -e '
    let input = "";
    process.stdin.on("data", chunk => input += chunk);
    process.stdin.on("end", () => {
      const wallets = JSON.parse(input).wallets ?? [];
      process.exit(wallets.some(wallet => wallet.name === process.argv[1]) ? 0 : 1);
    });
  ' "$WALLET_NAME"; then
    bitcoin_cli loadwallet "$WALLET_NAME" >/dev/null
  else
    bitcoin_cli createwallet "$WALLET_NAME" >/dev/null
  fi
fi

address_json="$(wallet_cli getaddressesbylabel "$WALLET_NAME" 2>/dev/null || printf '{}')"
test_address="$(printf '%s' "$address_json" | "$NODE_BIN" -e '
  let input = "";
  process.stdin.on("data", chunk => input += chunk);
  process.stdin.on("end", () => process.stdout.write(Object.keys(JSON.parse(input))[0] ?? ""));
')"
if [[ -z "$test_address" ]]; then
  test_address="$(wallet_cli getnewaddress "$WALLET_NAME" bech32)"
fi

block_count="$(bitcoin_cli getblockcount)"
if [[ "$block_count" -lt 101 ]]; then
  wallet_cli generatetoaddress "$((101 - block_count))" "$test_address" >/dev/null
fi

"${COMPOSE[@]}" up -d electrs

electrs_tip() {
  "${COMPOSE[@]}" exec -T electrs curl -fsS http://127.0.0.1:3002/blocks/tip/height 2>/dev/null || true
}

wait_for_electrs() {
  local attempt
  local target_height
  local tip
  target_height="$(bitcoin_cli getblockcount)"
  for attempt in $(seq 1 180); do
    tip="$(electrs_tip)"
    if [[ "$tip" =~ ^[0-9]+$ ]] && (( tip >= target_height )); then
      return 0
    fi
    sleep 1
  done
  echo "up.sh: Electrs did not reach regtest tip $target_height" >&2
  "${COMPOSE[@]}" logs --tail=100 electrs >&2
  return 1
}

wait_for_electrs

"${COMPOSE[@]}" up -d counterparty-core

counterparty_info() {
  curl -fsS "$API_URL"
}

REORG_ERROR_PATTERN="walked back past BLOCK_FIRST"

ledger_volumes() {
  local project="${COMPOSE_PROJECT_NAME:-$(basename "$SCRIPT_DIR" | tr '[:upper:]' '[:lower:]')}"
  docker volume ls -q \
    --filter "label=com.docker.compose.project=$project" \
    --filter "label=com.docker.compose.volume=counterparty-data"
}

reset_ledger() {
  local volume
  local volumes
  echo "up.sh: Counterparty ledger is out of step with bitcoind, reindexing" >&2
  "${COMPOSE[@]}" stop counterparty-core
  "${COMPOSE[@]}" rm -f counterparty-core
  volumes="$(ledger_volumes)"
  if [[ -z "$volumes" ]]; then
    echo "up.sh: counterparty-data volume not found, cannot reset the ledger" >&2
    return 1
  fi
  while IFS= read -r volume; do
    docker volume rm "$volume" >/dev/null
  done <<< "$volumes"
  "${COMPOSE[@]}" up -d counterparty-core
}

ledger_height() {
  counterparty_info 2>/dev/null | "$NODE_BIN" -e '
    let input = "";
    process.stdin.on("data", chunk => input += chunk);
    process.stdin.on("end", () => {
      try {
        const height = JSON.parse(input).result?.counterparty_height;
        if (Number.isInteger(height)) process.stdout.write(String(height));
      } catch {}
    });
  ' || true
}

ledger_block_hash() {
  curl -fsS "${API_URL}blocks/$1" 2>/dev/null | "$NODE_BIN" -e '
    let input = "";
    process.stdin.on("data", chunk => input += chunk);
    process.stdin.on("end", () => {
      try {
        const hash = JSON.parse(input).result?.block_hash;
        if (typeof hash === "string") process.stdout.write(hash);
      } catch {}
    });
  ' || true
}

# Exit 0 when the ledger agrees with bitcoind, 1 when it does not, 2 while it cannot be judged yet.
ledger_state() {
  local height
  local ledger_hash
  local logs
  local tip
  logs="$("${COMPOSE[@]}" logs --no-color --tail=200 counterparty-core 2>&1 || true)"
  if [[ "$logs" == *"$REORG_ERROR_PATTERN"* ]]; then
    return 1
  fi
  height="$(ledger_height)"
  if [[ -z "$height" ]]; then
    return 2
  fi
  if [[ "$height" -eq 0 ]]; then
    return 0
  fi
  tip="$(bitcoin_cli getblockcount)"
  if [[ "$height" -gt "$tip" ]]; then
    return 1
  fi
  ledger_hash="$(ledger_block_hash "$height")"
  if [[ -z "$ledger_hash" ]]; then
    return 2
  fi
  if [[ "$ledger_hash" != "$(bitcoin_cli getblockhash "$height")" ]]; then
    return 1
  fi
  return 0
}

reconcile_ledger() {
  local state
  local attempt
  for attempt in $(seq 1 180); do
    state=0
    ledger_state || state=$?
    if [[ "$state" -eq 0 ]]; then
      return 0
    fi
    if [[ "$state" -eq 1 ]]; then
      reset_ledger
      return 0
    fi
    sleep 1
  done
}

wait_for_counterparty() {
  local payload
  local target_height
  target_height="$(bitcoin_cli getblockcount)"
  for attempt in $(seq 1 180); do
    payload="$(counterparty_info 2>/dev/null || true)"
    if printf '%s' "$payload" | "$NODE_BIN" -e '
      let input = "";
      process.stdin.on("data", chunk => input += chunk);
      process.stdin.on("end", () => {
        try {
          const result = JSON.parse(input).result;
          const target = Number(process.argv[1]);
          process.exit(
            result?.network === "regtest" &&
            result?.server_ready === true &&
            Number.isInteger(result?.counterparty_height) &&
            result.counterparty_height >= target ? 0 : 1
          );
        } catch {
          process.exit(1);
        }
      });
    ' "$target_height"; then
      return 0
    fi
    sleep 1
  done
  echo "up.sh: Counterparty Core did not reach regtest tip $target_height" >&2
  "${COMPOSE[@]}" logs --tail=100 counterparty-core bitcoind >&2
  return 1
}

xcp_balance() {
  local payload
  payload="$(curl -fsS "${API_URL}addresses/${test_address}/balances/XCP" 2>/dev/null || printf '{"result":[]}')"
  printf '%s' "$payload" | "$NODE_BIN" -e '
    let input = "";
    process.stdin.on("data", chunk => input += chunk);
    process.stdin.on("end", () => {
      try {
        const body = JSON.parse(input);
        process.stdout.write(String(body.result?.[0]?.quantity ?? 0));
      } catch {
        process.stdout.write("0");
      }
    });
  '
}

reconcile_ledger
wait_for_counterparty
xcp_quantity="$(xcp_balance)"

if [[ "$xcp_quantity" -le 0 ]]; then
  compose_url="${API_URL}addresses/${test_address}/compose/burn?quantity=50000000&exact_fee=10000"
  burn_raw="$(curl -fsS "$compose_url" | "$NODE_BIN" -e '
    let input = "";
    process.stdin.on("data", chunk => input += chunk);
    process.stdin.on("end", () => {
      const body = JSON.parse(input);
      if (body.error || !body.result?.rawtransaction) {
        console.error(JSON.stringify(body.error ?? body));
        process.exit(1);
      }
      process.stdout.write(body.result.rawtransaction);
    });
  ')"
  burn_signed="$(wallet_cli signrawtransactionwithwallet "$burn_raw" | "$NODE_BIN" -e '
    let input = "";
    process.stdin.on("data", chunk => input += chunk);
    process.stdin.on("end", () => {
      const result = JSON.parse(input);
      if (result.complete !== true) process.exit(1);
      process.stdout.write(result.hex);
    });
  ')"
  burn_txid="$(wallet_cli sendrawtransaction "$burn_signed")"
  wallet_cli generatetoaddress 1 "$test_address" >/dev/null
  wait_for_electrs
  wait_for_counterparty

  for attempt in $(seq 1 60); do
    xcp_quantity="$(xcp_balance)"
    if [[ "$xcp_quantity" -gt 0 ]]; then
      break
    fi
    if [[ "$attempt" -eq 60 ]]; then
      echo "up.sh: burn $burn_txid did not credit XCP" >&2
      exit 1
    fi
    sleep 1
  done
fi

btc_balance="$(wallet_cli listunspent 1 9999999 "[\"$test_address\"]" | "$NODE_BIN" -e '
  let input = "";
  process.stdin.on("data", chunk => input += chunk);
  process.stdin.on("end", () => {
    const total = JSON.parse(input).reduce((sum, output) => sum + output.amount, 0);
    process.stdout.write(total.toFixed(8));
  });
')"

echo "Counterparty regtest ready"
echo "test address: $test_address"
echo "BTC funded: $btc_balance"
echo "XCP funded: $xcp_quantity"
echo "XCP mechanism: 0.5 BTC regtest burn"
