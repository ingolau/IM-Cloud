import { WebSocketServer, WebSocket } from "ws";

let wss: WebSocketServer | null = null;

export const initWebSocketServer = (server: any) => {
  wss = new WebSocketServer({ server });

  wss.on("connection", (ws: WebSocket) => {
    console.log("Client connected via WebSocket");

    ws.on("message", (message: string) => {
      console.log("received: %s", message);
    });

    ws.send(JSON.stringify({ event: "connected", message: "Welcome to IM-Cloud Relay" }));
  });
};

export const broadcastEvent = (event: any) => {
  if (!wss) return;
  wss.clients.forEach((client) => {
    if (client.readyState === 1) { // WebSocket.OPEN
      client.send(JSON.stringify(event));
    }
  });
};
