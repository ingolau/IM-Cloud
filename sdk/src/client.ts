import axios from "axios";
import { Keypair, PublicKey } from "@solana/web3.js";
import nacl from "tweetnacl";
import bs58 from "bs58";
import { storageClient, StorageResult } from "./storage";

export interface IMCloudOptions {
  relayUrl: string;
  rpcUrl?: string; // For on-chain settlement later
  wallet?: Keypair;
}

export interface TaskParams {
  modelId: string;
  prompt: string;
  parameters?: Record<string, any>;
  bounty: number;
}

export interface TaskResponse {
  taskId: string;
  txPayload: string; // The transaction to sign and send to lock escrow
}

export interface TaskStatus {
  status: "Pending" | "Assigned" | "Completed" | "Failed";
  resultUri?: string;
  proof?: string;
  error?: string;
}

export interface FinalResult {
  data: string | Buffer;
  proof: string;
}

export class IMCloudClient {
  private relayUrl: string;
  private wallet?: Keypair;

  constructor(options: IMCloudOptions) {
    this.relayUrl = options.relayUrl.replace(/\/$/, "");
    this.wallet = options.wallet;
  }

  /**
   * Set or update the consumer wallet
   */
  setWallet(wallet: Keypair) {
    this.wallet = wallet;
  }

  /**
   * Submit a new AI Inference task
   */
  async submitTask(params: TaskParams): Promise<TaskResponse> {
    if (!this.wallet) {
      throw new Error("Consumer wallet is required to submit a task");
    }

    const payload = {
      consumer_pubkey: this.wallet.publicKey.toBase58(),
      model_id: params.modelId,
      prompt: params.prompt,
      parameters: params.parameters || {},
      bounty: params.bounty,
    };

    const response = await axios.post(`${this.relayUrl}/api/v1/consumer/tasks`, payload);
    return {
      taskId: response.data.task_id,
      txPayload: response.data.tx_payload,
    };
  }

  /**
   * Poll the relay for the status of a specific task
   */
  async getTaskStatus(taskId: string): Promise<TaskStatus> {
    const response = await axios.get(`${this.relayUrl}/api/v1/consumer/tasks/${taskId}`);
    return {
      status: response.data.status,
      resultUri: response.data.result_uri,
      proof: response.data.proof,
      error: response.data.error,
    };
  }

  /**
   * Wait for a task to complete and fetch the final result from IPFS
   */
  async waitForResult(taskId: string, timeoutMs = 60000, pollIntervalMs = 2000): Promise<FinalResult> {
    const startTime = Date.now();

    while (Date.now() - startTime < timeoutMs) {
      const status = await this.getTaskStatus(taskId);

      if (status.status === "Completed") {
        if (!status.resultUri || !status.proof) {
          throw new Error("Task completed but missing result URI or proof");
        }

        // Fetch actual result data from IPFS / Storage
        const storageResult = await storageClient.fetch(status.resultUri);

        return {
          data: storageResult.data,
          proof: status.proof,
        };
      }

      if (status.status === "Failed") {
        throw new Error(`Task failed: ${status.error || "Unknown error"}`);
      }

      // Wait before polling again
      await new Promise((resolve) => setTimeout(resolve, pollIntervalMs));
    }

    throw new Error(`Task timeout after ${timeoutMs}ms`);
  }
}
