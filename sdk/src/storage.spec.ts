import axios from "axios";
import { storageClient } from "./storage";

jest.mock("axios");
const mockedAxios = axios as jest.Mocked<typeof axios>;

describe("StorageClient", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it("should fetch mocked data when uri starts with ipfs://mockHash", async () => {
    const mockData = "Mocked data because PINATA key was missing";
    mockedAxios.get.mockResolvedValueOnce({ data: mockData });

    const result = await storageClient.fetch("ipfs://mockHash-12345");
    expect(result.data.toString()).toBe("Mocked data because PINATA key was missing");
    expect(mockedAxios.get).toHaveBeenCalledTimes(1);
    expect(mockedAxios.get).toHaveBeenCalledWith("https://ipfs.io/ipfs/mockHash-12345", {
      responseType: "arraybuffer",
    });
  });

  it("should fetch data from ipfs:// URI", async () => {
    const mockData = "ipfs test data";
    mockedAxios.get.mockResolvedValueOnce({ data: mockData });

    const result = await storageClient.fetch("ipfs://QmTestHash123");

    expect(result.data).toBe(mockData);
    expect(mockedAxios.get).toHaveBeenCalledTimes(1);
    expect(mockedAxios.get).toHaveBeenCalledWith("https://ipfs.io/ipfs/QmTestHash123", {
      responseType: "arraybuffer",
    });
  });

  it("should fetch data from http:// URI", async () => {
    const mockData = "http test data";
    mockedAxios.get.mockResolvedValueOnce({ data: mockData });

    const result = await storageClient.fetch("https://example.com/data");

    expect(result.data).toBe(mockData);
    expect(mockedAxios.get).toHaveBeenCalledTimes(1);
    expect(mockedAxios.get).toHaveBeenCalledWith("https://example.com/data", {
      responseType: "arraybuffer",
    });
  });

  it("should throw error for unsupported URI", async () => {
    await expect(storageClient.fetch("ftp://example.com/data")).rejects.toThrow(
      "Unsupported URI format: ftp://example.com/data"
    );
    expect(mockedAxios.get).not.toHaveBeenCalled();
  });

  it("should throw error when fetch fails", async () => {
    const errorMessage = "Network Error";
    mockedAxios.get.mockRejectedValueOnce(new Error(errorMessage));

    await expect(storageClient.fetch("ipfs://QmTestHash123")).rejects.toThrow(errorMessage);
  });
});
