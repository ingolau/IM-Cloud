use crate::storage::download_model_from_ipfs;
use anyhow::{Context, Result, anyhow};
use log::{debug, info, warn};
use sha2::{Digest, Sha256};
use std::fs;
use std::path::Path;
use std::time::Instant;
use std::process::Command;
use std::env::consts::OS;
use serde_json::json;
use reqwest::Client;

/// Output of an inference execution.
#[derive(Debug, Clone)]
pub struct InferenceResult {
    /// The actual resulting data (e.g., base64 image or generated text)
    pub data: String,
    /// A proof hash generated during inference
    pub proof: String,
}

pub trait InferenceEngine: Send + Sync {
    /// Execute a model given its ID and a prompt.
    /// Returns the result data and a proof of execution.
    async fn execute(&self, model_id: &str, prompt: &str) -> Result<InferenceResult>;
}

/// A simulated ONNX/TensorRT inference engine.
/// In a production environment, this would integrate with `ort` (ONNX Runtime)
/// or `tract` to execute `.onnx` models loaded into VRAM.
pub struct OnnxEngine {
    models_dir: String,
}

impl OnnxEngine {
    pub fn new(models_dir: &str) -> Self {
        if !Path::new(models_dir).exists() {
            warn!("Models directory {} does not exist. Creating it...", models_dir);
            if let Err(e) = fs::create_dir_all(models_dir) {
                warn!("Failed to create models directory: {}", e);
            }
        }
        Self {
            models_dir: models_dir.to_string(),
        }
    }

    /// Simulates loading an ONNX model into memory.
    async fn load_model(&self, model_id: &str) -> Result<Vec<u8>> {
        let model_path = format!("{}/{}.onnx", self.models_dir, model_id);
        let path = Path::new(&model_path);
        
        if path.exists() {
            debug!("Loading ONNX model from {}", model_path);
            let bytes = fs::read(path).context("Failed to read model file")?;
            Ok(bytes)
        } else {
            warn!("Model file {} not found. Triggering a download from decentralized storage.", model_path);
            
            // Assuming model_id is an IPFS CID, or we could have a mapping.
            // For the sake of the demo, we try to download if it looks like a CID,
            // otherwise we just create a dummy file to simulate the download.
            if model_id.starts_with("Qm") || model_id.starts_with("bafy") || model_id.starts_with("hf:") {
                download_model_from_ipfs(model_id, path).await?;
                let bytes = fs::read(path).context("Failed to read model file after download")?;
                Ok(bytes)
            } else {
                // Simulate model bytes for the sake of the demo when not a real CID
                info!("Creating dummy model bytes for non-CID model ID: {}", model_id);
                Ok(vec![0; 1024])
            }
        }
    }
}

impl InferenceEngine for OnnxEngine {
    async fn execute(&self, model_id: &str, prompt: &str) -> Result<InferenceResult> {
        info!("Initializing ONNX Runtime session for model: {}", model_id);
        let start = Instant::now();

        // 1. Simulate loading the model into memory
        let _model_bytes = self.load_model(model_id).await?;

        // 2. Simulate preprocessing the input prompt (tokenization, etc.)
        debug!("Preprocessing prompt: '{}'", prompt);
        
        // 3. Simulate inference execution time (tensor operations)
        info!("Executing tensor operations... (simulated)");
        // In a real implementation:
        // let session = ort::Session::builder()?.commit_from_memory(&model_bytes)?;
        // let input_tensor = ...
        // let output = session.run(ort::inputs![input_tensor]?)?;
        
        // Let's generate a deterministic result based on the prompt
        let result_data = format!("Generated output for prompt: '{}' using model: {}", prompt, model_id);
        
        // 4. Generate Proof of Inference
        // In this mock, we compute a SHA-256 hash of the prompt and the model ID.
        // A real implementation might use zero-knowledge proofs (zkML) or hardware enclaves (TEE).
        let mut hasher = Sha256::new();
        hasher.update(prompt.as_bytes());
        hasher.update(model_id.as_bytes());
        let proof = hex::encode(hasher.finalize());

        let duration = start.elapsed();
        info!("Inference completed in {:?}", duration);

        Ok(InferenceResult {
            data: result_data,
            proof,
        })
    }
}

pub struct OllamaEngine {
    api_url: String,
    client: Client,
}

