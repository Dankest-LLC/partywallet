export const dogepartyRpcUrl = process.env.DOGEPARTY_RPC_URL
  ?? "http://127.0.0.1:24005/rpc/";
export const dogepartyRpcUsername = process.env.DOGEPARTY_RPC_USER ?? "rpc";
export const dogepartyRpcPassword = process.env.DOGEPARTY_RPC_PASSWORD
  ?? dogepartyRpcUsername;
