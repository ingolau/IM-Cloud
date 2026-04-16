use eframe::egui;
use rfd::FileDialog;
use std::sync::Arc;
use tokio::runtime::Runtime;

pub fn run_gui() -> Result<(), eframe::Error> {
    let options = eframe::NativeOptions {
        viewport: egui::ViewportBuilder::default()
            .with_inner_size([600.0, 500.0])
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
    gpu_model: String,
    vram_gb: u8,
    performance_score: u32,
    min_bounty: u64,
    
    is_running: bool,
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
            gpu_model: "RTX 3060".to_string(),
            vram_gb: 12,
            performance_score: 10000,
            min_bounty: 0,
            is_running: false,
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
                ui.group(|ui| {
                    ui.label("Configuration");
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

                ui.group(|ui| {
                    ui.label("Hardware Registration");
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
                    if ui.button("Register Hardware On-Chain").clicked() {
                        self.append_log("Registering hardware...");
                        let log_tx = self.log_tx.clone();
                        let rpc = self.rpc_url.clone();
                        let kp = self.keypair_path.clone();
                        let gpu = self.gpu_model.clone();
                        let vram = self.vram_gb;
                        let perf = self.performance_score;
                        let ctx_clone = ctx.clone();
                        
                        self.runtime.spawn(async move {
                            match crate::commands::register(&rpc, &kp, &gpu, vram, perf).await {
                                Ok(_) => {
                                    let _ = log_tx.send("Hardware registered successfully!".to_string());
                                }
                                Err(e) => {
                                    let _ = log_tx.send(format!("Registration failed: {}", e));
                                }
                            }
                            ctx_clone.request_repaint();
                        });
                    }
                });

                ui.group(|ui| {
                    ui.label("Inference Worker");
                    ui.horizontal(|ui| {
                        ui.label("Minimum Bounty:");
                        ui.add(egui::DragValue::new(&mut self.min_bounty).speed(10.0));
                    });

                    ui.horizontal(|ui| {
                        if !self.is_running {
                            if ui.button("Start Listening").clicked() {
                                self.is_running = true;
                                self.append_log("Starting provider node...");
                                
                                let log_tx = self.log_tx.clone();
                                let relay = self.relay_url.clone();
                                let rpc = self.rpc_url.clone();
                                let kp = self.keypair_path.clone();
                                let min_bounty = self.min_bounty;
                                let ctx_clone = ctx.clone();

                                self.runtime.spawn(async move {
                                    // Ideally, we'd hook up a way to stop it, but for simplicity we just run it.
                                    match crate::commands::listen(&relay, &rpc, &kp, min_bounty).await {
                                        Ok(_) => {
                                            let _ = log_tx.send("Node stopped gracefully.".to_string());
                                        }
                                        Err(e) => {
                                            let _ = log_tx.send(format!("Node error: {}", e));
                                        }
                                    }
                                    ctx_clone.request_repaint();
                                });
                            }
                        } else {
                            // Stop not easily implemented without refactoring listen loop, 
                            // so we just show it's running
                            ui.label(egui::RichText::new("Node is running...").color(egui::Color32::GREEN));
                            ui.label("Restart the app to stop.");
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
