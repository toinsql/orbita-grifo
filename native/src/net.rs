use crate::audio::*;
use serde_json::{json, Value};
use std::{
    sync::{mpsc::*, Arc, Mutex},
    time::Duration,
};
use tungstenite::{stream::MaybeTlsStream, Message};
pub struct Link {
    pub events: Receiver<Value>,
    pub commands: Sender<Value>,
    pub media: Tx,
    pub frame: Arc<Mutex<Option<image::RgbaImage>>>,
}
impl Link {
    pub fn open(group: String, room: String, name: String, mix: Shared) -> Self {
        let (out, events) = channel();
        let (commands, cmd) = channel::<Value>();
        let (media, packets) = sync_channel::<(usize, Vec<u8>)>(8);
        let frame = Arc::new(Mutex::new(None));
        let screen = frame.clone();
        std::thread::spawn(move || {
            let run = || -> Result<(), Box<dyn std::error::Error>> {
                let (mut ws, _) = tungstenite::connect(
                    "wss://orbita-grifo.onrender.com/api/room?EIO=4&transport=websocket",
                )?;
                if let MaybeTlsStream::Rustls(s) = ws.get_mut() {
                    s.sock.set_read_timeout(Some(Duration::from_millis(8)))?;
                    s.sock.set_write_timeout(Some(Duration::from_secs(5)))?;
                    s.sock.set_nodelay(true)?;
                }
                let mut me = String::new();
                let mut targets = Vec::<String>::new();
                let mut meta = Value::Null;
                let mut owner = String::new();
                let mut mic = false;
                loop {
                    loop {
                        match cmd.try_recv() {
                            Ok(a) => {
                                if a[0] == "profile" {
                                    mic = a[1]["mic"] == true
                                }
                                ws.send(Message::text(format!("42{a}")))?
                            }
                            Err(TryRecvError::Disconnected) => {
                                ws.close(None)?;
                                return Ok(());
                            }
                            Err(_) => break,
                        }
                    }
                    for (i, b) in packets.try_iter().take(6) {
                        if targets.is_empty() || if i == 0 { !mic } else { owner != me } {
                            continue;
                        }
                        let hdr = json!(["frame",{"ids":targets,"i":i,"data":{"_placeholder":true,"num":0}}]);
                        ws.write(Message::text(format!("451-{hdr}")))?;
                        ws.send(Message::Binary(b.into()))?;
                    }
                    match ws.read() {
                        Err(tungstenite::Error::Io(e))
                            if matches!(
                                e.kind(),
                                std::io::ErrorKind::WouldBlock | std::io::ErrorKind::TimedOut
                            ) =>
                        {
                            continue
                        }
                        Err(e) => return Err(e.into()),
                        Ok(Message::Text(s)) => {
                            if s == "2" {
                                ws.send(Message::text("3"))?
                            } else if s.starts_with('0') {
                                ws.send(Message::text("40"))?
                            } else if let Some(data) = s.strip_prefix("40") {
                                me = serde_json::from_str::<Value>(data)?["sid"]
                                    .as_str()
                                    .ok_or("sid")?
                                    .to_owned();
                                out.send(json!(["id", me]))?;
                                if group.len()<8 {
                                    ws.send(Message::text(format!("42{}", json!(["links:accept",group,room]))))?;
                                    continue;
                                }
                                ws.send(Message::text(format!(
                                    "42{}",
                                    json!(["init",group,{"name":name,"avatar":2,"identity":identity()}])
                                )))?;
                                ws.send(Message::text(format!("42{}", json!(["join", room]))))?;
                            } else if let Some(data) = s.strip_prefix("451-") {
                                meta = serde_json::from_str::<Value>(data)?[1].take()
                            } else if let Some(data) = s.strip_prefix("42") {
                                let a: Value = serde_json::from_str(data)?;
                                if a[0]=="links:accepted"{
                                    let dest=&a[1];
                                    ws.send(Message::text(format!("42{}",json!(["init",dest["group"],{"name":name,"avatar":2,"identity":identity()}]))))?;
                                    ws.send(Message::text(format!("42{}",json!(["join",dest["room"],dest["ticket"]]))))?;
                                }
                                if a[0] == "state" {
                                    let next: Vec<String> = a[1]["people"]
                                        .as_object()
                                        .ok_or("people")?
                                        .keys()
                                        .filter(|x| **x != me)
                                        .cloned()
                                        .collect();
                                    for id in &next {
                                        if !targets.contains(id) {
                                            ws.send(Message::text(format!(
                                                "42{}",
                                                json!(["signal",{"to":id,"fallback":true}])
                                            )))?
                                        }
                                    }
                                    targets = next;
                                    let next_owner = a[1]["media"]["owner"]
                                        .as_str()
                                        .unwrap_or_default()
                                        .to_owned();
                                    let mut m = mix.lock().unwrap();
                                    m.queues.retain(|key, _| {
                                        targets.iter().any(|id| {
                                            key == &format!("{id}/0")
                                                || (key == &format!("{id}/3") && id == &next_owner)
                                        })
                                    });
                                    owner = next_owner;
                                }
                                if a[0] == "state" || a[0] == "errorMsg" {
                                    out.send(a)?
                                }
                            }
                        }
                        Ok(Message::Binary(data)) => {
                            let h = meta.take();
                            let id = h["from"].as_str().unwrap_or_default();
                            if !targets.iter().any(|x| x == id) {
                                continue;
                            }
                            match h["i"].as_u64() {
                                Some(i @ (0 | 3)) if i == 0 || id == owner => {
                                    mix.lock().unwrap().push(format!("{id}/{i}"), &data)
                                }
                                Some(2) if id == owner && data.len() <= 180000 => {
                                    let mut reader = image::ImageReader::with_format(
                                        std::io::Cursor::new(data),
                                        image::ImageFormat::Jpeg,
                                    );
                                    let mut limits = image::Limits::default();
                                    limits.max_image_width = Some(1920);
                                    limits.max_image_height = Some(1920);
                                    limits.max_alloc = Some(24000000);
                                    reader.limits(limits);
                                    if let Ok(im) = reader.decode() {
                                        *screen.lock().unwrap() = Some(im.to_rgba8());
                                    }
                                }
                                _ => {}
                            }
                        }
                        Ok(Message::Close(_)) => break,
                        _ => {}
                    }
                }
                Ok(())
            };
            if run().is_err() {
                let _ = out.send(json!(["errorMsg", "Conexão perdida. Entre novamente."]));
            }
        });
        Link {
            commands,
            events,
            media,
            frame,
        }
    }
}

fn identity() -> String {
    let path = std::path::PathBuf::from(std::env::var_os("LOCALAPPDATA").unwrap_or_default()).join("ConcordSkyLite.id");
    if let Ok(s) = std::fs::read_to_string(&path) {
        if s.len()==48 && s.bytes().all(|c| c.is_ascii_hexdigit()) {return s}
    }
    let mut bytes=[0u8;24];
    if getrandom::getrandom(&mut bytes).is_err() {return String::new()}
    let s:String=bytes.iter().map(|b|format!("{b:02x}")).collect();
    let _=std::fs::write(path,&s);
    s
}
