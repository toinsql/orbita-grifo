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

    // Only embed supported application resources. The public directory also
    // contains a legacy Android package that should never ship in the launcher.
    let mut files = Vec::new();
    for folder in ["", "assets", "sounds", "reactions"] {
        for entry in fs::read_dir(root.join(folder)).expect("Execute npm run build primeiro") {
            let path = entry.unwrap().path();
            if path.is_file() {files.push(path);}
        }
    }
    files.sort();
    let mut code =
        String::from("fn assets(path:&str)->Option<(&'static str,&'static [u8])>{match path{");
    for f in files {
        let mime = match f.extension().and_then(|ext| ext.to_str()).unwrap_or("") {
            "webp" => "image/webp",
            "gif" => "image/gif",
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