impl OllamaEngine {
    pub fn new(host: &str) -> Self {
        Self {
            api_url: format!("{}/api", host.trim_end_matches('/')),
            client: Client::new(),
        }
    }
    
    async fn ensure_model(&self, model_id: &str) -> Result<()> {
        // First check if the model already exists locally
        let models_url = format!("{}/tags", self.api_url);
        if let Ok(resp) = self.client.get(&models_url).send().await {
            if resp.status().is_success() {
                if let Ok(body) = resp.json::<serde_json::Value>().await {
                    if let Some(models) = body["models"].as_array() {
                        let exists = models.iter().any(|m| {
                            m["name"].as_str().map(|n| n.starts_with(model_id)).unwrap_or(false)
                                || m["model"].as_str().map(|n| n == model_id).unwrap_or(false)
                        });
                        if exists {
                            info!("Model '{}' already available locally", model_id);
                            return Ok(());
                        }
                    }
                }
            }
        }

        let url = format!("{}/pull", self.api_url);
        info!("Pulling model '{}' (this may take a while on first run)...", model_id);

        let res = self.client.post(&url)
            .json(&json!({ "name": model_id, "stream": true }))
            .timeout(std::time::Duration::from_secs(600)) // 10 min max for large models
            .send()
            .await?;

        if !res.status().is_success() {
            let err = res.text().await?;
            return Err(anyhow!("Failed to pull model '{}': {}", model_id, err));
        }

        // Consume the full streamed response to wait for the pull to finish
        let body = res.text().await?;
        if body.contains("\"error\"") {
            return Err(anyhow!("Pull failed for '{}': {}", model_id, body));
        }

        info!("Model '{}' downloaded successfully", model_id);
        Ok(())
    }
}

impl InferenceEngine for OllamaEngine {
    async fn execute(&self, model_id: &str, prompt: &str) -> Result<InferenceResult> {
        let start = Instant::now();

        // 1. Ensure the provider node has the model downloaded
        self.ensure_model(model_id).await?;

        // 2. Send the task to local Ollama
        let url = format!("{}/generate", self.api_url);
        let body = json!({
            "model": model_id,
            "prompt": prompt,
            "stream": false
        });

        info!("Sending prompt to local Ollama instance for model: {}", model_id);
        let res = self.client.post(&url).json(&body).send().await?;
        
        if !res.status().is_success() {
            let err = res.text().await?;
            return Err(anyhow!("Ollama generation failed: {}", err));
        }

        let json_res: serde_json::Value = res.json().await?;
        let generated_text = json_res["response"].as_str().unwrap_or("").to_string();

        // 3. Generate the Proof of Inference (Hash)
        let mut hasher = Sha256::new();
        hasher.update(generated_text.as_bytes());
        let proof = hex::encode(hasher.finalize());

        let duration = start.elapsed();
        info!("Ollama Inference completed in {:?}", duration);

        Ok(InferenceResult {
            data: generated_text,
            proof,
        })
    }
}

