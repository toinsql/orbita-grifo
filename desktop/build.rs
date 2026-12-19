use std::{env, fs, path::PathBuf};
fn main() {
    if env::var("TARGET").unwrap() == "x86_64-pc-windows-gnu" {
        println!("cargo:rerun-if-changed=windows.rc");
        println!("cargo:rerun-if-changed=icon.ico");
        let obj = PathBuf::from(env::var("OUT_DIR").unwrap()).join("icon.o");
        assert!(std::process::Command::new("x86_64-w64-mingw32-windres")
            .args(["-i", "windows.rc", "-O", "coff", "-o"])
            .arg(&obj)
            .status()
            .unwrap()
            .success());
        println!("cargo:rustc-link-arg={}", obj.display());
    }
    println!("cargo:rerun-if-env-changed=SKY_DIST");
    let root = env::var_os("SKY_DIST").map(PathBuf::from).unwrap_or_else(||PathBuf::from(env::var("CARGO_MANIFEST_DIR").unwrap()).join("../dist"));
    println!("cargo:rerun-if-changed={}",root.display());

    let mut files = vec![root.join("index.html"),root.join("planet.svg"),root.join("cinema.png"),root.join("preview.png"),root.join("sky-hotel-preview.png"),root.join("rooms.png"),root.join("skyloft.png"),root.join("people0.png"),root.join("people1.png"),root.join("people-1.png")];
    for i in 1..=5 { files.push(root.join(format!("prop{i}.png"))); }
    files.extend(
        fs::read_dir(root.join("assets"))
            .expect("Execute npm run build primeiro")
            .map(|e| e.unwrap().path()),
    );
    files.extend(fs::read_dir(root.join("sounds")).expect("Execute npm run build primeiro").map(|e| e.unwrap().path()));
    let mut code =
        String::from("fn assets(path:&str)->Option<(&'static str,&'static [u8])>{match path{");
    for f in files {
        let mime = match f.extension().unwrap().to_str().unwrap() {
            "mp3" => "audio/mpeg",
            "txt" => "text/plain; charset=utf-8",
            "js" => "text/javascript",
            "css" => "text/css",
            "woff2" => "font/woff2",
            "html" => "text/html; charset=utf-8",
            "svg"=>"image/svg+xml","png"=>"image/png",
            _ => continue,
        };
        let path = f
            .strip_prefix(&root)
            .unwrap()
            .to_string_lossy()
            .replace('\\', "/");
        code += &format!(
            "{:?}=>Some(({:?},include_bytes!({:?}))),",
            format!("/{path}"),
            mime,
            f
        );
    }
    code += "_=>None}}";
    fs::write(
        PathBuf::from(env::var("OUT_DIR").unwrap()).join("assets.rs"),
        code,
    )
    .unwrap();
}
