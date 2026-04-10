import axios from "axios";
import { Keypair } from "@solana/web3.js";
import { IMCloudClient, TaskParams } from "./client";
import { storageClient } from "./storage";

jest.mock("axios");
const mockedAxios = axios as jest.Mocked<typeof axios>;

jest.mock("./storage", () => ({
  storageClient: {
    fetch: jest.fn(),
  },
}));

const mockedStorageClient = storageClient as jest.Mocked<typeof storageClient>;

describe("IMCloudClient", () => {
  const relayUrl = "http://localhost:3000";
  const mockWallet = Keypair.generate();
  
  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe("Initialization", () => {
    it("should initialize correctly with options", () => {
      const client = new IMCloudClient({ relayUrl, wallet: mockWallet });
      expect(client).toBeDefined();
    });

    it("should allow setting the wallet later", () => {
      const client = new IMCloudClient({ relayUrl });
      client.setWallet(mockWallet);
      expect(client["wallet"]).toBe(mockWallet); // Internal state
    });
    
    it("should normalize relay url by removing trailing slash", () => {
        const client = new IMCloudClient({ relayUrl: relayUrl + "/" });
        expect(client["relayUrl"]).toBe(relayUrl);
    });
  });

  describe("submitTask", () => {
    it("should submit a task when a wallet is set", async () => {
      const client = new IMCloudClient({ relayUrl, wallet: mockWallet });
      
      const mockResponse = {
        data: {
          task_id: "test_task_id",
          tx_payload: "test_tx_payload",
        },
      };
      mockedAxios.post.mockResolvedValueOnce(mockResponse);

      const params: TaskParams = {
        modelId: "model_1",
        prompt: "test prompt",
        bounty: 10,
      };

      const result = await client.submitTask(params);

      expect(result).toEqual({
        taskId: "test_task_id",
        txPayload: "test_tx_payload",
      });
      expect(mockedAxios.post).toHaveBeenCalledTimes(1);
      expect(mockedAxios.post).toHaveBeenCalledWith(
        `${relayUrl}/api/v1/consumer/tasks`,
        {
          consumer_pubkey: mockWallet.publicKey.toBase58(),
          model_id: params.modelId,
          prompt: params.prompt,
          parameters: {},
          bounty: params.bounty,
        }
      );
    });

    it("should throw an error if wallet is not set", async () => {
      const client = new IMCloudClient({ relayUrl });
      const params: TaskParams = {
        modelId: "model_1",
        prompt: "test prompt",
        bounty: 10,
      };

      await expect(client.submitTask(params)).rejects.toThrow("Consumer wallet is required to submit a task");
    });
  });

  describe("getTaskStatus", () => {
    it("should return the task status", async () => {
      const client = new IMCloudClient({ relayUrl });
      
      const mockResponse = {
        data: {
          status: "Completed",
          result_uri: "ipfs://Qm123",
          proof: "test_proof",
        },
      };
      mockedAxios.get.mockResolvedValueOnce(mockResponse);

      const status = await client.getTaskStatus("test_task_id");

      expect(status).toEqual({
        status: "Completed",
        resultUri: "ipfs://Qm123",
        proof: "test_proof",
      });
      expect(mockedAxios.get).toHaveBeenCalledTimes(1);
      expect(mockedAxios.get).toHaveBeenCalledWith(`${relayUrl}/api/v1/consumer/tasks/test_task_id`);
    });
  });

  describe("waitForResult", () => {
    it("should resolve with final result when task completes", async () => {
      const client = new IMCloudClient({ relayUrl });
      
      const mockResponse = {
        data: {
          status: "Completed",
          result_uri: "ipfs://Qm123",
          proof: "test_proof",
        },
      };
      mockedAxios.get.mockResolvedValueOnce(mockResponse);

      mockedStorageClient.fetch.mockResolvedValueOnce({ data: "result data" });

      const result = await client.waitForResult("test_task_id", 5000, 100);

      expect(result).toEqual({
        data: "result data",
        proof: "test_proof",
      });
      expect(mockedAxios.get).toHaveBeenCalledTimes(1);
      expect(mockedStorageClient.fetch).toHaveBeenCalledTimes(1);
      expect(mockedStorageClient.fetch).toHaveBeenCalledWith("ipfs://Qm123");
    });

    it("should throw error if task completes but missing resultUri", async () => {
      const client = new IMCloudClient({ relayUrl });
      
      const mockResponse = {
        data: {
          status: "Completed",
          proof: "test_proof",
        },
      };
      mockedAxios.get.mockResolvedValueOnce(mockResponse);

      await expect(client.waitForResult("test_task_id", 5000, 100)).rejects.toThrow("Task completed but missing result URI or proof");
    });

    it("should throw error if task fails", async () => {
      const client = new IMCloudClient({ relayUrl });
      
      const mockResponse = {
        data: {
          status: "Failed",
          error: "Internal Error",
        },
      };
      mockedAxios.get.mockResolvedValueOnce(mockResponse);

      await expect(client.waitForResult("test_task_id", 5000, 100)).rejects.toThrow("Task failed: Internal Error");
    });

    it("should poll multiple times before completing", async () => {
        const client = new IMCloudClient({ relayUrl });
        
        const mockPendingResponse = { data: { status: "Pending" } };
        const mockCompletedResponse = {
          data: {
            status: "Completed",
            result_uri: "ipfs://Qm123",
            proof: "test_proof",
          },
        };
        
        mockedAxios.get
          .mockResolvedValueOnce(mockPendingResponse)
          .mockResolvedValueOnce(mockPendingResponse)
          .mockResolvedValueOnce(mockCompletedResponse);
  
        mockedStorageClient.fetch.mockResolvedValueOnce({ data: "result data" });
  
        const result = await client.waitForResult("test_task_id", 5000, 50);
  
        expect(result).toEqual({
          data: "result data",
          proof: "test_proof",
        });
        expect(mockedAxios.get).toHaveBeenCalledTimes(3);
    });

    it("should throw error if polling times out", async () => {
      const client = new IMCloudClient({ relayUrl });
      
      const mockPendingResponse = { data: { status: "Pending" } };
      // Make it always return pending
      mockedAxios.get.mockResolvedValue(mockPendingResponse);

      await expect(client.waitForResult("test_task_id", 200, 50)).rejects.toThrow("Task timeout after 200ms");
    });
  });
});
