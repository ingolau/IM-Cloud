import axios from "axios";

export interface StorageResult {
  data: string | Buffer;
}

export class StorageClient {
  /**
   * Fetch data from an IPFS URI (ipfs://...) or a regular URL.
   */
  async fetch(uri: string): Promise<StorageResult> {
    try {
      if (uri.startsWith("ipfs://mockHash")) {
         return { data: Buffer.from("Mocked data because PINATA key was missing") };
      }
      
      if (uri.startsWith("ipfs://")) {
        const cid = uri.replace("ipfs://", "");
        // Use an IPFS gateway
        const gatewayUrl = `https://ipfs.io/ipfs/${cid}`;
        const response = await axios.get(gatewayUrl, { responseType: "arraybuffer" });
        return { data: response.data };
      } else if (uri.startsWith("http")) {
        const response = await axios.get(uri, { responseType: "arraybuffer" });
        return { data: response.data };
      } else {
        throw new Error(`Unsupported URI format: ${uri}`);
      }
    } catch (error: any) {
      console.error(`Failed to fetch from storage (${uri}):`, error.message);
      throw error;
    }
  }
}

export const storageClient = new StorageClient();
