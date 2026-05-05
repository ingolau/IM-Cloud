import express, { Request, Response } from "express";
import cors from "cors";
import http from "http";
import { config } from "./config";
import consumerRoutes from "./routes/consumer";
import providerRoutes from "./routes/provider";
import authRoutes from "./routes/auth";
import dashboardRoutes from "./routes/dashboard";
import { initWebSocketServer } from "./events";
import { indexer } from "./services/indexer";
import { db } from "./db";

const app = express();
const server = http.createServer(app);

initWebSocketServer(server);
indexer.start();

// Sweep stale provider nodes every 15 seconds
setInterval(() => {
  const swept = db.sweepStaleNodes();
  if (swept > 0) console.log(`Swept ${swept} stale node(s) offline`);
  const tasks = db.sweepStaleTasks();
  if (tasks > 0) console.log(`Reset ${tasks} stale task(s) back to Pending`);
}, 15_000);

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

// SPA fallback: serve index.html for any non-API route (dashboard client-side routing)
app.get("/{*splat}", (req: Request, res: Response) => {
  const splat = req.params.splat;
  const pathStr = Array.isArray(splat) ? splat.join("/") : (splat || "");
  if (pathStr.startsWith("api/")) {
    return res.status(404).json({ error: "Not found" });
  }
  res.sendFile("index.html", { root: "public" }, (err) => {
    if (err) {
      res.status(404).json({ error: "Not found" });
    }
  });
});

export { app, server };

// Do not start server if imported for testing
if (process.env.NODE_ENV !== "test" && process.env.NODE_ENV !== "testing") {
  server.listen(config.port, () => {
    console.log(`Relay API server listening on port ${config.port} (ENV: ${process.env.NODE_ENV})`);
  });
}
