import express from "express";
import cors from "cors";
import http from "http";
import { config } from "./config";
import consumerRoutes from "./routes/consumer";
import providerRoutes from "./routes/provider";
import authRoutes from "./routes/auth";
import dashboardRoutes from "./routes/dashboard";
import { initWebSocketServer } from "./events";
import { indexer } from "./services/indexer";

const app = express();
const server = http.createServer(app);

initWebSocketServer(server);
indexer.start();

app.use(cors());
app.use(express.json());
app.use(express.static('public'));

app.use("/api/v1/consumer", consumerRoutes);
app.use("/api/v1/provider", providerRoutes);
app.use("/api/v1/auth", authRoutes);
app.use("/api/v1/dashboard", dashboardRoutes);

app.get("/health", (req, res) => {
  res.json({ status: "ok" });
});

export { app, server };

// Do not start server if imported for testing
if (process.env.NODE_ENV !== "test" && process.env.NODE_ENV !== "testing") {
  server.listen(config.port, () => {
    console.log(`Relay API server listening on port ${config.port} (ENV: ${process.env.NODE_ENV})`);
  });
}
