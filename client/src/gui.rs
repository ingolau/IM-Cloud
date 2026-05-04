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
    relay_url: String,
    rpc_url: String,
    keypair_path: String,
    dashboard_token: String,
    gpu_model: String,
    vram_gb: u8,
    performance_score: u32,
    min_bounty: u64,

    is_running: bool,
    should_stop: Arc<AtomicBool>,
    log_output: String,

    // We use a channel to receive logs from the background worker
    log_rx: crossbeam_channel::Receiver<String>,
    log_tx: crossbeam_channel::Sender<String>,

    runtime: Arc<Runtime>,
}

impl ImCloudApp {
    fn new(_cc: &eframe::CreationContext<'_>) -> Self {
        let (log_tx, log_rx) = crossbeam_channel::unbounded();
        Self {
            relay_url: "http://localhost:3001".to_string(),
            rpc_url: "http://127.0.0.1:8899".to_string(),
            keypair_path: "provider_keypair.json".to_string(),
            dashboard_token: String::new(),
            gpu_model: "RTX 3060".to_string(),
            vram_gb: 12,
            performance_score: 10000,
            min_bounty: 0,
            is_running: false,
            should_stop: Arc::new(AtomicBool::new(false)),
            log_output: String::new(),
            log_rx,
            log_tx,
            runtime: Arc::new(Runtime::new().unwrap()),
        }
    }

    fn append_log(&mut self, msg: &str) {
        self.log_output.push_str(msg);
        self.log_output.push('\n');
    }
}

impl eframe::App for ImCloudApp {
    fn update(&mut self, ctx: &egui::Context, _frame: &mut eframe::Frame) {
        // Drain logs
        while let Ok(msg) = self.log_rx.try_recv() {
            self.append_log(&msg);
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
                        let token_hint = if self.dashboard_token.is_empty() {
                            "Paste your dashboard JWT token here".to_string()
                        } else {
                            format!("{}...{}", &self.dashboard_token[..10.min(self.dashboard_token.len())], &self.dashboard_token[self.dashboard_token.len().saturating_sub(6)..])
                        };
                        ui.add(egui::TextEdit::singleline(&mut self.dashboard_token).hint_text(token_hint).password(true).desired_width(400.0));
                    });
                    ui.add_space(2.0);
                    ui.label(egui::RichText::new("Get your token from the dashboard → My Nodes → Connect Provider").small().color(egui::Color32::GRAY));
                });

                // ── Configuration ──────────────────────────────
                ui.group(|ui| {
                    ui.label(egui::RichText::new("Configuration").strong());
                    ui.horizontal(|ui| {
                        ui.label("Relay URL:");
                        ui.text_edit_singleline(&mut self.relay_url);
                    });
                    ui.horizontal(|ui| {
                        ui.label("RPC URL:");
                        ui.text_edit_singleline(&mut self.rpc_url);
                    });
                    ui.horizontal(|ui| {
                        ui.label("Keypair Path:");
                        ui.text_edit_singleline(&mut self.keypair_path);
                        if ui.button("Browse...").clicked() {
                            if let Some(path) = FileDialog::new()
                                .add_filter("JSON", &["json"])
                                .pick_file() {
                                self.keypair_path = path.display().to_string();
                            }
                        }
                    });
                });

                // ── Hardware ───────────────────────────────────
                ui.group(|ui| {
                    ui.label(egui::RichText::new("Hardware").strong());
                    ui.horizontal(|ui| {
                        ui.label("GPU Model:");
                        ui.text_edit_singleline(&mut self.gpu_model);
                    });
                    ui.horizontal(|ui| {
                        ui.label("VRAM (GB):");
                        ui.add(egui::DragValue::new(&mut self.vram_gb).speed(1.0));
                    });
                    ui.horizontal(|ui| {
                        ui.label("Performance Score:");
                        ui.add(egui::DragValue::new(&mut self.performance_score).speed(100.0));
                    });
                });

                // ── Inference Worker ───────────────────────────
                ui.group(|ui| {
                    ui.label(egui::RichText::new("Inference Worker").strong());
                    ui.horizontal(|ui| {
                        ui.label("Minimum Bounty:");
                        ui.add(egui::DragValue::new(&mut self.min_bounty).speed(10.0));
                    });

                    ui.add_space(4.0);

                    ui.horizontal(|ui| {
                        if !self.is_running {
                            let can_start = !self.dashboard_token.is_empty();
                            if ui.add_enabled(can_start, egui::Button::new("▶  Start Listening")).clicked() {
                                self.is_running = true;
                                self.should_stop.store(false, Ordering::SeqCst);
                                self.append_log("Starting provider node...");

                                let log_tx = self.log_tx.clone();
                                let relay = self.relay_url.clone();
                                let rpc = self.rpc_url.clone();
                                let kp = self.keypair_path.clone();
                                let min_bounty = self.min_bounty;
                                let token = self.dashboard_token.clone();
                                let should_stop = self.should_stop.clone();
                                let ctx_clone = ctx.clone();

                                self.runtime.spawn(async move {
                                    match crate::commands::listen_with_stop(&relay, &rpc, &kp, min_bounty, Some(&token), &should_stop).await {
                                        Ok(_) => {
                                            let _ = log_tx.send("Node stopped.".to_string());
                                        }
                                        Err(e) => {
                                            let _ = log_tx.send(format!("Node error: {}", e));
                                        }
                                    }
                                    ctx_clone.request_repaint();
                                });
                            }
                            if !can_start {
                                ui.label(egui::RichText::new("⚠ Paste your dashboard token above to start").small().color(egui::Color32::YELLOW));
                            }
                        } else {
                            if ui.button("⏹  Stop").clicked() {
                                self.should_stop.store(true, Ordering::SeqCst);
                                self.append_log("Stopping provider node...");
                            }
                            ui.label(egui::RichText::new("● Running").color(egui::Color32::GREEN));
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
