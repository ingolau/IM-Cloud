"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.broadcastEvent = exports.initWebSocketServer = void 0;
const ws_1 = require("ws");
let wss = null;
const initWebSocketServer = (server) => {
    wss = new ws_1.WebSocketServer({ server });
    wss.on("connection", (ws) => {
        console.log("Client connected via WebSocket");
        ws.on("message", (message) => {
            console.log("received: %s", message);
        });
        ws.send(JSON.stringify({ event: "connected", message: "Welcome to IM-Cloud Relay" }));
    });
};
exports.initWebSocketServer = initWebSocketServer;
const broadcastEvent = (event) => {
    if (!wss)
        return;
    wss.clients.forEach((client) => {
        if (client.readyState === 1) { // WebSocket.OPEN
            client.send(JSON.stringify(event));
        }
    });
};
exports.broadcastEvent = broadcastEvent;
//# sourceMappingURL=events.js.map