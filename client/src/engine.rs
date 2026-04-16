use crate::storage::download_model_from_ipfs;
use anyhow::{Context, Result};
use log::{debug, info, warn};
use sha2::{Digest, Sha256};
use std::fs;
use std::path::Path;
use std::time::Instant;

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


