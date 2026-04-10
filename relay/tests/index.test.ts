import request from "supertest";
import { app, server } from "../src/index";

beforeAll((done) => {
  server.listen(0, done);
});

afterAll((done) => {
  server.close(done);
});

describe("Root API Endpoints", () => {
  it("GET /health should return status ok", async () => {
    const res = await request(server).get("/health");
    expect(res.status).toBe(200);
    expect(res.body).toHaveProperty("status", "ok");
  });

  it("should attempt to sync task from chain without crashing", async () => {
    const { indexer } = require("../src/services/indexer");
    const { PublicKey } = require("@solana/web3.js");
    
    // Mock the connection to avoid timeout
    indexer.connection.getAccountInfo = jest.fn().mockResolvedValue(null);

    const pubkey = new PublicKey("11111111111111111111111111111111");
    await indexer.syncTask(pubkey);
    expect(indexer.connection.getAccountInfo).toHaveBeenCalledWith(pubkey);
  });
});