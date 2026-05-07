use crate::hardware;
use crate::storage::ProviderConfig;
use eframe::egui;
use rfd::FileDialog;
use std::sync::Arc;
use std::sync::atomic::{AtomicBool, Ordering};
use tokio::runtime::Runtime;

pub fn run_gui() -> Result<(), eframe::Error> {
    let options = eframe::NativeOptions {
        viewport: egui::ViewportBuilder::default()
            .with_inner_size([650.0, 600.0])
            .with_min_inner_size([400.0, 400.0]),
        ..Default::default()
    };
    eframe::run_native(
        "IM-Cloud Provider",
        options,
        Box::new(|cc| Box::new(ImCloudApp::new(cc))),
    )
}

struct ImCloudApp {
    config: ProviderConfig,
    is_running: bool,
    should_stop: Arc<AtomicBool>,
    task_finished: Arc<AtomicBool>,
    log_output: String,
    log_rx: crossbeam_channel::Receiver<String>,
    log_tx: crossbeam_channel::Sender<String>,
    runtime: Arc<Runtime>,
    gpu_detected: bool,
    detect_status: String,
}

impl ImCloudApp {
    fn new(_cc: &eframe::CreationContext<'_>) -> Self {
        let (log_tx, log_rx) = crossbeam_channel::unbounded();
        let mut config = ProviderConfig::load();

        // Auto-detect GPU on first launch (when config still has defaults)
        let mut gpu_detected = false;
        let mut detect_status = String::new();
        let is_default_gpu = config.gpu_model == "RTX 3060" && config.vram_gb == 12 && config.performance_score == 10000;
        if is_default_gpu {
            match hardware::detect_gpu() {
                Some(info) => {
                    log::info!("Auto-detected GPU: {} ({}GB, score {})", info.gpu_model, info.vram_gb, info.performance_score);
                    detect_status = format!("✓ Detected: {} ({}GB)", info.gpu_model, info.vram_gb);
                    config.gpu_model = info.gpu_model;
                    config.vram_gb = info.vram_gb;
                    config.performance_score = info.performance_score;
                    if let Err(e) = config.save() {
                        log::warn!("Failed to save auto-detected config: {}", e);
                    }
                    gpu_detected = true;
                }
                None => {
                    detect_status = "⚠ No GPU detected — fill in manually".to_string();
                }
            }
        }

        Self {
            config,
            is_running: false,
            should_stop: Arc::new(AtomicBool::new(false)),
            task_finished: Arc::new(AtomicBool::new(false)),
            log_output: String::new(),
            log_rx,
            log_tx,
            runtime: Arc::new(Runtime::new().unwrap()),
            gpu_detected,
            detect_status,
        }
    }

    fn append_log(&mut self, msg: &str) {
        self.log_output.push_str(msg);
        self.log_output.push('\n');
    }

    fn save_config(&self) {
        if let Err(e) = self.config.save() {
            log::warn!("Failed to save config: {}", e);
        }
    }
}

