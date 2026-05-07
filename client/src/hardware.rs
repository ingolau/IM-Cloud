use log::{info, warn};
use serde::{Deserialize, Serialize};
use std::process::Command;

/// Detected GPU hardware information.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct GpuInfo {
    pub gpu_model: String,
    pub vram_gb: u8,
    pub performance_score: u32,
}

/// Well-known GPU benchmark scores (approximate single-precision TFLOPS-based scoring).
/// Used to estimate a performance score when auto-detecting GPU hardware.
const GPU_BENCHMARKS: &[(&str, u8, u32)] = &[
    // NVIDIA GeForce series
    ("RTX 5090", 32, 40000),
    ("RTX 5080", 16, 30000),
    ("RTX 5070 Ti", 16, 26000),
    ("RTX 5070", 12, 22000),
    ("RTX 4090", 24, 35000),
    ("RTX 4080 SUPER", 16, 28000),
    ("RTX 4080", 16, 27000),
    ("RTX 4070 Ti SUPER", 16, 24000),
    ("RTX 4070 Ti", 12, 22000),
    ("RTX 4070 SUPER", 12, 20000),
    ("RTX 4070", 12, 18000),
    ("RTX 4060 Ti", 16, 16000),
    ("RTX 4060 Ti 16GB", 16, 16000),
    ("RTX 4060", 8, 12000),
    ("RTX 3090 Ti", 24, 26000),
    ("RTX 3090", 24, 24000),
    ("RTX 3080 Ti", 12, 22000),
    ("RTX 3080", 12, 20000),
    ("RTX 3080 12GB", 12, 20000),
    ("RTX 3070 Ti", 8, 16000),
    ("RTX 3070", 8, 14000),
    ("RTX 3060 Ti", 8, 12000),
    ("RTX 3060", 12, 10000),
    ("RTX 2080 Ti", 11, 13000),
    ("RTX 2080 SUPER", 8, 11000),
    ("RTX 2080", 8, 10000),
    ("RTX 2070 SUPER", 8, 9000),
    ("RTX 2070", 8, 8000),
    ("RTX 2060 SUPER", 8, 7000),
    ("RTX 2060", 6, 6000),
    ("GTX 1080 Ti", 11, 8000),
    ("GTX 1080", 8, 7000),
    ("GTX 1070", 8, 6000),
    ("GTX 1060", 6, 4000),
    // NVIDIA Professional
    ("A100", 80, 50000),
    ("A100 80GB", 80, 50000),
    ("A100 40GB", 40, 45000),
    ("A6000", 48, 38000),
    ("A5000", 24, 26000),
    ("A4000", 16, 18000),
    ("A30", 24, 30000),
    ("A10", 24, 20000),
    ("A10G", 24, 20000),
    ("V100", 16, 18000),
    ("V100 32GB", 32, 20000),
    ("T4", 16, 8000),
    ("L40S", 48, 36000),
    ("L40", 48, 30000),
    ("L4", 24, 15000),
    ("H100", 80, 67000),
    ("H100 80GB", 80, 67000),
    ("H200", 141, 80000),
    ("B200", 192, 90000),
    // AMD
    ("RX 7900 XTX", 24, 20000),
    ("RX 7900 XT", 20, 17000),
    ("RX 7900 GRE", 16, 15000),
    ("RX 7800 XT", 16, 13000),
    ("RX 7700 XT", 12, 11000),
    ("RX 7600 XT", 16, 9000),
    ("RX 7600", 8, 8000),
    ("RX 6950 XT", 16, 14000),
    ("RX 6800 XT", 16, 12000),
    ("RX 6800", 16, 11000),
    ("MI300X", 192, 65000),
    ("MI250X", 128, 46000),
    ("MI250", 128, 40000),
    ("MI210", 64, 28000),
    // Apple Silicon (unified memory, approximate)
    ("Apple M4 Max", 48, 18000),
    ("Apple M4 Pro", 24, 12000),
    ("Apple M4", 16, 8000),
    ("Apple M3 Max", 40, 15000),
    ("Apple M3 Pro", 18, 10000),
    ("Apple M3", 8, 7000),
    ("Apple M2 Ultra", 192, 16000),
    ("Apple M2 Max", 32, 12000),
    ("Apple M2 Pro", 16, 8000),
];

/// Try to auto-detect GPU hardware information.
/// Attempts multiple detection strategies in order:
/// 1. `nvidia-smi` (NVIDIA GPUs)
/// 2. `rocm-smi` (AMD GPUs)
/// 3. Fallback: returns None
pub fn detect_gpu() -> Option<GpuInfo> {
    // Try NVIDIA first
    if let Some(info) = detect_nvidia_smi() {
        info!("Auto-detected NVIDIA GPU: {:?}", info);
        return Some(info);
    }

    // Try AMD ROCm
    if let Some(info) = detect_rocm_smi() {
        info!("Auto-detected AMD GPU: {:?}", info);
        return Some(info);
    }

    // Try Apple Silicon on macOS
    if let Some(info) = detect_apple_gpu() {
        info!("Auto-detected Apple GPU: {:?}", info);
        return Some(info);
    }

    warn!("Could not auto-detect GPU hardware");
    None
}

