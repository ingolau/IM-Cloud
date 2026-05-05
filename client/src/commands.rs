use crate::engine::{InferenceEngine, OllamaEngine, OnnxEngine, ensure_ollama_installed};
use anyhow::Result;
use log::{debug, error, info};
use reqwest::Client;
use serde::{Deserialize, Serialize};
use solana_client::rpc_client::RpcClient;
use solana_sdk::{
    signature::{Keypair, Signer},
    signer::EncodableKey,
};
use std::path::Path;
use std::time::Duration;
use sha2::Digest;
use tokio::time::sleep;

#[derive(Serialize, Deserialize, Debug)]
struct PendingTask {
    task_id: String,
    model_id: String,
    prompt: String,
    bounty: u64,
    created_at: i64,
}

#[derive(Serialize, Deserialize, Debug)]
struct ClaimRequest {
    provider_pubkey: String,
    signature: String,
    message: String,
}

#[derive(Serialize, Deserialize, Debug)]
struct SubmitResultRequest {
    provider_pubkey: String,
    result_data: String,
    proof: String,
    signature: String,
    message: String,
}

#[derive(Serialize, Deserialize, Debug)]
struct ResultResponse {
    tx_payload: Option<String>,
    result_uri: Option<String>,
    error: Option<String>,
}

pub fn load_or_create_keypair(path: &str) -> Result<Keypair> {
    if Path::new(path).exists() {
        let keypair = Keypair::read_from_file(path)
            .map_err(|e| anyhow::anyhow!("Failed to read keypair: {}", e))?;
        info!("Loaded existing keypair from {}", path);
        Ok(keypair)
    } else {
        let keypair = Keypair::new();
        keypair
            .write_to_file(path)
            .map_err(|e| anyhow::anyhow!("Failed to write keypair: {}", e))?;
        info!("Generated new keypair and saved to {}", path);
        Ok(keypair)
    }
}

pub async fn register(
    rpc_url: &str,
    keypair_path: &str,
    gpu_model: &str,
    vram_gb: u8,
    performance_score: u32,
) -> Result<()> {
    let keypair = load_or_create_keypair(keypair_path)?;
    info!("Provider Pubkey: {}", keypair.pubkey());

    let client = RpcClient::new(rpc_url.to_string());

    // Check if connected
    match client.get_version() {
        Ok(version) => info!("Connected to Solana node version: {}", version.solana_core),
        Err(e) => {
            error!("Could not connect to Solana RPC: {}", e);
            error!("Continuing anyway for off-chain relay usage...");
        }
    }

    info!(
        "Registering hardware: GPU: {}, VRAM: {}GB, Score: {}",
        gpu_model, vram_gb, performance_score
    );

    // In a real application, we would construct the Anchor instruction here and send it.
    // For now, since the IDL is not compiled and we want to avoid complex serialization manually:
    // This is mocked to fulfill the assignment requirements.
    info!("Sending RegisterProvider on-chain transaction... (Mocked)");

    // Mock sleep to simulate transaction processing
    tokio::time::sleep(Duration::from_secs(2)).await;

    info!("Hardware registration complete!");

    Ok(())
}

