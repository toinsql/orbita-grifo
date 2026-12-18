// Only captures an explicitly selected application. The parent owns stdin.
mod audio {
    pub type Tx = std::sync::mpsc::SyncSender<(usize, Vec<u8>)>;
}
#[allow(dead_code)]
#[path = "../capture.rs"]
mod capture;
fn main() {
    use std::io::{Read, Write};
    use std::sync::{atomic::AtomicBool, Arc};
    let mut args = std::env::args().skip(1);
    let list = capture::windows();
    let Some(arg) = args.next() else { return };
    if arg == "list" {
        println!(
            "{}",
            serde_json::Value::Array(
                list.iter()
                    .filter(|t| t.pid > 0)
                    .map(|t| serde_json::json!({"pid":t.pid,"id":t.hwnd,"name":t.name}))
                    .collect()
            )
        );
        return;
    }
    let Some(w) = list
        .into_iter()
        .find(|t| t.pid > 0 && format!("{}:{}", t.hwnd, t.pid) == arg)
    else {
        return;
    };
    let (tx, rx) = std::sync::mpsc::sync_channel(6);
    std::thread::spawn(|| {
        let _ = std::io::stdin().read(&mut [0u8; 1]);
        std::process::exit(0)
    });
    std::thread::spawn(move || {
        let mut out = std::io::stdout().lock();
        while let Ok((_, buf)) = rx.recv() {
            let b: Vec<u8> = buf;
            if out.write_all(&b).and_then(|_| out.flush()).is_err() {
                break;
            }
        }
    });
    if unsafe { capture::sound(w.pid, tx, Arc::new(AtomicBool::new(true))) }.is_err() {
        std::process::exit(1)
    }
}
