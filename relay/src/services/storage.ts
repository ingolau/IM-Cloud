import axios from "axios";
import crypto from "crypto";
import FormData from "form-data";

export interface StorageService {
  uploadData(data: string | Buffer, filename?: string): Promise<string>;
}

export class IPFSStorageService implements StorageService {
  private pinataApiKey: string | undefined;
  private pinataSecretApiKey: string | undefined;

  constructor() {
    this.pinataApiKey = process.env.PINATA_API_KEY;
    this.pinataSecretApiKey = process.env.PINATA_SECRET_API_KEY;
  }

  async uploadData(data: string | Buffer, filename: string = "result.txt"): Promise<string> {
    if (!this.pinataApiKey || !this.pinataSecretApiKey) {
      // Mock upload if keys are not configured
      console.warn("PINATA_API_KEY or PINATA_SECRET_API_KEY not set. Mocking IPFS upload.");
      return `ipfs://mockHash-${crypto.randomBytes(8).toString("hex")}`;
    }

    try {
      const formData = new FormData();
      formData.append("file", Buffer.from(data), filename);

      const response = await axios.post("https://api.pinata.cloud/pinning/pinFileToIPFS", formData, {
        headers: {
          pinata_api_key: this.pinataApiKey,
          pinata_secret_api_key: this.pinataSecretApiKey,
        },
      });

      if (response.data && response.data.IpfsHash) {
        return `ipfs://${response.data.IpfsHash}`;
      } else {
        throw new Error("Invalid response from Pinata");
      }
    } catch (error: any) {
      console.error("Failed to upload to IPFS via Pinata:", error.message);
      throw new Error(`IPFS upload failed: ${error.message}`);
    }
  }
}

// Export singleton instance
export const storageService = new IPFSStorageService();