/// Detect NVIDIA GPU using `nvidia-smi`.
fn detect_nvidia_smi() -> Option<GpuInfo> {
    let output = Command::new("nvidia-smi")
        .arg("--query-gpu=name,memory.total")
        .arg("--format=csv,noheader,nounits")
        .output()
        .ok()?;

    if !output.status.success() {
        return None;
    }

    let stdout = String::from_utf8_lossy(&output.stdout);
    // Take the first GPU if multiple are present
    let first_line = stdout.lines().next()?.trim();
    parse_nvidia_smi_line(first_line)
}

/// Parse a single line of nvidia-smi CSV output.
/// Format: "NVIDIA GeForce RTX 4090, 24576"
fn parse_nvidia_smi_line(line: &str) -> Option<GpuInfo> {
    let parts: Vec<&str> = line.splitn(2, ',').collect();
    if parts.len() != 2 {
        return None;
    }

    let raw_name = parts[0].trim();
    let vram_mb: u64 = parts[1].trim().parse().ok()?;

    // Clean up the GPU name: remove "NVIDIA " prefix if present
    let gpu_model = raw_name
        .strip_prefix("NVIDIA ")
        .unwrap_or(raw_name)
        .trim()
        .to_string();

    let vram_gb = (vram_mb / 1024).min(255) as u8;
    let performance_score = lookup_performance_score(&gpu_model, vram_gb);

    Some(GpuInfo {
        gpu_model,
        vram_gb,
        performance_score,
    })
}

/// Detect AMD GPU using `rocm-smi`.
fn detect_rocm_smi() -> Option<GpuInfo> {
    let output = Command::new("rocm-smi")
        .arg("--showproductname")
        .output()
        .ok()?;

    if !output.status.success() {
        return None;
    }

    let stdout = String::from_utf8_lossy(&output.stdout);

    // rocm-smi --showproductname output looks like:
    // GPU[0]: Card series: Instinct MI300X
    // We need to also get VRAM
    let gpu_model = stdout
        .lines()
        .find(|l| l.contains("Card series:") || l.contains("Card series"))?
        .split(':')
        .last()?
        .trim()
        .to_string();

    if gpu_model.is_empty() || gpu_model == "N/A" {
        return None;
    }

    // Try to get VRAM from rocm-smi --showmeminfo vram
    let vram_gb = detect_amd_vram().unwrap_or(0);

    let performance_score = lookup_performance_score(&gpu_model, vram_gb);

    Some(GpuInfo {
        gpu_model,
        vram_gb,
        performance_score,
    })
}

/// Detect AMD GPU VRAM using `rocm-smi --showmeminfo vram`.
fn detect_amd_vram() -> Option<u8> {
    let output = Command::new("rocm-smi")
        .arg("--showmeminfo")
        .arg("vram")
        .output()
        .ok()?;

    if !output.status.success() {
        return None;
    }

    let stdout = String::from_utf8_lossy(&output.stdout);
    // Output format: "GPU[0] : VRAM Total: 134217728 (128GB)"
    // or: "Total VRAM: 17179869184 B"
    for line in stdout.lines() {
        if line.contains("VRAM Total") || line.contains("Total VRAM") {
            // Try to extract value in parentheses like "(128GB)" or "(24 GB)"
            if let Some(start) = line.find('(') {
                if let Some(end) = line.find("GB") {
                    let num_part = &line[start + 1..end].trim();
                    if let Ok(gb) = num_part.trim().parse::<u64>() {
                        return Some(gb.min(255) as u8);
                    }
                }
            }
            // Fallback: try to parse raw bytes and convert
            let bytes: u64 = line
                .split_whitespace()
                .find_map(|w| w.parse().ok())?;
            return Some((bytes / (1024 * 1024 * 1024)).min(255) as u8);
        }
    }
    None
}