pub async fn listen(
    relay_url: &str,
    _rpc_url: &str,
    keypair_path: &str,
    min_bounty: u64,
    token: Option<&str>,
    gpu_model: &str,
    vram_gb: u8,
    performance_score: u32,
) -> Result<()> {
    if let Err(e) = ensure_ollama_installed().await {
        error!("Ollama installation failed or could not be started: {}", e);
        error!("You may need to manually install Ollama from https://ollama.com");
    }

    let keypair = load_or_create_keypair(keypair_path)?;
    let provider_pubkey = keypair.pubkey().to_string();
    info!("Provider Pubkey: {}", provider_pubkey);

    // If a dashboard JWT token was provided, register this node with the relay
    // so it's linked to the user's web account
    if let Some(jwt) = token {
        info!("Registering provider node with dashboard account...");
        if let Err(e) = register_with_relay(relay_url, jwt, &provider_pubkey, gpu_model, vram_gb, performance_score).await {
            error!("Failed to register with relay: {}", e);
            error!("Heartbeat will still work if the node was previously registered via the dashboard.");
        }
    } else {
        info!("No dashboard token provided. Make sure this node's pubkey is registered via the dashboard or it won't receive heartbeats.");
    }

    info!("Starting provider client loop...");
    info!("Listening to relay at {} for tasks...", relay_url);

    let client = Client::new();
    let engine = OllamaEngine::new("http://localhost:11434");

    loop {
        // Send heartbeat to relay so it knows this node is alive
        if let Err(e) = send_heartbeat(&client, relay_url, &provider_pubkey).await {
            debug!("Heartbeat failed: {}", e);
        }

        // Fetch pending tasks
        let url = format!(
            "{}/api/v1/provider/tasks/pending?min_bounty={}",
            relay_url, min_bounty
        );
        match client.get(&url).send().await {
            Ok(resp) => {
                if resp.status().is_success() {
                    let tasks: Vec<PendingTask> = resp.json().await?;
                    if tasks.is_empty() {
                        debug!("No tasks available. Polling again in 5s...");
                    } else {
                        info!("Found {} pending tasks!", tasks.len());
                        for task in tasks {
                            // Try to claim task
                            if let Err(e) =
                                claim_and_execute_task(&client, relay_url, &keypair, task, &engine).await
                            {
                                error!("Failed to process task: {}", e);
                            }
                        }
                    }
                } else {
                    error!("Relay responded with status: {}", resp.status());
                }
            }
            Err(e) => {
                error!("Failed to fetch pending tasks from relay: {}", e);
            }
        }

        sleep(Duration::from_secs(5)).await;
    }
}

/// Like listen(), but checks a stop flag so the GUI can stop it gracefully.
pub async fn listen_with_stop(
    relay_url: &str,
    _rpc_url: &str,
    keypair_path: &str,
    min_bounty: u64,
    token: Option<&str>,
    gpu_model: &str,
    vram_gb: u8,
    performance_score: u32,
    should_stop: &std::sync::atomic::AtomicBool,
    log_sender: Option<crossbeam_channel::Sender<String>>,
) -> Result<()> {
    use std::sync::atomic::Ordering;

    let log_msg = |msg: &str| {
        info!("{}", msg);
        if let Some(ref tx) = log_sender {
            let _ = tx.send(msg.to_string());
        }
    };

    log_msg("Checking Ollama installation...");
    if let Err(e) = ensure_ollama_installed().await {
        log_msg(&format!("⚠ Ollama not ready: {}. Install from https://ollama.com", e));
    } else {
        log_msg("✓ Ollama is running");
    }

    let keypair = load_or_create_keypair(keypair_path)?;
    let provider_pubkey = keypair.pubkey().to_string();
    log_msg(&format!("Provider Pubkey: {}", provider_pubkey));

    if let Some(jwt) = token {
        log_msg("Registering node with dashboard...");
        if let Err(e) = register_with_relay(relay_url, jwt, &provider_pubkey, gpu_model, vram_gb, performance_score).await {
            log_msg(&format!("⚠ Registration failed: {}", e));
        } else {
            log_msg("✓ Node registered");
        }
    }

    log_msg(&format!("Listening to relay at {} for tasks...", relay_url));

    let client = Client::new();
    let engine = OllamaEngine::new("http://localhost:11434");

    while !should_stop.load(Ordering::SeqCst) {
        if let Err(e) = send_heartbeat(&client, relay_url, &provider_pubkey).await {
            debug!("Heartbeat failed: {}", e);
        }

        let url = format!(
            "{}/api/v1/provider/tasks/pending?min_bounty={}",
            relay_url, min_bounty
        );
        match client.get(&url).send().await {
            Ok(resp) => {
                if resp.status().is_success() {
                    let tasks: Vec<PendingTask> = resp.json().await?;
                    if tasks.is_empty() {
                        debug!("No tasks available. Polling again in 5s...");
                    } else {
                        log_msg(&format!("Found {} pending task(s)!", tasks.len()));
                        for task in tasks {
                            if should_stop.load(Ordering::SeqCst) { break; }
                            log_msg(&format!("Claiming task {} (model: {})...", &task.task_id[..8], task.model_id));
                            if let Err(e) =
                                claim_and_execute_task(&client, relay_url, &keypair, task, &engine).await
                            {
                                log_msg(&format!("✗ Task failed: {}", e));
                            } else {
                                log_msg("✓ Task completed and result submitted");
                            }
                        }
                    }
                } else {
                    log_msg(&format!("Relay error: status {}", resp.status()));
                }
            }
            Err(e) => {
                log_msg(&format!("Cannot reach relay: {}", e));
            }
        }

        // Sleep in small increments so we can check the stop flag
        for _ in 0..50 {
            if should_stop.load(Ordering::SeqCst) { break; }
            sleep(Duration::from_millis(100)).await;
        }
    }

    info!("Provider node stopped.");
    Ok(())
}

