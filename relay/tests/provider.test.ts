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

describe("Provider API Endpoints", () => {
  const providerKeypair = Keypair.generate();
  const providerPubkey = providerKeypair.publicKey.toBase58();
  let createdTaskId: string;

  beforeAll(async () => {
    // We need a pending task in the db to test provider endpoints
    const payload = {
      consumer_pubkey: "11111111111111111111111111111111",
      model_id: "llama3-8b",
      prompt: "Hello world",
      parameters: { temperature: 0.7 },
      bounty: 1000,
    };

    const res = await request(server)
      .post("/api/v1/consumer/tasks")
      .send(payload);

    createdTaskId = res.body.task_id;
  });

  it("GET /api/v1/provider/tasks/pending should list pending tasks", async () => {
    const res = await request(server).get("/api/v1/provider/tasks/pending");
    expect(res.status).toBe(200);
    expect(res.body).toBeInstanceOf(Array);
    
    const task = res.body.find((t: any) => t.task_id === createdTaskId);
    expect(task).toBeDefined();
    expect(task.bounty).toBe(1000);
  });

  it("GET /api/v1/provider/tasks/pending?min_bounty=1500 should filter tasks by bounty", async () => {
    const res = await request(server).get("/api/v1/provider/tasks/pending?min_bounty=1500");
    expect(res.status).toBe(200);
    expect(res.body).toBeInstanceOf(Array);
    
    const task = res.body.find((t: any) => t.task_id === createdTaskId);
    expect(task).toBeUndefined();
  });

  it("POST /api/v1/provider/tasks/:task_id/claim should fail with missing fields", async () => {
    const res = await request(server)
      .post(`/api/v1/provider/tasks/${createdTaskId}/claim`)
      .send({});
    expect(res.status).toBe(400);
    expect(res.body).toHaveProperty("error", "Missing authentication fields");
  });

  it("POST /api/v1/provider/tasks/:task_id/claim should fail with invalid message", async () => {
    const payload = {
      provider_pubkey: providerPubkey,
      signature: "mock-signature",
      message: "wrong-message",
    };
    const res = await request(server)
      .post(`/api/v1/provider/tasks/${createdTaskId}/claim`)
      .send(payload);
    expect(res.status).toBe(401);
    expect(res.body).toHaveProperty("error", "Invalid signature message");
  });

  it("POST /api/v1/provider/tasks/:task_id/claim should fail for non-existent task", async () => {
    const payload = {
      provider_pubkey: providerPubkey,
      signature: "mock-signature",
      message: "claim-task-nonexistent",
    };
    const res = await request(server)
      .post(`/api/v1/provider/tasks/nonexistent/claim`)
      .send(payload);
    expect(res.status).toBe(404);
    expect(res.body).toHaveProperty("error", "Task not found");
  });

  it("POST /api/v1/provider/tasks/:task_id/claim should fail if task is already assigned", async () => {
    const payloadConsumer = {
      consumer_pubkey: "11111111111111111111111111111111",
      model_id: "llama3-8b",
      prompt: "Test already assigned",
      bounty: 500,
    };
    const resConsumer = await request(server).post("/api/v1/consumer/tasks").send(payloadConsumer);
    const newTaskId = resConsumer.body.task_id;

    // Manually set status to Assigned
    db.updateTask(newTaskId, { status: "Assigned" });

    const message = "claim-task-" + newTaskId;
    const signatureBytes = nacl.sign.detached(
      new TextEncoder().encode(message),
      providerKeypair.secretKey
    );
    const signature = bs58.encode(signatureBytes);

    const payload = {
      provider_pubkey: providerPubkey,
      signature,
      message,
    };

    const res = await request(server)
      .post(`/api/v1/provider/tasks/${newTaskId}/claim`)
      .send(payload);

    expect(res.status).toBe(400);
    expect(res.body).toHaveProperty("error", "Task is not available");
  });

  it("POST /api/v1/provider/tasks/:task_id/claim should claim the task with valid signature", async () => {
    const message = "claim-task-" + createdTaskId;
    const signatureBytes = nacl.sign.detached(
      new TextEncoder().encode(message),
      providerKeypair.secretKey
    );
    const signature = bs58.encode(signatureBytes);

    const payload = {
      provider_pubkey: providerPubkey,
      signature,
      message,
    };

    const res = await request(server)
      .post(`/api/v1/provider/tasks/${createdTaskId}/claim`)
      .send(payload);

    expect(res.status).toBe(200);
    expect(res.body).toHaveProperty("status", "Assigned");

    // Check task status in db
    const task = db.getTask(createdTaskId);
    expect(task?.status).toBe("Assigned");
    expect(task?.providerPubkey).toBe(providerPubkey);
  });

  it("POST /api/v1/provider/tasks/:task_id/claim should fail with invalid signature", async () => {
    // Create another task to fail claim
    const payloadConsumer = {
      consumer_pubkey: "11111111111111111111111111111111",
      model_id: "llama3-8b",
      prompt: "Fail me",
      bounty: 500,
    };
    const resConsumer = await request(server).post("/api/v1/consumer/tasks").send(payloadConsumer);
    const newTaskId = resConsumer.body.task_id;

    const message = "claim-task-" + newTaskId;
    // Sign with WRONG key
    const wrongKeypair = Keypair.generate();
    const signatureBytes = nacl.sign.detached(
      new TextEncoder().encode(message),
      wrongKeypair.secretKey
    );
    const signature = bs58.encode(signatureBytes);

    const payload = {
      provider_pubkey: providerPubkey, // using correct pubkey but wrong signature
      signature,
      message,
    };

    const res = await request(server)
      .post(`/api/v1/provider/tasks/${newTaskId}/claim`)
      .send(payload);

    expect(res.status).toBe(401);
    expect(res.body).toHaveProperty("error", "Invalid provider signature");
  });

  it("POST /api/v1/provider/tasks/:task_id/result should fail with missing fields", async () => {
    const res = await request(server)
      .post(`/api/v1/provider/tasks/${createdTaskId}/result`)
      .send({});
    expect(res.status).toBe(400);
    expect(res.body).toHaveProperty("error", "Missing required fields");
  });

  it("POST /api/v1/provider/tasks/:task_id/result should fail for non-existent task", async () => {
    const result_data = "Result";
    const proof = "Proof";
    const dataHash = crypto.createHash("sha256").update(result_data).digest("hex");
    const message = `submit-result-nonexistent-${dataHash}-${proof}`;
    const signatureBytes = nacl.sign.detached(
      new TextEncoder().encode(message),
      providerKeypair.secretKey
    );
    const signature = bs58.encode(signatureBytes);

    const payload = {
      provider_pubkey: providerPubkey,
      result_data,
      proof,
      signature,
      message,
    };
    const res = await request(server)
      .post(`/api/v1/provider/tasks/nonexistent/result`)
      .send(payload);
    expect(res.status).toBe(404);
    expect(res.body).toHaveProperty("error", "Task not found");
  });

  it("POST /api/v1/provider/tasks/:task_id/result should fail if task is not assigned", async () => {
    const payloadConsumer = {
      consumer_pubkey: "11111111111111111111111111111111",
      model_id: "llama3-8b",
      prompt: "Test not assigned",
      bounty: 500,
    };
    const resConsumer = await request(server).post("/api/v1/consumer/tasks").send(payloadConsumer);
    const newTaskId = resConsumer.body.task_id;

    const result_data = "Result";
    const proof = "Proof";
    const dataHash = crypto.createHash("sha256").update(result_data).digest("hex");
    const message = `submit-result-${newTaskId}-${dataHash}-${proof}`;
    const signatureBytes = nacl.sign.detached(
      new TextEncoder().encode(message),
      providerKeypair.secretKey
    );
    const signature = bs58.encode(signatureBytes);

    const payload = {
      provider_pubkey: providerPubkey,
      result_data,
      proof,
      signature,
      message,
    };

    const res = await request(server)
      .post(`/api/v1/provider/tasks/${newTaskId}/result`)
      .send(payload);
    expect(res.status).toBe(400);
    expect(res.body).toHaveProperty("error", "Task is not assigned");
  });

  it("POST /api/v1/provider/tasks/:task_id/result should submit the task result", async () => {
    // Task is already assigned to providerPubkey
    const result_data = "Inference response text";
    const proof = "zk-proof-mock-data";
    const dataHash = crypto.createHash("sha256").update(result_data).digest("hex");
    const message = `submit-result-${createdTaskId}-${dataHash}-${proof}`;
    const signatureBytes = nacl.sign.detached(
      new TextEncoder().encode(message),
      providerKeypair.secretKey
    );
    const signature = bs58.encode(signatureBytes);

    const payload = {
      provider_pubkey: providerPubkey,
      result_data,
      proof,
      signature,
      message,
    };

    const res = await request(server)
      .post(`/api/v1/provider/tasks/${createdTaskId}/result`)
      .send(payload);

    expect(res.status).toBe(200);
    expect(res.body).toHaveProperty("tx_payload");
    expect(res.body).toHaveProperty("result_uri");

    // Check task status in db
    const task = db.getTask(createdTaskId);
    expect(task?.status).toBe("Completed");
    expect(task?.resultUri).toBeDefined();
    expect(task?.proof).toBe("zk-proof-mock-data");
  });

  it("POST /api/v1/provider/tasks/:task_id/result should fail if assigned to someone else", async () => {
    // Create and assign a new task
    const resConsumer = await request(server).post("/api/v1/consumer/tasks").send({
      consumer_pubkey: "11111111111111111111111111111111",
      model_id: "llama3-8b",
      prompt: "Wrong provider test",
      bounty: 500,
    });
    const newTaskId = resConsumer.body.task_id;

    // Manually assign to correct provider
    db.updateTask(newTaskId, { status: "Assigned", providerPubkey: providerPubkey });

    const wrongProviderKeypair = Keypair.generate();
    const wrongProviderPubkey = wrongProviderKeypair.publicKey.toBase58();

    const result_data = "Inference response text";
    const proof = "zk-proof-mock-data";
    const dataHash = crypto.createHash("sha256").update(result_data).digest("hex");
    const message = `submit-result-${newTaskId}-${dataHash}-${proof}`;
    const signatureBytes = nacl.sign.detached(
      new TextEncoder().encode(message),
      wrongProviderKeypair.secretKey
    );
    const signature = bs58.encode(signatureBytes);

    const payload = {
      provider_pubkey: wrongProviderPubkey,
      result_data,
      proof,
      signature,
      message,
    };

    const res = await request(server)
      .post(`/api/v1/provider/tasks/${newTaskId}/result`)
      .send(payload);

    expect(res.status).toBe(403);
    expect(res.body).toHaveProperty("error", "Task assigned to a different provider");
  });

  it("POST /api/v1/provider/tasks/:task_id/result should fail with invalid signature", async () => {
    // Create and assign a new task
    const resConsumer = await request(server).post("/api/v1/consumer/tasks").send({
      consumer_pubkey: "11111111111111111111111111111111",
      model_id: "llama3-8b",
      prompt: "Invalid signature test",
      bounty: 500,
    });
    const newTaskId = resConsumer.body.task_id;

    db.updateTask(newTaskId, { status: "Assigned", providerPubkey: providerPubkey });

    const result_data = "Inference response text";
    const proof = "zk-proof-mock-data";
    const dataHash = crypto.createHash("sha256").update(result_data).digest("hex");
    const message = `submit-result-${newTaskId}-${dataHash}-${proof}`;
    // Sign with wrong keypair
    const wrongKeypair = Keypair.generate();
    const signatureBytes = nacl.sign.detached(
      new TextEncoder().encode(message),
      wrongKeypair.secretKey
    );
    const signature = bs58.encode(signatureBytes);

    const payload = {
      provider_pubkey: providerPubkey,
      result_data,
      proof,
      signature,
      message,
    };

    const res = await request(server)
      .post(`/api/v1/provider/tasks/${newTaskId}/result`)
      .send(payload);

    expect(res.status).toBe(401);
    expect(res.body).toHaveProperty("error", "Invalid provider signature");
  });

  it("POST /api/v1/provider/tasks/:task_id/result should fail with invalid message", async () => {
    // Create and assign a new task
    const resConsumer = await request(server).post("/api/v1/consumer/tasks").send({
      consumer_pubkey: "11111111111111111111111111111111",
      model_id: "llama3-8b",
      prompt: "Invalid message test",
      bounty: 500,
    });
    const newTaskId = resConsumer.body.task_id;

    db.updateTask(newTaskId, { status: "Assigned", providerPubkey: providerPubkey });

    const result_data = "Inference response text";
    const proof = "zk-proof-mock-data";
    const dataHash = crypto.createHash("sha256").update(result_data).digest("hex");
    const message = `wrong-message-${newTaskId}-${dataHash}-${proof}`;
    const signatureBytes = nacl.sign.detached(
      new TextEncoder().encode(message),
      providerKeypair.secretKey
    );
    const signature = bs58.encode(signatureBytes);

    const payload = {
      provider_pubkey: providerPubkey,
      result_data,
      proof,
      signature,
      message,
    };

    const res = await request(server)
      .post(`/api/v1/provider/tasks/${newTaskId}/result`)
      .send(payload);

    expect(res.status).toBe(401);
    expect(res.body).toHaveProperty("error", "Invalid signature message");
  });

  it("POST /api/v1/provider/tasks/:task_id/claim should fail with invalid pubkey", async () => {
    const resConsumer = await request(server).post("/api/v1/consumer/tasks").send({
      consumer_pubkey: "11111111111111111111111111111111",
      model_id: "llama3-8b",
      prompt: "Invalid pubkey test",
      bounty: 500,
    });
    const newTaskId = resConsumer.body.task_id;

    const payload = {
      provider_pubkey: "invalid_pubkey",
      signature: "signature",
      message: "claim-task-" + newTaskId,
    };
    const res = await request(server)
      .post(`/api/v1/provider/tasks/${newTaskId}/claim`)
      .send(payload);

    expect(res.status).toBe(400);
    expect(res.body).toHaveProperty("error", "Invalid provider_pubkey format");
  });

  it("POST /api/v1/provider/tasks/:task_id/result should fail with invalid pubkey", async () => {
    const resConsumer = await request(server).post("/api/v1/consumer/tasks").send({
      consumer_pubkey: "11111111111111111111111111111111",
      model_id: "llama3-8b",
      prompt: "Invalid pubkey test",
      bounty: 500,
    });
    const newTaskId = resConsumer.body.task_id;
    db.updateTask(newTaskId, { status: "Assigned", providerPubkey: "invalid_pubkey" });

    const result_data = "Result";
    const proof = "Proof";
    const dataHash = crypto.createHash("sha256").update(result_data).digest("hex");

    const payload = {
      provider_pubkey: "invalid_pubkey",
      result_data,
      proof,
      signature: "signature",
      message: `submit-result-${newTaskId}-${dataHash}-${proof}`,
    };
    const res = await request(server)
      .post(`/api/v1/provider/tasks/${newTaskId}/result`)
      .send(payload);

    expect(res.status).toBe(400);
    expect(res.body).toHaveProperty("error", "Invalid provider_pubkey format");
  });
});