/// Detect Apple Silicon GPU on macOS using `system_profiler`.
fn detect_apple_gpu() -> Option<GpuInfo> {
    if std::env::consts::OS != "macos" {
        return None;
    }

    let output = Command::new("system_profiler")
        .arg("SPDisplaysDataType")
        .output()
        .ok()?;

    if !output.status.success() {
        return None;
    }

    let stdout = String::from_utf8_lossy(&output.stdout);

    // Parse chip name and memory
    let mut gpu_model = String::new();
    let mut total_memory_gb: u8 = 0;

    for line in stdout.lines() {
        let trimmed = line.trim();

        if trimmed.starts_with("Chipset Model:") {
            gpu_model = trimmed
                .strip_prefix("Chipset Model:")
                .unwrap_or("")
                .trim()
                .to_string();
        }

        if trimmed.starts_with("VRAM (Total):") || trimmed.starts_with("Total Number of Cores:") {
            // Apple Silicon uses unified memory; try to parse VRAM if listed
            if let Some(val) = trimmed.split(':').last() {
                let val = val.trim();
                // Could be "16 GB" or just a number
                if let Some(gb_str) = val.strip_suffix(" GB") {
                    if let Ok(gb) = gb_str.trim().parse::<u8>() {
                        total_memory_gb = gb;
                    }
                }
            }
        }

        // On Apple Silicon, "Metal" line often shows unified memory
        if trimmed.contains("Metal") && total_memory_gb == 0 {
            // Try sysctl to get memory size
            if let Ok(mem_output) = Command::new("sysctl").arg("hw.memsize").output() {
                if mem_output.status.success() {
                    let mem_str = String::from_utf8_lossy(&mem_output.stdout);
                    if let Some(num_str) = mem_str.split(':').last() {
                        if let Ok(bytes) = num_str.trim().parse::<u64>() {
                            total_memory_gb = (bytes / (1024 * 1024 * 1024)).min(255) as u8;
                        }
                    }
                }
            }
        }
    }

    if gpu_model.is_empty() {
        return None;
    }

    // Normalize Apple GPU names
    let gpu_model = normalize_apple_gpu_name(&gpu_model);

    let performance_score = lookup_performance_score(&gpu_model, total_memory_gb);

    Some(GpuInfo {
        gpu_model,
        vram_gb: total_memory_gb,
        performance_score,
    })
}

/// Normalize Apple GPU names like "Apple M2 Max" to a standard form.
fn normalize_apple_gpu_name(name: &str) -> String {
    let name = name.trim();
    // system_profiler may return "Apple M2 Max" or "Apple M1 Pro"
    // We want "Apple M2 Max" format
    if name.starts_with("Apple ") {
        name.to_string()
    } else {
        format!("Apple {}", name)
    }
}