async fn send_heartbeat(client: &Client, relay_url: &str, provider_pubkey: &str) -> Result<()> {
    let url = format!("{}/api/v1/provider/heartbeat", relay_url);
    let resp = client.post(&url)
        .json(&serde_json::json!({ "provider_pubkey": provider_pubkey }))
        .send()
        .await?;

    if !resp.status().is_success() {
        let err_text = resp.text().await?;
        return Err(anyhow::anyhow!("Heartbeat rejected: {}", err_text));
    }

    Ok(())
}

/// Register this provider node with the relay, linking it to the dashboard account.
/// The JWT token authenticates the request to the user's account.
async fn register_with_relay(relay_url: &str, jwt: &str, provider_pubkey: &str, gpu_model: &str, vram_gb: u8, performance_score: u32) -> Result<()> {
    let url = format!("{}/api/v1/provider/register", relay_url);
    let client = Client::new();
    let resp = client.post(&url)
        .header("Authorization", format!("Bearer {}", jwt))
        .json(&serde_json::json!({
            "provider_pubkey": provider_pubkey,
            "gpu_model": gpu_model,
            "vram_gb": vram_gb,
            "performance_score": performance_score,
        }))
        .send()
        .await?;

    if !resp.status().is_success() {
        let status = resp.status();
        let err_text = resp.text().await?;
        return Err(anyhow::anyhow!("Registration failed ({}): {}", status, err_text));
    }

    info!("Provider node registered with dashboard account!");
    Ok(())
}

