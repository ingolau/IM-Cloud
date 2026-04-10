"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.config = void 0;
const dotenv_1 = __importDefault(require("dotenv"));
dotenv_1.default.config();
exports.config = {
    port: process.env.PORT || 3001,
    solanaRpcUrl: process.env.SOLANA_RPC_URL || "http://127.0.0.1:8899",
    relayKeypairPath: process.env.RELAY_KEYPAIR_PATH || "",
};
//# sourceMappingURL=config.js.map