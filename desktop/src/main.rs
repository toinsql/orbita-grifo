#![cfg_attr(target_os = "windows", windows_subsystem = "windows")]
use std::{
    env,
    io::{BufRead, BufReader, Read, Write},
    net::{TcpListener, TcpStream},
    path::PathBuf,
    process::{Command, Stdio},
    sync::{
        atomic::{AtomicBool, Ordering},
        Arc, Mutex,
    },
    thread,
    time::{Duration, Instant},
};
include!(concat!(env!("OUT_DIR"), "/assets.rs"));
#[cfg(windows)]
fn prompt(text: &str, confirm: bool) -> bool {
    #[link(name = "user32")]
    extern "system" {
        fn MessageBoxW(hwnd: isize, text: *const u16, title: *const u16, style: u32) -> i32;
    }
    let wide = |s: &str| s.encode_utf16().chain(Some(0)).collect::<Vec<_>>();
    unsafe {
        MessageBoxW(
            0,
            wide(text).as_ptr(),
            wide("Concord Sky").as_ptr(),
            if confirm { 0x10000 | 0x124 } else { 0x10 },
        ) == 6
    }
}
#[cfg(not(windows))]
fn prompt(text: &str, _: bool) -> bool {
    eprintln!("{text}");
    false
}
fn launch(session: &Session) -> std::io::Result<std::process::Child> {
    let folder = env::current_exe()?.parent().unwrap().join("runtime");
    let program = if cfg!(windows) {
        "OrbitaUI.exe"
    } else {
        "orbita-ui"
    };
    Command::new(folder.join(program))
        .args(env::args().skip(1).filter(|s| s.starts_with("concordsky://") && s.len() <= 128).take(1))
        .current_dir(&folder)
        .env_remove("ELECTRON_RUN_AS_NODE")
        .env_remove("NODE_OPTIONS")
        .env("ORBITA_SESSION", &session.token)
        .env("ORBITA_PORT", session.host.split(':').last().unwrap())
        .spawn()
}
fn credential() -> String {
    use std::hash::{BuildHasher, Hasher};
    let part = || {
        std::collections::hash_map::RandomState::new()
            .build_hasher()
            .finish()
    };
    format!("{:016x}{:016x}", part(), part())
}
fn reply(s: &mut TcpStream, status: &str, mime: &str, body: &[u8]) {
    let _=write!(s,"HTTP/1.1 {status}\r\nContent-Type: {mime}\r\nContent-Length: {}\r\nCache-Control: no-store\r\nX-Frame-Options: DENY\r\nCross-Origin-Resource-Policy: same-origin\r\nX-Content-Type-Options: nosniff\r\nConnection: close\r\n\r\n",body.len());
    let _ = s.write_all(body);
}
struct Session {
    host: String,
    token: String,
    last: Mutex<Instant>,
    capture: AtomicBool,
    ffmpeg: Option<PathBuf>,
}
fn native(mut socket: TcpStream, session: &Session) {
    let Some(exe) = session.ffmpeg.as_ref() else {
        return;
    };
    if session.capture.swap(true, Ordering::SeqCst) {
        return;
    }
    struct Guard<'a>(&'a AtomicBool);
    impl Drop for Guard<'_> {
        fn drop(&mut self) {
            self.0.store(false, Ordering::SeqCst)
        }
    }
    let _guard = Guard(&session.capture);
    if !prompt("Transmitir a tela inteira do monitor 1 para a sala, incluindo notificações? Para parar, use Encerrar transmissão no Concord Sky.",true){reply(&mut socket,"403 Forbidden","text/plain",b"");return}
    let mut command = Command::new(exe);
    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        command.creation_flags(0x08000000);
    }
    let result = command
        .args([
            "-nostdin",
            "-loglevel",
            "error",
            "-f",
            "lavfi",
            "-i",
            "ddagrab=output_idx=0:framerate=120:draw_mouse=1",
            "-an",
            "-c:v",
            "h264_nvenc",
            "-preset",
            "p1",
            "-tune",
            "ull",
            "-bf",
            "0",
            "-g",
            "30",
            "-b:v",
            "60M",
            "-maxrate",
            "90M",
            "-bufsize",
            "8M",
            "-bsf:v",
            "h264_metadata=aud=insert",
            "-f",
            "h264",
            "pipe:1",
        ])
        .stdin(Stdio::null())
        .stderr(Stdio::null())
        .stdout(Stdio::piped())
        .spawn();
    let Ok(mut child) = result else {
        reply(&mut socket, "503 Unavailable", "text/plain", b"");
        return;
    };
    let mut output = child.stdout.take().unwrap();
    let _=socket.write_all(b"HTTP/1.1 200 OK\r\nContent-Type: application/octet-stream\r\nCache-Control: no-store\r\nConnection: close\r\n\r\n");
    let mut buf = [0u8; 65536];
    while let Ok(n) = output.read(&mut buf) {
        if n == 0 || socket.write_all(&buf[..n]).is_err() {
            break;
        }
    }
    let _ = child.kill();
    let _ = child.wait();
}
fn serve(mut socket: TcpStream, state: Arc<Session>) -> std::io::Result<()> {
    socket.set_read_timeout(Some(Duration::from_secs(4)))?;
    socket.set_write_timeout(Some(Duration::from_secs(3)))?;
    let mut lines = BufReader::new((&socket).take(16384)).lines();
    let Some(Ok(first)) = lines.next() else {
        return Ok(());
    };
    let mut req = first.split_whitespace();
    let method = req.next().unwrap_or("");
    let path = req.next().unwrap_or("").split('?').next().unwrap();
    let mut host = false;
    let mut trusted = false;
    let mut authorized = state.token.is_empty();
    for line in lines {
        let line = line?;
        if line.is_empty() {
            break;
        }
        if let Some((k, v)) = line.split_once(':') {
            if k.eq_ignore_ascii_case("x-orbita-session") {
                authorized = v.trim() == state.token;
            }
            if k.eq_ignore_ascii_case("host") {
                host = v.trim() == state.host
            }
            if k.eq_ignore_ascii_case("origin") {
                trusted = v.trim() == format!("http://{}", state.host)
            }
        }
    }
    if !authorized || !host || method != "GET" && !trusted {
        return Ok(());
    }
    if method == "POST" && path == "/alive" {
        *state.last.lock().unwrap() = Instant::now();
        reply(
            &mut socket,
            "200 OK",
            "application/json",
            if state.ffmpeg.is_some() {
                b"true"
            } else {
                b"false"
            },
        );
    } else if method == "POST" && path == "/capture" {
        native(socket, &state)
    } else if let Some((mime, body)) = assets(if path == "/" { "/index.html" } else { path }) {
        reply(&mut socket, "200 OK", mime, body);
    } else {
        reply(&mut socket, "404 Not Found", "text/plain", b"");
    }
    Ok(())
}
fn main() {
    let headless = env::args().any(|s| s == "--test-server");
    let listener = TcpListener::bind("127.0.0.1:43767")
        .or_else(|_| TcpListener::bind("127.0.0.1:0"))
        .unwrap();
    let host = listener.local_addr().unwrap().to_string();
    let url = format!("http://{host}/");
    let ffmpeg = if cfg!(windows) {
        env::var_os("ProgramFiles")
            .map(|dir| PathBuf::from(dir).join("FFmpeg/bin/ffmpeg.exe"))
            .filter(|p| p.is_file())
    } else {
        None
    };
    let session = Arc::new(Session {
        host,
        token: if headless {
            env::var("SKY_TEST_SESSION").unwrap_or_default()
        } else {
            credential()
        },
        last: Mutex::new(Instant::now()),
        capture: AtomicBool::new(false),
        ffmpeg,
    });
    let mut ui = if headless {
        println!("{url}");
        None
    } else {
        match launch(&session) {
            Ok(child) => Some(child),
            Err(_) => {
                prompt("Extraia a pasta inteira do Concord Sky e mantenha a pasta runtime junto ao executável.",false);
                return;
            }
        }
    };
    listener.set_nonblocking(true).unwrap();
    loop {
        if let Some(child) = ui.as_mut() {
            if !matches!(child.try_wait(), Ok(None)) {
                break;
            }
        } else if session.last.lock().unwrap().elapsed() >= Duration::from_secs(100) {
            break;
        }
        match listener.accept() {
            Ok((s, _)) => {
                let state = session.clone();
                thread::spawn(move || {
                    let _ = serve(s, state);
                });
            }
            Err(_) => thread::sleep(Duration::from_millis(30)),
        }
    }
}
