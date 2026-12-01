export function dogepartyRpcCredentials() {
  return {
    username: process.env.DOGEPARTY_RPC_USER ?? "rpc",
    password:
      process.env.DOGEPARTY_RPC_PASSWORD ?? process.env.DOGEPARTY_RPC_USER ?? "rpc",
  };
}

export function dogecoinRpcCredentials() {
  return {
    username: process.env.DOGECOIN_RPC_USER ?? "rpc",
    password:
      process.env.DOGECOIN_RPC_PASSWORD ?? process.env.DOGECOIN_RPC_USER ?? "rpc",
  };
}

export function dogepartyRpcUrls() {
  return (
    process.env.DOGEPARTY_RPC_URLS ??
    process.env.DOGEPARTY_RPC_URL ??
    "http://127.0.0.1:24005/rpc/"
  );
}

export function dogecoinRpcUrl() {
  return process.env.DOGECOIN_RPC_URL ?? "http://127.0.0.1:28335/";
}
