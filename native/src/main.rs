#![windows_subsystem = "windows"]
slint::slint! {export {App, Mini, Spot} from "src/ui.slint";}
mod audio;
mod capture;
mod net;
use serde_json::{json, Value};
use slint::{
    ComponentHandle, Image, ModelRc, Rgba8Pixel, SharedPixelBuffer, SharedString, VecModel,
};
use std::{
    cell::RefCell,
    rc::Rc,
    sync::{
        atomic::{AtomicBool, Ordering},
        Arc,
    },
    time::Duration,
};
const PREFIX: &str = "https://orbita-grifo.onrender.com/?grupo=";
fn model(items: Vec<SharedString>) -> ModelRc<SharedString> {
    ModelRc::new(VecModel::from(items))
}
fn refresh(ui: &App) -> Vec<capture::Target> {
    let w = capture::windows();
    let mut labels: Vec<SharedString> = w.iter().map(|x| x.name.clone().into()).collect();
    ui.set_sources(model(labels.clone()));
    labels[0] = "Sem áudio interno".into();
    ui.set_apps(model(labels));
    w
}
#[derive(Default)]
struct Session {
    link: Option<net::Link>,
    mic: Option<cpal::Stream>,
    output: Option<cpal::Stream>,
    sharing: Option<Arc<AtomicBool>>,
    mix: audio::Shared,
    id: String,
    users: Vec<String>,
    last_owner: String,
}
impl Session {
    fn send(&self, v: Value) {
        if let Some(link) = &self.link {
            let _ = link.commands.send(v);
        }
    }
    fn stop(&mut self, ui: &App) {
        if let Some(r) = self.sharing.take() {
            r.store(false, Ordering::Release)
        }
        ui.set_sharing(false)
    }
    fn clear(&mut self, ui: &App, mini: &Mini) {
        self.stop(ui);
        self.link = None;
        self.mic = None;
        self.output = None;
        self.users.clear();
        self.last_owner.clear();
        self.mix = Default::default();
        ui.set_chat("".into());
        ui.set_joined(false);
        ui.set_mic(false);
        ui.set_watching(false);
        ui.set_picture(Image::default());
        mini.set_picture(Image::default());
        let _ = mini.hide();
        ui.set_users(model(vec![]));
        ui.set_status("Fora da chamada".into());
    }
    fn volume(&self, ui: &App, i: i32) {
        let m = self.mix.lock().unwrap();
        let v = |slot| {
            self.users
                .get(i as usize)
                .and_then(|id| m.levels.get(&format!("{id}/{slot}")))
                .copied()
                .unwrap_or(1.)
                * 100.
        };
        ui.set_level(v(0));
        ui.set_game(v(3));
    }
}
fn main() -> Result<(), slint::PlatformError> {
    let app = App::new()?;
    let mini = Rc::new(Mini::new()?);
    let mut windows = refresh(&app);
    let inputs = audio::devices(true);
    let outputs = audio::devices(false);
    app.set_inputs(model(audio::names(&inputs)));
    app.set_outputs(model(audio::names(&outputs)));
    let state = Rc::new(RefCell::new(Session::default()));
    let s = state.clone();
    let seating = state.clone();
    app.on_seat(move |i| seating.borrow().send(json!(["seat", i])));
    let maps: Value =
        serde_json::from_str(include_str!("../../phone/assets/layout.json")).expect("layout");
    app.on_send(move |text| {
        if !text.trim().is_empty() {
            s.borrow().send(json!(["message", text.as_str()]));
        }
    });
    let s = state.clone();
    let u = app.as_weak();
    app.on_select_user(move |i| s.borrow().volume(&u.unwrap(), i));
    let s = state.clone();
    app.on_gain(move |i, a, b| {
        let s = s.borrow();
        if let Some(id) = s.users.get(i as usize) {
            let mut m = s.mix.lock().unwrap();
            m.levels.insert(format!("{id}/0"), a / 100.);
            m.levels.insert(format!("{id}/3"), b / 100.);
        }
    });
    let s = state.clone();
    let u = app.as_weak();
    let floating = mini.clone();
    let windows = RefCell::new(std::mem::take(&mut windows));
    app.on_action(move |action| {
        let ui = u.unwrap();
        let mut s = s.borrow_mut();
        let output = || outputs.get((ui.get_output() - 1) as usize);
        match action.as_str() {
            "new" | "join" => {
                if action == "new" {
                    let mut bytes = [0; 16];
                    if getrandom::getrandom(&mut bytes).is_err() {
                        return;
                    }
                    ui.set_url(
                        format!("{PREFIX}{:032x}&sala=cine", u128::from_le_bytes(bytes)).into(),
                    )
                }
                let url = ui.get_url();
                let short = url.trim().strip_prefix("https://orbita-grifo.onrender.com/")
                    .or_else(||url.trim().strip_prefix("concordsky://"))
                    .and_then(|path|path.split_once('/'))
                    .filter(|(kind, code)| matches!(*kind,"invite"|"call"|"hotel") && code.len()==16 && code.bytes().all(|b|b.is_ascii_alphanumeric()||b==b'-'||b==b'_'));
                let Some((group, room)) = url
                    .trim()
                    .strip_prefix(PREFIX)
                    .and_then(|x| x.split_once("&sala=")).or(short)
                else {
                    ui.set_status("Cole o convite completo do Concord Sky".into());
                    return;
                };
                if short.is_none() && (group.len() < 8
                    || room.is_empty()
                    || [group, room].iter().any(|x| {
                        x.len() > 50
                            || !x
                                .bytes()
                                .all(|b| b.is_ascii_lowercase() || b.is_ascii_digit() || b == b'-')
                    }))
                {
                    ui.set_status("Convite inválido".into());
                    return;
                }
                s.clear(&ui, &floating);
                s.output = audio::output(output(), s.mix.clone());
                s.link = Some(net::Link::open(
                    group.into(),
                    room.into(),
                    ui.get_name().to_string(),
                    s.mix.clone(),
                ));
                ui.set_status("Conectando…".into());
            }
            "copy" => {
                if arboard::Clipboard::new()
                    .and_then(|mut c| c.set_text(ui.get_url().to_string()))
                    .is_ok()
                {
                    ui.set_status("Link copiado".into());
                }
            }
            "refresh" => {
                *windows.borrow_mut() = refresh(&ui);
            }
            "exit" => s.clear(&ui, &floating),
            "output" => {
                s.output = audio::output(output(), s.mix.clone());
                if s.output.is_none() {
                    ui.set_status("Saída indisponível".into());
                }
            }
            _ if !ui.get_joined() => ui.set_status("Entre em uma sala primeiro".into()),
            "input" if s.mic.is_none() => {}
            "mic" | "input" => {
                if action == "mic" && s.mic.is_some() {
                    s.mic = None
                } else {
                    s.mic = audio::input(
                        inputs.get((ui.get_input() - 1) as usize),
                        s.link.as_ref().unwrap().media.clone(),
                    );
                    if s.mic.is_none() {
                        ui.set_status("Microfone indisponível".into());
                    }
                }
                ui.set_mic(s.mic.is_some());
                s.send(json!(["profile",{"mic":s.mic.is_some()}]));
            }
            "mini" => {
                if ui.get_watching() {
                    let _ = floating.show();
                } else {
                    ui.set_status("Aguardando transmissão".into());
                }
            }
            "stop" => {
                s.stop(&ui);
                s.send(json!(["media", null]));
            }
            "share" => {
                let list = windows.borrow();
                let Some(t) = list.get(ui.get_source() as usize).cloned() else {
                    return;
                };
                let pid = list.get(ui.get_audio() as usize).map_or(0, |w| w.pid);
                if unsafe { capture::grab(&t) }.is_none() {
                    ui.set_status("Fonte indisponível. Selecione outra.".into());
                    return;
                }
                s.stop(&ui);
                let flag = Arc::new(AtomicBool::new(true));
                s.sharing = Some(flag.clone());
                let link = s.link.as_ref().unwrap();
                let tx = link.media.clone();
                let frame = link.frame.clone();
                if pid != 0 {
                    let a = tx.clone();
                    let f = flag.clone();
                    let weak = ui.as_weak();
                    std::thread::spawn(move || {
                        if unsafe { capture::sound(pid, a, f) }.is_err() {
                            let _ = weak.upgrade_in_event_loop(|ui| {
                                ui.set_status("Captura de som indisponível".into())
                            });
                        }
                    });
                }
                std::thread::spawn(move || {
                    while flag.load(Ordering::Acquire) {
                        if let Some(b) = unsafe { capture::grab(&t) } {
                            if !flag.load(Ordering::Acquire) {
                                break;
                            }
                            if let Ok(im) = image::load_from_memory(&b) {
                                *frame.lock().unwrap() = Some(im.to_rgba8());
                            }
                            let _ = tx.try_send((2, b));
                        }
                        std::thread::sleep(Duration::from_millis(145));
                    }
                });
                ui.set_sharing(true);
                s.send(json!(["media",{"type":"screen"}]));
            }
            _ => {}
        }
    });
    let timer = slint::Timer::default();
    let weak = app.as_weak();
    timer.start(
        slint::TimerMode::Repeated,
        Duration::from_millis(55),
        move || {
            let ui = weak.unwrap();
            let mut s = state.borrow_mut();
            loop {
                let Some(link) = s.link.as_ref() else { return };
                let a = match link.events.try_recv() {
                    Ok(a) => a,
                    Err(std::sync::mpsc::TryRecvError::Empty) => break,
                    Err(_) => {
                        s.clear(&ui, &mini);
                        ui.set_status("Desconectado. Entre novamente.".into());
                        return;
                    }
                };
                match a[0].as_str().unwrap_or_default() {
                    "id" => s.id = a[1].as_str().unwrap_or_default().into(),
                    "errorMsg" => ui.set_status(a[1].as_str().unwrap_or_default().into()),
                    "state" => {
                        let room = &a[1];
                        let Some(users) = room["people"].as_object() else {
                            continue;
                        };
                        ui.set_joined(true);
                        let cinema = room["scene"] == 1 && room["mode"] == "scene";
                        ui.set_has_film(cinema);
                        if cinema {
                            let mut spots = Vec::new();
                            for i in 0..18usize {
                                let user = users.values().find(|p| p["seat"] == i);
                                let who = user.and_then(|p| p["name"].as_str()).unwrap_or("");
                                let value =
                                    |k: &str| user.and_then(|p| p[k].as_i64()).unwrap_or(0) as i32;
                                spots.push(Spot {
                                    px: maps[1][3 + i / 6][i % 6].as_f64().unwrap() as f32 / 1536.,
                                    py: maps[1][6 + i / 6].as_f64().unwrap() as f32 / 1024.,
                                    size: (104. + 14. * (i / 6) as f32) / 1536.,
                                    who: who.into(),
                                    coat: value("avatar"),
                                    outfit: value("shirt") + 6 * value("hat"),
                                });
                            }
                            ui.set_audience(ModelRc::new(VecModel::from(spots)));
                        }
                        ui.set_status(
                            format!(
                                "{}  •  {}/{}  •  {}",
                                room["name"].as_str().unwrap_or("Sala"),
                                users.len(),
                                room["capacity"].as_u64().unwrap_or(8),
                                if s.output.is_none() {
                                    "Sem saída"
                                } else {
                                    "Via servidor"
                                }
                            )
                            .into(),
                        );
                        let ids: Vec<String> =
                            users.keys().filter(|k| **k != s.id).cloned().collect();
                        if ids != s.users {
                            ui.set_users(model(
                                ids.iter()
                                    .map(|x| users[x]["name"].as_str().unwrap_or("Pessoa").into())
                                    .collect(),
                            ));
                            s.users = ids;
                            s.volume(&ui, 0);
                        }
                        if let Some(messages) = room["chat"].as_array() {
                            ui.set_chat(
                                messages
                                    .iter()
                                    .rev()
                                    .take(15)
                                    .map(|m| {
                                        format!(
                                            "{}   ·   {}",
                                            m["name"].as_str().unwrap_or(""),
                                            m["text"].as_str().unwrap_or("")
                                        )
                                    })
                                    .collect::<Vec<_>>()
                                    .join("\n")
                                    .into(),
                            );
                        }
                        let owner = room["media"]["owner"].as_str().unwrap_or("");
                        if owner != s.last_owner {
                            ui.set_picture(Image::default());
                            mini.set_picture(Image::default());
                            ui.set_watching(false);
                            let _ = mini.hide();
                            s.last_owner = owner.into();
                        }
                        if owner != s.id && s.sharing.is_some() {
                            s.stop(&ui)
                        }
                    }
                    _ => {}
                }
            }
            if !s.last_owner.is_empty() {
                if let Some(im) = s.link.as_ref().unwrap().frame.lock().unwrap().take() {
                    let pic = Image::from_rgba8(SharedPixelBuffer::<Rgba8Pixel>::clone_from_slice(
                        im.as_raw(),
                        im.width(),
                        im.height(),
                    ));
                    ui.set_picture(pic.clone());
                    mini.set_picture(pic);
                    ui.set_watching(true);
                }
            }
        },
    );
    app.run()
}