/// Look up a performance score for a GPU model from the benchmark table.
/// Uses fuzzy matching: tries exact match first, then case-insensitive substring match.
/// Falls back to a VRAM-based heuristic estimate.
fn lookup_performance_score(gpu_model: &str, vram_gb: u8) -> u32 {
    let model_lower = gpu_model.to_lowercase();

    // 1. Exact match (case-insensitive)
    for (name, _, score) in GPU_BENCHMARKS {
        if name.to_lowercase() == model_lower {
            return *score;
        }
    }

    // 2. Substring match: check if the model name contains a known GPU name or vice versa
    // Try longest matches first for better accuracy
    let mut best_match: Option<(&str, u8, u32)> = None;
    for (name, vram, score) in GPU_BENCHMARKS {
        let name_lower = name.to_lowercase();
        if model_lower.contains(&name_lower) || name_lower.contains(&model_lower) {
            match &best_match {
                Some((best_name, _, _)) if name.len() > best_name.len() => {
                    best_match = Some((*name, *vram, *score));
                }
                None => {
                    best_match = Some((*name, *vram, *score));
                }
                _ => {}
            }
        }
    }

    if let Some((_, _, score)) = best_match {
        return score;
    }

    // 3. Partial keyword match: extract key tokens and try to match
    // e.g., "NVIDIA GeForce RTX 4090" should match "RTX 4090"
    let tokens: Vec<&str> = model_lower.split_whitespace().collect();
    let mut best_partial: Option<(&str, u8, u32)> = None;
    for (name, vram, score) in GPU_BENCHMARKS {
        let name_lower = name.to_lowercase();
        let name_tokens: Vec<&str> = name_lower.split_whitespace().collect();
        // Check if most tokens from the known name appear in the detected name
        let matching = name_tokens
            .iter()
            .filter(|t| tokens.contains(t))
            .count();
        let ratio = matching as f32 / name_tokens.len().max(1) as f32;
        if ratio >= 0.6 {
            match &best_partial {
                Some((best_name, _, _)) if name.len() > best_name.len() => {
                    best_partial = Some((*name, *vram, *score));
                }
                None => {
                    best_partial = Some((*name, *vram, *score));
                }
                _ => {}
            }
        }
    }

    if let Some((_, _, score)) = best_partial {
        return score;
    }

    // 4. VRAM-based heuristic: ~400 score per GB of VRAM as a rough estimate
    if vram_gb > 0 {
        return (vram_gb as u32) * 400;
    }

    // 5. Ultimate fallback
    5000
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_parse_nvidia_smi_line_rtx4090() {
        let info = parse_nvidia_smi_line("NVIDIA GeForce RTX 4090, 24576").unwrap();
        assert_eq!(info.gpu_model, "GeForce RTX 4090");
        assert_eq!(info.vram_gb, 24);
        assert_eq!(info.performance_score, 35000);
    }

    #[test]
    fn test_parse_nvidia_smi_line_rtx3060() {
        let info = parse_nvidia_smi_line("NVIDIA GeForce RTX 3060, 12288").unwrap();
        assert_eq!(info.gpu_model, "GeForce RTX 3060");
        assert_eq!(info.vram_gb, 12);
        assert_eq!(info.performance_score, 10000);
    }

    #[test]
    fn test_parse_nvidia_smi_line_a100() {
        let info = parse_nvidia_smi_line("NVIDIA A100 80GB PCIe, 81920").unwrap();
        assert_eq!(info.gpu_model, "A100 80GB PCIe");
        assert_eq!(info.vram_gb, 80);
        // Should match "A100 80GB" from benchmarks
        assert_eq!(info.performance_score, 50000);
    }

    #[test]
    fn test_parse_nvidia_smi_line_t4() {
        let info = parse_nvidia_smi_line("NVIDIA Tesla T4, 16384").unwrap();
        assert_eq!(info.gpu_model, "Tesla T4");
        assert_eq!(info.vram_gb, 16);
        // "Tesla T4" should partially match "T4"
        assert_eq!(info.performance_score, 8000);
    }

    #[test]
    fn test_parse_nvidia_smi_line_no_prefix() {
        let info = parse_nvidia_smi_line("RTX 4070, 12288").unwrap();
        assert_eq!(info.gpu_model, "RTX 4070");
        assert_eq!(info.vram_gb, 12);
        assert_eq!(info.performance_score, 18000);
    }

    #[test]
    fn test_parse_nvidia_smi_line_invalid() {
        assert!(parse_nvidia_smi_line("").is_none());
        assert!(parse_nvidia_smi_line("no comma here").is_none());
        assert!(parse_nvidia_smi_line("GPU, notanumber").is_none());
    }

    #[test]
    fn test_lookup_performance_score_exact() {
        assert_eq!(lookup_performance_score("RTX 4090", 24), 35000);
        assert_eq!(lookup_performance_score("RTX 3060", 12), 10000);
        assert_eq!(lookup_performance_score("H100", 80), 67000);
    }

    #[test]
    fn test_lookup_performance_score_case_insensitive() {
        assert_eq!(lookup_performance_score("rtx 4090", 24), 35000);
        assert_eq!(lookup_performance_score("Rtx 3060", 12), 10000);
    }

    #[test]
    fn test_lookup_performance_score_substring_match() {
        // "GeForce RTX 4090" contains "RTX 4090"
        assert_eq!(lookup_performance_score("GeForce RTX 4090", 24), 35000);
        // "NVIDIA RTX 3060" contains "RTX 3060"
        assert_eq!(lookup_performance_score("NVIDIA RTX 3060", 12), 10000);
    }

    #[test]
    fn test_lookup_performance_score_partial_keyword() {
        // "Tesla T4" should match "T4" via keyword matching
        assert_eq!(lookup_performance_score("Tesla T4", 16), 8000);
        // "Quadro RTX 4070" should match "RTX 4070"
        assert_eq!(lookup_performance_score("Quadro RTX 4070", 12), 18000);
    }

    #[test]
    fn test_lookup_performance_score_unknown_gpu() {
        // Unknown GPU with 16GB VRAM should use heuristic
        let score = lookup_performance_score("Unknown GPU XYZ", 16);
        assert_eq!(score, 6400); // 16 * 400
    }

    #[test]
    fn test_lookup_performance_score_unknown_no_vram() {
        let score = lookup_performance_score("Unknown GPU", 0);
        assert_eq!(score, 5000);
    }

    #[test]
    fn test_normalize_apple_gpu_name() {
        assert_eq!(normalize_apple_gpu_name("Apple M2 Max"), "Apple M2 Max");
        assert_eq!(normalize_apple_gpu_name("M2 Max"), "Apple M2 Max");
        assert_eq!(normalize_apple_gpu_name("M1 Pro"), "Apple M1 Pro");
    }

    #[test]
    fn test_gpu_benchmarks_sanity() {
        // Ensure all benchmark entries have reasonable values
        for (name, vram, score) in GPU_BENCHMARKS {
            assert!(!name.is_empty(), "GPU name should not be empty");
            assert!(*vram > 0, "VRAM should be > 0 for {}", name);
            assert!(*score > 0, "Performance score should be > 0 for {}", name);
            // Score should roughly scale with VRAM (at least 100 per GB)
            assert!(
                *score >= (*vram as u32) * 100,
                "Score {} too low for {} with {}GB VRAM",
                score,
                name,
                vram
            );
        }
    }
}
