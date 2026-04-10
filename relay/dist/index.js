"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = __importDefault(require("express"));
const cors_1 = __importDefault(require("cors"));
const http_1 = __importDefault(require("http"));
const config_1 = require("./config");
const consumer_1 = __importDefault(require("./routes/consumer"));
const provider_1 = __importDefault(require("./routes/provider"));
const events_1 = require("./events");
const indexer_1 = require("./services/indexer");
const app = (0, express_1.default)();
const server = http_1.default.createServer(app);
(0, events_1.initWebSocketServer)(server);
indexer_1.indexer.start();
app.use((0, cors_1.default)());
app.use(express_1.default.json());
app.use("/api/v1/consumer", consumer_1.default);
app.use("/api/v1/provider", provider_1.default);
app.get("/health", (req, res) => {
    res.json({ status: "ok" });
});
server.listen(config_1.config.port, () => {
    console.log(`Relay API server listening on port ${config_1.config.port}`);
});
