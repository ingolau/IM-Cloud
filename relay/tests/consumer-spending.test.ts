import request from "supertest";
import { app, server } from "../src/index";
import { db } from "../src/db";
import nacl from "tweetnacl";
import bs58 from "bs58";
import { Keypair } from "@solana/web3.js";
import crypto from "crypto";

beforeAll((done) => {
  server.listen(0, done);
});

afterAll((done) => {
  server.close(done);
});

describe("Consumer Spending Flow", () => {
  let consumerToken: string;
  let consumerUserId: string;
  let providerToken: string;
  let providerKeypair: Keypair;
  let providerPubkey: string;
  const BOUNTY = 2_000_000_000; // 2 IMC in lamports

  beforeAll(async () => {
    // Register a consumer via the auth endpoint (simulates dashboard user)
    const consumerRes = await request(server)
      .post("/api/v1/auth/register")
      .send({ email: `spend-consumer-${Date.now()}@test.com`, password: "testpass123", role: "consumer" });
    consumerToken = consumerRes.body.token;
    consumerUserId = consumerRes.body.user.id;

    // Register a provider
    const providerRes = await request(server)
      .post("/api/v1/auth/register")
      .send({ email: `spend-provider-${Date.now()}@test.com`, password: "testpass123", role: "provider" });
    providerToken = providerRes.body.token;

    // Set up provider keypair for signing claim/result
    providerKeypair = Keypair.generate();
    providerPubkey = providerKeypair.publicKey.toBase58();
  });

  it("should start with zero spending for a new consumer", async () => {
    const res = await request(server)
      .get("/api/v1/dashboard/consumer/spending")
      .set("Authorization", `Bearer ${consumerToken}`);

    expect(res.status).toBe(200);
    expect(res.body).toHaveProperty("daily");
    expect(res.body.daily).toHaveLength(0);
  });

  it("should start with zero totalSpent for a new consumer", async () => {
    const res = await request(server)
      .get("/api/v1/dashboard/stats")
      .set("Authorization", `Bearer ${consumerToken}`);

    expect(res.status).toBe(200);
    expect(res.body.totalSpent).toBe(0);
  });

  let taskId: string;

  it("should create a task as a dashboard consumer (uses userId as consumer_pubkey)", async () => {
    const res = await request(server)
      .post("/api/v1/consumer/tasks")
      .set("Authorization", `Bearer ${consumerToken}`)
      .send({
        model_id: "llama3-8b",
        prompt: "Test spending flow",
        bounty: BOUNTY,
      });

    expect(res.status).toBe(200);
    expect(res.body).toHaveProperty("task_id");
    taskId = res.body.task_id;

    // Verify the task was stored with the consumer's userId as consumer_pubkey
    const task = db.getTask(taskId);
    expect(task).toBeDefined();
    expect(task!.consumerPubkey).toBe(consumerUserId);
    expect(task!.bounty).toBe(BOUNTY);
  });

  it("should show spending after task creation (bounty committed at creation)", async () => {
    const res = await request(server)
      .get("/api/v1/dashboard/consumer/spending")
      .set("Authorization", `Bearer ${consumerToken}`);

    expect(res.status).toBe(200);
    expect(res.body.daily).toHaveLength(1);
    expect(res.body.daily[0].spent).toBe(BOUNTY);
  });

  it("should list the task in consumer tasks", async () => {
    const res = await request(server)
      .get("/api/v1/dashboard/consumer/tasks")
      .set("Authorization", `Bearer ${consumerToken}`);

    expect(res.status).toBe(200);
    expect(res.body).toHaveLength(1);
    expect(res.body[0].id).toBe(taskId);
    expect(res.body[0].bounty).toBe(BOUNTY);
    expect(res.body[0].status).toBe("Pending");
  });

  it("should claim the task as a provider", async () => {
    const message = "claim-task-" + taskId;
    const signatureBytes = nacl.sign.detached(
      new TextEncoder().encode(message),
      providerKeypair.secretKey
    );
    const signature = bs58.encode(signatureBytes);

    const res = await request(server)
      .post(`/api/v1/provider/tasks/${taskId}/claim`)
      .send({ provider_pubkey: providerPubkey, signature, message });

    expect(res.status).toBe(200);
    expect(res.body.status).toBe("Assigned");
  });

  it("should complete the task as a provider", async () => {
    const result_data = "Inference result for spending test";
    const proof = "zk-proof-spending-test";
    const dataHash = crypto.createHash("sha256").update(result_data).digest("hex");
    const message = `submit-result-${taskId}-${dataHash}-${proof}`;
    const signatureBytes = nacl.sign.detached(
      new TextEncoder().encode(message),
      providerKeypair.secretKey
    );
    const signature = bs58.encode(signatureBytes);

    const res = await request(server)
      .post(`/api/v1/provider/tasks/${taskId}/result`)
      .send({ provider_pubkey: providerPubkey, result_data, proof, signature, message });

    expect(res.status).toBe(200);

    // Verify task is completed in db
    const task = db.getTask(taskId);
    expect(task!.status).toBe("Completed");
    expect(task!.completedAt).toBeDefined();
  });

  it("should still show spending after task completion", async () => {
    const res = await request(server)
      .get("/api/v1/dashboard/consumer/spending")
      .set("Authorization", `Bearer ${consumerToken}`);

    expect(res.status).toBe(200);
    expect(res.body.daily).toHaveLength(1);
    expect(res.body.daily[0].spent).toBe(BOUNTY);
  });

  it("should update totalSpent on the consumer user after task completion", async () => {
    const res = await request(server)
      .get("/api/v1/dashboard/stats")
      .set("Authorization", `Bearer ${consumerToken}`);

    expect(res.status).toBe(200);
    expect(res.body.totalSpent).toBe(BOUNTY);
  });

  it("should accumulate spending across multiple tasks", async () => {
    // Create a second task
    const secondBounty = 1_500_000_000;
    const res = await request(server)
      .post("/api/v1/consumer/tasks")
      .set("Authorization", `Bearer ${consumerToken}`)
      .send({
        model_id: "llama3-8b",
        prompt: "Second spending task",
        bounty: secondBounty,
      });

    expect(res.status).toBe(200);

    // Check spending now includes both tasks
    const spendRes = await request(server)
      .get("/api/v1/dashboard/consumer/spending")
      .set("Authorization", `Bearer ${consumerToken}`);

    expect(spendRes.status).toBe(200);
    // Both tasks created same day, so daily should sum them
    const totalDaily = spendRes.body.daily.reduce((sum: number, d: any) => sum + d.spent, 0);
    expect(totalDaily).toBe(BOUNTY + secondBounty);
  });

  it("should not count Failed tasks in spending", async () => {
    // Create a task and then fail it
    const failBounty = 999_000_000;
    const res = await request(server)
      .post("/api/v1/consumer/tasks")
      .set("Authorization", `Bearer ${consumerToken}`)
      .send({
        model_id: "llama3-8b",
        prompt: "Task that will fail",
        bounty: failBounty,
      });

    const failTaskId = res.body.task_id;

    // Mark it as Failed
    db.updateTask(failTaskId, { status: "Failed" });

    const spendRes = await request(server)
      .get("/api/v1/dashboard/consumer/spending")
      .set("Authorization", `Bearer ${consumerToken}`);

    expect(spendRes.status).toBe(200);
    // The failed task bounty should NOT be included
    const totalDaily = spendRes.body.daily.reduce((sum: number, d: any) => sum + d.spent, 0);
    // Should be BOUNTY + secondBounty (from previous test), NOT including failBounty
    expect(totalDaily).toBe(BOUNTY + 1_500_000_000);
  });
});