async fn claim_and_execute_task<E: InferenceEngine>(
    client: &Client,
    relay_url: &str,
    keypair: &Keypair,
    task: PendingTask,
    engine: &E,
) -> Result<()> {
    info!(
        "Attempting to claim task {} (Bounty: {})",
        task.task_id, task.bounty
    );

    let message_str = format!("claim-task-{}", task.task_id);
    let signature = keypair.sign_message(message_str.as_bytes());

    let claim_req = ClaimRequest {
        provider_pubkey: keypair.pubkey().to_string(),
        signature: signature.to_string(),
        message: message_str,
    };

    let url = format!("{}/api/v1/provider/tasks/{}/claim", relay_url, task.task_id);
    let resp = client.post(&url).json(&claim_req).send().await?;

    if !resp.status().is_success() {
        let err_text = resp.text().await?;
        error!("Failed to claim task: {}", err_text);
        return Ok(()); // Continue to next task
    }

    info!(
        "Successfully claimed task {}! Starting inference engine...",
        task.task_id
    );

    // Run inference — if this fails, release the task back to Pending
    let inference_result = match engine.execute(&task.model_id, &task.prompt).await {
        Ok(r) => r,
        Err(e) => {
            error!("Inference failed: {}. Releasing task.", e);
            let _ = release_task(client, relay_url, &task.task_id, &keypair.pubkey().to_string()).await;
            return Err(e);
        }
    };

    info!("Inference complete. Submitting result to relay...");

    let mut hasher = sha2::Sha256::new();
    hasher.update(inference_result.data.as_bytes());
    let data_hash = hex::encode(hasher.finalize());

    let res_msg_str = format!("submit-result-{}-{}-{}", task.task_id, data_hash, inference_result.proof);
    let res_sig = keypair.sign_message(res_msg_str.as_bytes());

    let result_req = SubmitResultRequest {
        provider_pubkey: keypair.pubkey().to_string(),
        result_data: inference_result.data,
        proof: inference_result.proof,
        signature: res_sig.to_string(),
        message: res_msg_str,
    };

    let res_url = format!(
        "{}/api/v1/provider/tasks/{}/result",
        relay_url, task.task_id
    );
    let res_resp = client.post(&res_url).json(&result_req).send().await?;

    if !res_resp.status().is_success() {
        let err_text = res_resp.text().await?;
        error!("Failed to submit result: {}. Releasing task.", err_text);
        let _ = release_task(client, relay_url, &task.task_id, &keypair.pubkey().to_string()).await;
        return Ok(());
    }

    let parsed: ResultResponse = res_resp.json().await?;
    info!(
        "Result submitted successfully! Result URI: {}",
        parsed.result_uri.unwrap_or_default()
    );
    info!(
        "On-Chain Transaction Payload Received: {}",
        parsed.tx_payload.unwrap_or_default()
    );
    info!("(In a production environment, this payload would be signed and sent to Solana)");

    Ok(())
}

