import axios from "axios";
import { IPFSStorageService } from "./storage";

jest.mock("axios");
const mockedAxios = axios as jest.Mocked<typeof axios>;

describe("IPFSStorageService", () => {
  const originalEnv = process.env;

  beforeEach(() => {
    jest.resetModules();
    process.env = { ...originalEnv };
  });

  afterAll(() => {
    process.env = originalEnv;
  });

  it("should return a mock CID when Pinata keys are not set", async () => {
    delete process.env.PINATA_API_KEY;
    delete process.env.PINATA_SECRET_API_KEY;
    
    const service = new IPFSStorageService();
    const result = await service.uploadData("test data");
    
    expect(result).toMatch(/^ipfs:\/\/mockHash-[0-9a-f]{16}$/);
    expect(mockedAxios.post).not.toHaveBeenCalled();
  });

  it("should call Pinata API and return IPFS URI when keys are set", async () => {
    process.env.PINATA_API_KEY = "test_api_key";
    process.env.PINATA_SECRET_API_KEY = "test_secret_key";
    
    const service = new IPFSStorageService();
    
    const mockResponse = { data: { IpfsHash: "QmTest12345" } };
    mockedAxios.post.mockResolvedValueOnce(mockResponse);
    
    const result = await service.uploadData("test data", "test.txt");
    
    expect(result).toBe("ipfs://QmTest12345");
    expect(mockedAxios.post).toHaveBeenCalledTimes(1);
    expect(mockedAxios.post).toHaveBeenCalledWith(
      "https://api.pinata.cloud/pinning/pinFileToIPFS",
      expect.any(Object), // FormData
      {
        headers: {
          pinata_api_key: "test_api_key",
          pinata_secret_api_key: "test_secret_key",
        },
      }
    );
  });

  it("should throw an error when Pinata response is missing IpfsHash", async () => {
    process.env.PINATA_API_KEY = "test_api_key";
    process.env.PINATA_SECRET_API_KEY = "test_secret_key";
    
    const service = new IPFSStorageService();
    
    const mockResponse = { data: {} }; // Missing IpfsHash
    mockedAxios.post.mockResolvedValueOnce(mockResponse);
    
    await expect(service.uploadData("test data")).rejects.toThrow("IPFS upload failed: Invalid response from Pinata");
  });

  it("should throw an error when Pinata API fails", async () => {
    process.env.PINATA_API_KEY = "test_api_key";
    process.env.PINATA_SECRET_API_KEY = "test_secret_key";
    
    const service = new IPFSStorageService();
    
    mockedAxios.post.mockRejectedValueOnce(new Error("Network Error"));
    
    await expect(service.uploadData("test data")).rejects.toThrow("IPFS upload failed: Network Error");
  });
});
