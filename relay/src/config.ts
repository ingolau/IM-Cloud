import path from "path";
import dotenv from "dotenv";

dotenv.config();

export const config = {
  port: process.env.PORT || 3001,
  solanaRpcUrl: process.env.SOLANA_RPC_URL || "http://127.0.0.1:8899",
  relayKeypairPath: process.env.RELAY_KEYPAIR_PATH || "",
  jwtSecret: process.env.JWT_SECRET || "im-cloud-dev-secret-change-in-prod",
  databasePath: process.env.DATABASE_PATH || path.join(process.cwd(), "data", "imcloud.db"),
};