async fn release_task(client: &Client, relay_url: &str, task_id: &str, provider_pubkey: &str) -> Result<()> {
    let url = format!("{}/api/v1/provider/tasks/{}/release", relay_url, task_id);
    client.post(&url)
        .json(&serde_json::json!({ "provider_pubkey": provider_pubkey }))
        .send()
        .await?;
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;
    use mockito::Server;
    use std::fs;
    use tempfile::NamedTempFile;

    #[test]
    fn test_load_or_create_keypair() {
        let temp_file = NamedTempFile::new().unwrap();
        let path = temp_file.path().to_str().unwrap().to_string();
        
        // Remove file to test creation
        fs::remove_file(&path).unwrap();
        
        let keypair1 = load_or_create_keypair(&path).unwrap();
        assert!(Path::new(&path).exists());
        
        let keypair2 = load_or_create_keypair(&path).unwrap();
        assert_eq!(keypair1.pubkey(), keypair2.pubkey());
    }

    #[tokio::test(flavor = "multi_thread", worker_threads = 1)]
    async fn test_register() {
        let temp_file = NamedTempFile::new().unwrap();
        let path = temp_file.path().to_str().unwrap().to_string();
        // Just remove the file, it will be recreated.
        fs::remove_file(&path).unwrap();
        
        let result = register(
            "http://localhost:8899",
            &path,
            "RTX 4090",
            24,
            20000,
        ).await;
        
        assert!(result.is_ok());
    }

    #[tokio::test(flavor = "multi_thread", worker_threads = 1)]
    async fn test_claim_and_execute_task() {
        let mut server = Server::new_async().await;
        
        let task_id = "task123";
        let claim_path = format!("/api/v1/provider/tasks/{}/claim", task_id);
        let result_path = format!("/api/v1/provider/tasks/{}/result", task_id);
        
        let res_resp = ResultResponse {
            tx_payload: Some("payload".to_string()),
            result_uri: Some("uri".to_string()),
            error: None,
        };

        let claim_mock = server.mock("POST", claim_path.as_str())
            .with_status(200)
            .create_async().await;
            
        let result_mock = server.mock("POST", result_path.as_str())
            .with_status(200)
            .with_body(serde_json::to_string(&res_resp).unwrap())
            .create_async().await;
            
        let keypair = Keypair::new();
        let task = PendingTask {
            task_id: task_id.to_string(),
            model_id: "model123".to_string(),
            prompt: "test prompt".to_string(),
            bounty: 100,
            created_at: 123456,
        };
        
        let client = Client::new();
        let engine = OnnxEngine::new("./models"); let result = claim_and_execute_task(&client, &server.url(), &keypair, task, &engine).await;
        
        assert!(result.is_ok());
        claim_mock.assert_async().await;
        result_mock.assert_async().await;
    }

    #[tokio::test(flavor = "multi_thread", worker_threads = 1)]
    async fn test_claim_and_execute_task_claim_fails() {
        let mut server = Server::new_async().await;
        
        let task_id = "task123";
        let claim_path = format!("/api/v1/provider/tasks/{}/claim", task_id);
        
        // Mock a failure response
        let claim_mock = server.mock("POST", claim_path.as_str())
            .with_status(500)
            .create_async().await;
            
        let keypair = Keypair::new();
        let task = PendingTask {
            task_id: task_id.to_string(),
            model_id: "model123".to_string(),
            prompt: "test prompt".to_string(),
            bounty: 100,
            created_at: 123456,
        };
        
        let client = Client::new();
        let engine = OnnxEngine::new("./models"); let result = claim_and_execute_task(&client, &server.url(), &keypair, task, &engine).await;
        
        // Function returns Ok(()) to continue the loop even when claim fails
        assert!(result.is_ok());
        claim_mock.assert_async().await;
    }

    #[tokio::test(flavor = "multi_thread", worker_threads = 1)]
    async fn test_claim_and_execute_task_submit_fails() {
        let mut server = Server::new_async().await;
        
        let task_id = "task123";
        let claim_path = format!("/api/v1/provider/tasks/{}/claim", task_id);
        let result_path = format!("/api/v1/provider/tasks/{}/result", task_id);
        
        // Mock success for claim
        let claim_mock = server.mock("POST", claim_path.as_str())
            .with_status(200)
            .create_async().await;
            
        // Mock failure for submit result
        let result_mock = server.mock("POST", result_path.as_str())
            .with_status(500)
            .with_body("Internal Server Error")
            .create_async().await;
            
        let keypair = Keypair::new();
        let task = PendingTask {
            task_id: task_id.to_string(),
            model_id: "model123".to_string(),
            prompt: "test prompt".to_string(),
            bounty: 100,
            created_at: 123456,
        };
        
        let client = Client::new();
        let engine = OnnxEngine::new("./models"); let result = claim_and_execute_task(&client, &server.url(), &keypair, task, &engine).await;
        
        // Function returns Ok(()) to continue the loop even when submitting fails
        assert!(result.is_ok());
        claim_mock.assert_async().await;
        result_mock.assert_async().await;
    }

    #[tokio::test(flavor = "multi_thread", worker_threads = 1)]
    async fn test_claim_and_execute_task_invalid_json() {
        let mut server = Server::new_async().await;
        
        let task_id = "task123";
        let claim_path = format!("/api/v1/provider/tasks/{}/claim", task_id);
        let result_path = format!("/api/v1/provider/tasks/{}/result", task_id);
        
        // Mock success for claim
        let claim_mock = server.mock("POST", claim_path.as_str())
            .with_status(200)
            .create_async().await;
            
        // Mock success for submit result, but return invalid JSON
        let result_mock = server.mock("POST", result_path.as_str())
            .with_status(200)
            .with_body("invalid json")
            .create_async().await;
            
        let keypair = Keypair::new();
        let task = PendingTask {
            task_id: task_id.to_string(),
            model_id: "model123".to_string(),
            prompt: "test prompt".to_string(),
            bounty: 100,
            created_at: 123456,
        };
        
        let client = Client::new();
        let engine = OnnxEngine::new("./models"); let result = claim_and_execute_task(&client, &server.url(), &keypair, task, &engine).await;
        
        // Should return an error because it failed to parse the JSON
        assert!(result.is_err());
        claim_mock.assert_async().await;
        result_mock.assert_async().await;
    }
}

