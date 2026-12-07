#!/usr/bin/env bash

set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
REPO_ROOT="$(cd "$SCRIPT_DIR/../.." && pwd)"
COMPOSE=(docker compose -f "$SCRIPT_DIR/docker-compose.yml")
NODE_BIN="$(command -v node)"
DOGEPARTY_SOURCE="${DOGEPARTY_LIB_SOURCE:-$REPO_ROOT/../Dogeparty/dogeparty-lib}"
ADDRINDEXRS_SOURCE="${ADDRINDEXRS_SOURCE:-$REPO_ROOT/../Dogeparty/addrindexrs-dc}"
DOGEPARTY_REF="${DOGEPARTY_REF:-3db4a08b12e46e4c523d89340619f18b01a255ec}"

for command in docker git curl; do
  if ! command -v "$command" >/dev/null 2>&1; then
    echo "up.sh: required command not found: $command" >&2
    exit 2
  fi
done

if [[ ! -x "$NODE_BIN" ]]; then
  echo "up.sh: Node 22 not found at $NODE_BIN" >&2
  exit 2
fi
if [[ ! -d "$DOGEPARTY_SOURCE" ]]; then
  echo "up.sh: dogeparty-lib source not found at $DOGEPARTY_SOURCE" >&2
  exit 2
fi
if ! git -C "$DOGEPARTY_SOURCE" cat-file -e "$DOGEPARTY_REF^{commit}"; then
  echo "up.sh: dogeparty-lib ref $DOGEPARTY_REF was not found; fetch dogeparty-lib master" >&2
  exit 2
fi
DOGEPARTY_COMMIT="$(git -C "$DOGEPARTY_SOURCE" show -s --format=%H "$DOGEPARTY_REF^{commit}")"
if [[ ! -d "$ADDRINDEXRS_SOURCE" ]]; then
  echo "up.sh: addrindexrs-dc source not found at $ADDRINDEXRS_SOURCE" >&2
  exit 2
fi

build_dir="$(mktemp -d "${TMPDIR:-/tmp}/partywallet-dogeparty.XXXXXX")"
cleanup() {
  rm -rf "$build_dir"
}
trap cleanup EXIT

case "$(docker version --format '{{.Server.Arch}}')" in
  amd64 | x86_64) docker_arch="amd64" ;;
  arm64 | aarch64) docker_arch="arm64" ;;
  *)
    echo "up.sh: unsupported Docker architecture" >&2
    exit 2
    ;;
esac

echo "Building dogeparty-lib commit $DOGEPARTY_COMMIT"
git -C "$DOGEPARTY_SOURCE" archive "$DOGEPARTY_COMMIT" | tar -x -C "$build_dir"
docker build \
  --pull \
  --label "org.partywallet.dogeparty-ref=$DOGEPARTY_COMMIT" \
  --tag partywallet-dogeparty-upstream:9.62.1 \
  --build-arg CLI_BRANCH=master \
  "$build_dir"
docker build \
  --label "org.partywallet.dogeparty-ref=$DOGEPARTY_COMMIT" \
  --tag partywallet-dogeparty-regtest:9.62.1 \
  --file "$SCRIPT_DIR/Dockerfile.dogeparty" \
  "$SCRIPT_DIR"
docker build \
  --pull \
  --build-arg TARGETARCH="$docker_arch" \
  --tag partywallet-dogecoind-regtest:1.14.9 \
  --file "$SCRIPT_DIR/Dockerfile.dogecoind" \
  "$SCRIPT_DIR"
docker build \
  --pull \
  --tag partywallet-addrindexrs-regtest:0.4.0 \
  --file "$SCRIPT_DIR/Dockerfile.addrindexrs" \
  "$ADDRINDEXRS_SOURCE"

"${COMPOSE[@]}" up -d dogecoind

doge_cli() {
  "${COMPOSE[@]}" exec -T dogecoind dogecoin-cli \
    -regtest \
    -datadir=/data \
    -rpcconnect=127.0.0.1 \
    -rpcport=28335 \
    -rpcuser=rpc \
    -rpcpassword=rpc \
    "$@"
}

for attempt in $(seq 1 60); do
  if doge_cli getblockchaininfo >/dev/null 2>&1; then
    break
  fi
  if [[ "$attempt" -eq 60 ]]; then
    echo "up.sh: dogecoind did not become ready" >&2
    exit 1
  fi
  sleep 1
done

address_json="$(doge_cli getaddressesbyaccount partywallet-regtest)"
test_address="$(printf '%s' "$address_json" | "$NODE_BIN" -e '
  let input = "";
  process.stdin.on("data", chunk => input += chunk);
  process.stdin.on("end", () => process.stdout.write(JSON.parse(input)[0] ?? ""));
')"
if [[ -z "$test_address" ]]; then
  test_address="$(doge_cli getnewaddress partywallet-regtest)"
fi

block_count="$(doge_cli getblockcount)"
if [[ "$block_count" -lt 101 ]]; then
  doge_cli generatetoaddress "$((101 - block_count))" "$test_address" >/dev/null
fi

"${COMPOSE[@]}" up -d addrindexrs dogeparty

rpc_call() {
  local method="$1"
  local params="$2"
  curl -fsS \
    --user rpc:rpc \
    --header 'content-type: application/json' \
    --data "{\"jsonrpc\":\"2.0\",\"id\":\"partywallet-up\",\"method\":\"$method\",\"params\":$params}" \
    http://127.0.0.1:24005/rpc/
}