impl eframe::App for ImCloudApp {
    fn update(&mut self, ctx: &egui::Context, _frame: &mut eframe::Frame) {
        // Drain logs
        while let Ok(msg) = self.log_rx.try_recv() {
            self.append_log(&msg);
        }

        // Detect when the async task has finished and reset running state
        if self.is_running && self.task_finished.load(Ordering::SeqCst) {
            self.is_running = false;
            self.task_finished.store(false, Ordering::SeqCst);
        }

        egui::CentralPanel::default().show(ctx, |ui| {
            ui.heading("IM-Cloud GPU Provider Node");
            ui.separator();

            egui::ScrollArea::vertical().show(ui, |ui| {
                // ── Dashboard Account ──────────────────────────
                ui.group(|ui| {
                    ui.label(egui::RichText::new("Dashboard Account").strong());
                    ui.horizontal(|ui| {
                        ui.label("Token:");
                        let token_hint = if self.config.dashboard_token.is_empty() {
                            "Paste your dashboard JWT token here".to_string()
                        } else {
                            format!("{}...{}", &self.config.dashboard_token[..10.min(self.config.dashboard_token.len())], &self.config.dashboard_token[self.config.dashboard_token.len().saturating_sub(6)..])
                        };
                        let prev = self.config.dashboard_token.clone();
                        ui.add(egui::TextEdit::singleline(&mut self.config.dashboard_token).hint_text(token_hint).password(true).desired_width(400.0));
                        if self.config.dashboard_token != prev {
                            self.save_config();
                        }
                    });
                    ui.add_space(2.0);
                    ui.label(egui::RichText::new("Get your token from the dashboard → My Nodes → Connect Provider").small().color(egui::Color32::GRAY));
                });

                // ── Configuration ──────────────────────────────
                ui.group(|ui| {
                    ui.label(egui::RichText::new("Configuration").strong());
                    ui.horizontal(|ui| {
                        ui.label("Keypair Path:");
                        let prev = self.config.keypair_path.clone();
                        ui.text_edit_singleline(&mut self.config.keypair_path);
                        if self.config.keypair_path != prev { self.save_config(); }
                        if ui.button("Browse...").clicked() {
                            if let Some(path) = FileDialog::new()
                                .add_filter("JSON", &["json"])
                                .pick_file() {
                                self.config.keypair_path = path.display().to_string();
                                self.save_config();
                            }
                        }
                    });
                });

                // ── Hardware ───────────────────────────────────
                ui.group(|ui| {
                    ui.label(egui::RichText::new("Hardware").strong());

                    ui.horizontal(|ui| {
                        if ui.button("🔍 Auto Detect").clicked() {
                            match hardware::detect_gpu() {
                                Some(info) => {
                                    self.config.gpu_model = info.gpu_model.clone();
                                    self.config.vram_gb = info.vram_gb;
                                    self.config.performance_score = info.performance_score;
                                    self.gpu_detected = true;
                                    self.detect_status = format!("✓ Detected: {} ({}GB)", info.gpu_model, info.vram_gb);
                                    self.save_config();
                                    self.append_log(&format!("GPU auto-detected: {} ({}GB, score {})", info.gpu_model, info.vram_gb, info.performance_score));
                                }
                                None => {
                                    self.detect_status = "✗ No GPU detected".to_string();
                                    self.append_log("GPU auto-detection failed. Make sure nvidia-smi or rocm-smi is available.");
                                }
                            }
                        }
                        if !self.detect_status.is_empty() {
                            let color = if self.gpu_detected {
                                egui::Color32::GREEN
                            } else {
                                egui::Color32::YELLOW
                            };
                            ui.label(egui::RichText::new(&self.detect_status).small().color(color));
                        }
                    });

                    ui.add_space(4.0);

                    ui.horizontal(|ui| {
                        ui.label("GPU Model:");
                        let prev = self.config.gpu_model.clone();
                        ui.text_edit_singleline(&mut self.config.gpu_model);
                        if self.config.gpu_model != prev { self.save_config(); }
                    });
                    ui.horizontal(|ui| {
                        ui.label("VRAM (GB):");
                        let prev = self.config.vram_gb;
                        ui.add(egui::DragValue::new(&mut self.config.vram_gb).speed(1.0));
                        if self.config.vram_gb != prev { self.save_config(); }
                    });
                    ui.horizontal(|ui| {
                        ui.label("Performance Score:");
                        let prev = self.config.performance_score;
                        ui.add(egui::DragValue::new(&mut self.config.performance_score).speed(100.0));
                        if self.config.performance_score != prev { self.save_config(); }
                    });
                });

                // ── Inference Worker ───────────────────────────
                ui.group(|ui| {
                    ui.label(egui::RichText::new("Inference Worker").strong());
                    ui.horizontal(|ui| {
                        ui.label("Minimum Bounty:");
                        let prev = self.config.min_bounty;
                        ui.add(egui::DragValue::new(&mut self.config.min_bounty).speed(10.0));
                        if self.config.min_bounty != prev { self.save_config(); }
                    });

                    ui.add_space(4.0);

                    ui.horizontal(|ui| {
                        if !self.is_running {
                            let can_start = !self.config.dashboard_token.is_empty();
                            if ui.add_enabled(can_start, egui::Button::new("▶  Start Listening")).clicked() {
                                self.is_running = true;
                                self.should_stop.store(false, Ordering::SeqCst);
                                self.append_log("Starting provider node...");

                                let log_tx = self.log_tx.clone();
                                let relay = self.config.relay_url.clone();
                                let rpc = self.config.rpc_url.clone();
                                let kp = self.config.keypair_path.clone();
                                let min_bounty = self.config.min_bounty;
                                let token = self.config.dashboard_token.clone();
                                let gpu_model = self.config.gpu_model.clone();
                                let vram_gb = self.config.vram_gb;
                                let perf_score = self.config.performance_score;
                                let should_stop = self.should_stop.clone();
                                let task_finished = self.task_finished.clone();
                                let ctx_clone = ctx.clone();

                                self.runtime.spawn(async move {
                                    match crate::commands::listen_with_stop(&relay, &rpc, &kp, min_bounty, Some(&token), &gpu_model, vram_gb, perf_score, &should_stop, Some(log_tx.clone())).await {
                                        Ok(_) => {
                                            let _ = log_tx.send("Node stopped.".to_string());
                                        }
                                        Err(e) => {
                                            let _ = log_tx.send(format!("Node error: {}", e));
                                        }
                                    }
                                    task_finished.store(true, Ordering::SeqCst);
                                    ctx_clone.request_repaint();
                                });
                            }
                            if !can_start {
                                ui.label(egui::RichText::new("⚠ Paste your dashboard token above to start").small().color(egui::Color32::YELLOW));
                            }
                        } else {
                            let is_stopping = self.should_stop.load(Ordering::SeqCst);
                            if is_stopping {
                                ui.label(egui::RichText::new("● Stopping…").color(egui::Color32::YELLOW));
                            } else if ui.button("⏹  Stop").clicked() {
                                self.should_stop.store(true, Ordering::SeqCst);
                                self.append_log("Stopping provider node...");
                            }
                            if !is_stopping {
                                ui.label(egui::RichText::new("● Running").color(egui::Color32::GREEN));
                            }
                        }
                    });
                });

                ui.separator();
                ui.label("Log Output:");
                egui::ScrollArea::vertical().id_source("log_scroll").max_height(200.0).stick_to_bottom(true).show(ui, |ui| {
                    ui.add_sized(ui.available_size(), egui::TextEdit::multiline(&mut self.log_output.as_str()).interactive(false));
                });
            });
        });
    }
}
