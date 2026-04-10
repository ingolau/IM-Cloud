import request from "supertest";
import { app, server } from "../src/index";
import { db } from "../src/db";

beforeAll((done) => {
  server.listen(0, done);
});

afterAll((done) => {
  server.close(done);
});

describe("Consumer API Endpoints", () => {
  let createdTaskId: string;

  it("POST /api/v1/consumer/tasks should create a new task", async () => {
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

    expect(res.status).toBe(200);
    expect(res.body).toHaveProperty("task_id");
    expect(res.body).toHaveProperty("tx_payload");

    createdTaskId = res.body.task_id;
  });

  it("POST /api/v1/consumer/tasks should fail when missing required fields", async () => {
    const payload = {
      consumer_pubkey: "11111111111111111111111111111111",
      // missing model_id and bounty
    };

    const res = await request(server)
      .post("/api/v1/consumer/tasks")
      .send(payload);

    expect(res.status).toBe(400);
    expect(res.body).toHaveProperty("error", "Missing required fields");
  });

  it("GET /api/v1/consumer/tasks/:task_id should return the created task", async () => {
    expect(createdTaskId).toBeDefined();

    const res = await request(server).get(`/api/v1/consumer/tasks/${createdTaskId}`);

    expect(res.status).toBe(200);
    expect(res.body).toHaveProperty("id", createdTaskId);
    expect(res.body).toHaveProperty("status", "Pending");
    expect(res.body).toHaveProperty("bounty", 1000);
  });

  it("GET /api/v1/consumer/tasks/:task_id should fail for a non-existent task", async () => {
    const res = await request(server).get("/api/v1/consumer/tasks/invalid-task-id");

    expect(res.status).toBe(404);
    expect(res.body).toHaveProperty("error", "Task not found");
  });
});