wait_for_regtest() {
  local payload
  for attempt in $(seq 1 120); do
    payload="$(rpc_call get_running_info '{}' 2>/dev/null || true)"
    if printf '%s' "$payload" | "$NODE_BIN" -e '
      let input = "";
      process.stdin.on("data", chunk => input += chunk);
      process.stdin.on("end", () => {
        try {
          const body = JSON.parse(input);
          process.exit(body.result?.running_regtest === true && body.result?.server_ready === true ? 0 : 1);
        } catch { process.exit(1); }
      });
    '; then
      return 0
    fi
    sleep 1
  done
  echo "up.sh: dogeparty-lib did not become ready" >&2
  "${COMPOSE[@]}" logs --tail=80 dogeparty addrindexrs >&2
  return 1
}

wait_for_regtest

xdp_balance() {
  rpc_call get_balances '{"filters":{"field":"asset","op":"==","value":"XDP"}}' | "$NODE_BIN" -e '
    let input = "";
    process.stdin.on("data", chunk => input += chunk);
    process.stdin.on("end", () => {
      const balance = JSON.parse(input).result?.[0];
      process.stdout.write(balance ? `${balance.address} ${balance.quantity}` : "none 0");
    });
  '
}

core_address() {
  "$NODE_BIN" -e '
    const { createHash } = require("node:crypto");
    const alphabet = "123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz";
    let value = 0n;
    for (const character of process.argv[1]) {
      value = value * 58n + BigInt(alphabet.indexOf(character));
    }
    let hex = value.toString(16);
    if (hex.length % 2) hex = `0${hex}`;
    const decoded = Buffer.from(hex, "hex");
    const payload = Buffer.concat([Buffer.from([0x6f]), decoded.subarray(1, -4)]);
    const firstHash = createHash("sha256").update(payload).digest();
    const checksum = createHash("sha256").update(firstHash).digest().subarray(0, 4);
    const encoded = Buffer.concat([payload, checksum]);
    value = BigInt(`0x${encoded.toString("hex")}`);
    let address = "";
    while (value) {
      address = alphabet[Number(value % 58n)] + address;
      value /= 58n;
    }
    process.stdout.write(address);
  ' "$1"
}

read -r xdp_address xdp_quantity <<< "$(xdp_balance)"

if [[ "$xdp_quantity" -le 0 ]]; then
  burn_utxos="$(doge_cli listunspent 1 9999999 "[\"$test_address\"]")"
  read -r burn_input burn_vout burn_change <<< "$(printf '%s' "$burn_utxos" | "$NODE_BIN" -e '
    let input = "";
    process.stdin.on("data", chunk => input += chunk);
    process.stdin.on("end", () => {
      const output = JSON.parse(input).find(candidate => candidate.spendable && candidate.amount > 1.01);
      if (!output) process.exit(1);
      process.stdout.write(`${output.txid} ${output.vout} ${(output.amount - 1.01).toFixed(8)}`);
    });
  ')"
  burn_raw="$(doge_cli createrawtransaction \
    "[{\"txid\":\"$burn_input\",\"vout\":$burn_vout}]" \
    "{\"mq8UgbzHUd3DL6gnv8JKziRPhxT5UsoASR\":1,\"$test_address\":$burn_change}")"
  burn_signed="$(doge_cli signrawtransaction "$burn_raw" | "$NODE_BIN" -e '
    let input = "";
    process.stdin.on("data", chunk => input += chunk);
    process.stdin.on("end", () => process.stdout.write(JSON.parse(input).hex));
  ')"
  burn_txid="$(doge_cli sendrawtransaction "$burn_signed")"
  doge_cli generatetoaddress 1 "$test_address" >/dev/null
  wait_for_regtest

  for attempt in $(seq 1 60); do
    read -r xdp_address xdp_quantity <<< "$(xdp_balance)"
    if [[ "$xdp_quantity" -gt 0 ]]; then
      break
    fi
    if [[ "$attempt" -eq 60 ]]; then
      echo "up.sh: burn $burn_txid did not credit XDP" >&2
      exit 1
    fi
    sleep 1
  done
fi

test_address="$(core_address "$xdp_address")"
doge_unspent="$(doge_cli listunspent 1 9999999 "[\"$test_address\"]")"
doge_balance="$(printf '%s' "$doge_unspent" | "$NODE_BIN" -e '
  let input = "";
  process.stdin.on("data", chunk => input += chunk);
  process.stdin.on("end", () => {
    const total = JSON.parse(input).reduce((sum, output) => sum + output.amount, 0);
    process.stdout.write(total.toFixed(8));
  });
')"
if "$NODE_BIN" -e 'process.exit(Number(process.argv[1]) >= 1 ? 0 : 1)' "$doge_balance"; then
  :
else
  doge_cli sendtoaddress "$test_address" 10 >/dev/null
  doge_cli generatetoaddress 1 "$test_address" >/dev/null
  wait_for_regtest
  doge_balance="$(doge_cli listunspent 1 9999999 "[\"$test_address\"]" | "$NODE_BIN" -e '
    let input = "";
    process.stdin.on("data", chunk => input += chunk);
    process.stdin.on("end", () => {
      const total = JSON.parse(input).reduce((sum, output) => sum + output.amount, 0);
      process.stdout.write(total.toFixed(8));
    });
  ')"
fi

echo "Dogeparty regtest ready"
echo "test address: $test_address (Dogeparty alias: $xdp_address)"
echo "DOGE funded: $doge_balance"
echo "XDP funded: $xdp_quantity"
echo "XDP mechanism: regtest burn via Core address mq8UgbzHUd3DL6gnv8JKziRPhxT5UsoASR"