pub async fn ensure_ollama_installed() -> Result<()> {
    // 1. Check if the API is already responsive
    let client = Client::new();
    if client.get("http://localhost:11434").send().await.is_ok() {
        info!("Ollama is already running locally.");
        return Ok(());
    }

    // 2. Check if installed but not running
    if Command::new("ollama").arg("--version").output().is_ok() {
        info!("Ollama is installed but not running. Starting Ollama in the background...");
        Command::new("ollama").arg("serve").spawn()?;
        tokio::time::sleep(tokio::time::Duration::from_secs(3)).await;
        return Ok(());
    } else if Path::new("ollama.exe").exists() && Command::new("./ollama.exe").arg("--version").output().is_ok() {
        info!("Local portable Ollama found. Starting...");
        Command::new("./ollama.exe").arg("serve").spawn()?;
        tokio::time::sleep(tokio::time::Duration::from_secs(3)).await;
        return Ok(());
    }

    // 3. Not installed. Auto-install based on OS.
    warn!("Ollama not found in PATH or running. Initiating auto-installation...");

    match OS {
        "windows" => {
            let installer_url = std::env::var("OLLAMA_INSTALLER_URL")
                .unwrap_or_else(|_| "https://ollama.com/download/OllamaSetup.exe".to_string());
                
            info!("Downloading Ollama for Windows via curl...");
            let installer_path = "OllamaSetup.exe";
            
            let status = Command::new("curl")
                .arg("-L")
                .arg("-o")
                .arg(installer_path)
                .arg(&installer_url)
                .status()?;
                
            if !status.success() {
                return Err(anyhow!("Failed to download OllamaSetup.exe"));
            }

            info!("Running Windows Installer (This may prompt for Admin permissions)...");
            // Execute the installer
            let mut child = Command::new(format!("./{}", installer_path))
                .spawn()
                .map_err(|e| anyhow!("Failed to launch installer: {}", e))?;
            
            child.wait()?; // Wait for installation to finish
            
            // Try to clean up, but ignore errors if locked
            let _ = std::fs::remove_file(installer_path);
            
            info!("Ollama installed successfully! Starting background service...");
            // Ollama setup usually starts the app or puts it in PATH, but let's try to run it
            let exec_name = if std::path::Path::new("ollama.exe").exists() { "./ollama.exe" } else { "ollama" };
            let _ = Command::new(exec_name).arg("serve").spawn();
        },
        "linux" | "macos" => {
            info!("Installing Ollama for Unix via curl script...");
            let status = Command::new("sh")
                .arg("-c")
                .arg("curl -fsSL https://ollama.com/install.sh | sh")
                .status()?;
            
            if !status.success() {
                return Err(anyhow!("Unix installation script failed"));
            }
            let _ = Command::new("ollama").arg("serve").spawn();
        },
        _ => {
            return Err(anyhow!("Unsupported Operating System for auto-install"));
        }
    }

    // Give it a moment to boot up
    tokio::time::sleep(tokio::time::Duration::from_secs(5)).await;
    
    if client.get("http://localhost:11434").send().await.is_ok() {
        info!("Ollama background service is up and running!");
        Ok(())
    } else {
        Err(anyhow!("Ollama was installed but the API is still unreachable on port 11434."))
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::fs;
    use tempfile::tempdir;

    #[test]
    fn test_onnx_engine_creation() {
        let dir = tempdir().unwrap();
        // Path does not exist initially
        let models_dir = dir.path().join("models");
        let models_dir_str = models_dir.to_str().unwrap();

        let engine1 = OnnxEngine::new(models_dir_str);
        assert!(models_dir.exists(), "Directory should be created if it does not exist");
        assert_eq!(engine1.models_dir, models_dir_str);

        // Path already exists
        let engine2 = OnnxEngine::new(models_dir_str);
        assert_eq!(engine2.models_dir, models_dir_str);
    }

    #[tokio::test]
    async fn test_load_model_missing() {
        let dir = tempdir().unwrap();
        let models_dir = dir.path().to_str().unwrap();
        let engine = OnnxEngine::new(models_dir);

        // When model is missing, it should fallback to dummy bytes in the mock implementation
        let model_bytes = engine.load_model("missing_model").await.unwrap();
        assert_eq!(model_bytes.len(), 1024);
        assert!(model_bytes.iter().all(|&b| b == 0));
    }

    #[tokio::test]
    async fn test_load_model_existing() {
        let dir = tempdir().unwrap();
        let models_dir = dir.path().to_str().unwrap();
        let engine = OnnxEngine::new(models_dir);

        let model_id = "test_model";
        let model_path = dir.path().join(format!("{}.onnx", model_id));
        let dummy_content = b"fake ONNX model content";
        fs::write(&model_path, dummy_content).unwrap();

        let model_bytes = engine.load_model(model_id).await.unwrap();
        assert_eq!(model_bytes, dummy_content);
    }

    #[tokio::test]
    async fn test_execute() {
        let dir = tempdir().unwrap();
        let models_dir = dir.path().to_str().unwrap();
        let engine = OnnxEngine::new(models_dir);

        let model_id = "test_model_1";
        let prompt = "test prompt 1";

        let result = engine.execute(model_id, prompt).await.expect("Execute failed");

        // Verify output data format
        assert!(result.data.contains(prompt));
        assert!(result.data.contains(model_id));

        // Verify proof (SHA256 of prompt + model_id)
        let mut hasher = Sha256::new();
        hasher.update(prompt.as_bytes());
        hasher.update(model_id.as_bytes());
        let expected_proof = hex::encode(hasher.finalize());
        
        assert_eq!(result.proof, expected_proof);
        assert_eq!(result.proof.len(), 64);
    }
}


