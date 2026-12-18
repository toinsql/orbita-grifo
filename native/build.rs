use std::{env, path::PathBuf};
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
}
