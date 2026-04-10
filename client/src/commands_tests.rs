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

    #[tokio::test]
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

    #[tokio::test]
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
        let result = claim_and_execute_task(&client, &server.url(), &keypair, task).await;
        
        assert!(result.is_ok());
        claim_mock.assert_async().await;
        result_mock.assert_async().await;
    }
}
