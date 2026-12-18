use crate::audio::Tx;
use std::{
    ptr::null_mut,
    sync::{
        atomic::{AtomicBool, Ordering},
        mpsc::*,
        Arc,
    },
    time::Duration,
};
use windows::{
    core::*,
    Win32::{Media::Audio::*, System::Com::*},
};
use windows_sys::Win32::{Foundation::*, Graphics::Gdi::*, UI::WindowsAndMessaging::*};
#[derive(Clone)]
pub struct Target {
    pub name: String,
    pub hwnd: usize,
    pub pid: u32,
}
unsafe extern "system" fn list(w: HWND, l: LPARAM) -> BOOL {
    let mut title = [0u16; 128];
    let mut pid = 0;
    GetWindowThreadProcessId(w, &mut pid);
    let n = GetWindowTextW(w, title.as_mut_ptr(), 128);
    if n > 0 && IsWindowVisible(w) != 0 && pid != 0 && pid != std::process::id() {
        let name = String::from_utf16_lossy(&title[..n as usize]);
        (*(l as *mut Vec<Target>)).push(Target {
            name,
            hwnd: w as usize,
            pid,
        });
    }
    1
}
pub fn windows() -> Vec<Target> {
    let mut v = vec![Target {
        name: "Tela principal".into(),
        hwnd: 0,
        pid: 0,
    }];
    unsafe {
        EnumWindows(Some(list), &mut v as *mut _ as isize);
    }
    v
}
pub unsafe fn grab(t: &Target) -> Option<Vec<u8>> {
    let window = t.hwnd as HWND;
    let mut r: RECT = std::mem::zeroed();
    if t.hwnd == 0 {
        r.right = GetSystemMetrics(SM_CXSCREEN);
        r.bottom = GetSystemMetrics(SM_CYSCREEN)
    } else {
        let mut pid = 0;
        GetWindowThreadProcessId(window, &mut pid);
        if pid != t.pid || IsIconic(window) != 0 || GetClientRect(window, &mut r) == 0 {
            return None;
        }
    }
    if r.right <= 0 || r.bottom <= 0 {
        return None;
    }
    let scale = (960. / r.right.max(r.bottom) as f64).min(1.);
    let w = (r.right as f64 * scale) as i32;
    let h = (r.bottom as f64 * scale) as i32;
    let src = GetDC(window);
    if src.is_null() {
        return None;
    }
    let dc = CreateCompatibleDC(src);
    let bm = CreateCompatibleBitmap(src, w, h);
    let old = SelectObject(dc, bm);
    SetStretchBltMode(dc, HALFTONE);
    let ok = StretchBlt(dc, 0, 0, w, h, src, 0, 0, r.right, r.bottom, SRCCOPY);
    SelectObject(dc, old);
    let mut bytes = vec![0u8; (w * h * 4) as usize];
    let mut info: BITMAPINFO = std::mem::zeroed();
    info.bmiHeader.biWidth = w;
    info.bmiHeader.biHeight = -h;
    info.bmiHeader.biSize = std::mem::size_of::<BITMAPINFOHEADER>() as u32;
    info.bmiHeader.biPlanes = 1;
    info.bmiHeader.biBitCount = 32;
    let rows = GetDIBits(
        dc,
        bm,
        0,
        h as u32,
        bytes.as_mut_ptr().cast(),
        &mut info,
        DIB_RGB_COLORS,
    );
    DeleteObject(bm);
    DeleteDC(dc);
    ReleaseDC(window, src);
    if rows != h || ok == 0 {
        return None;
    }
    for px in bytes.chunks_exact_mut(4) {
        px.swap(0, 2);
        px[3] = 255;
    }
    let im = image::RgbaImage::from_raw(w as u32, h as u32, bytes)?;
    let mut data = Vec::new();
    image::codecs::jpeg::JpegEncoder::new_with_quality(&mut data, 58)
        .encode_image(&image::DynamicImage::ImageRgba8(im).to_rgb8())
        .ok()?;
    (data.len() <= 180000).then_some(data)
}
#[implement(IActivateAudioInterfaceCompletionHandler)]
struct Ready(Sender<()>);
impl IActivateAudioInterfaceCompletionHandler_Impl for Ready {
    fn ActivateCompleted(&self, _: Option<&IActivateAudioInterfaceAsyncOperation>) -> Result<()> {
        let _ = self.0.send(());
        Ok(())
    }
}
pub unsafe fn sound(pid: u32, tx: Tx, running: Arc<AtomicBool>) -> Result<()> {
    CoInitializeEx(None, COINIT_MULTITHREADED).ok()?;
    let mut params = AUDIOCLIENT_ACTIVATION_PARAMS {
        ActivationType: AUDIOCLIENT_ACTIVATION_TYPE_PROCESS_LOOPBACK,
        Anonymous: AUDIOCLIENT_ACTIVATION_PARAMS_0 {
            ProcessLoopbackParams: AUDIOCLIENT_PROCESS_LOOPBACK_PARAMS {
                TargetProcessId: pid,
                ProcessLoopbackMode: PROCESS_LOOPBACK_MODE_INCLUDE_TARGET_PROCESS_TREE,
            },
        },
    };
    let mut raw: windows_core::imp::PROPVARIANT = std::mem::zeroed();
    raw.Anonymous.Anonymous.vt = 65;
    raw.Anonymous.Anonymous.Anonymous.blob = windows_core::imp::BLOB {
        cbSize: std::mem::size_of_val(&params) as u32,
        pBlobData: (&mut params as *mut AUDIOCLIENT_ACTIVATION_PARAMS).cast(),
    };
    // Borrowed stack storage must not be freed by PropVariantClear.
    let var = std::mem::ManuallyDrop::new(PROPVARIANT::from_raw(raw));
    let (send, rx) = channel();
    let cb: IActivateAudioInterfaceCompletionHandler = Ready(send).into();
    let op = ActivateAudioInterfaceAsync(
        VIRTUAL_AUDIO_DEVICE_PROCESS_LOOPBACK,
        &IAudioClient::IID,
        Some(&*var),
        &cb,
    )?;
    rx.recv_timeout(Duration::from_secs(8))
        .map_err(|_| Error::from_win32())?;
    let mut hr = HRESULT(0);
    let mut obj = None;
    op.GetActivateResult(&mut hr, &mut obj)?;
    hr.ok()?;
    let client: IAudioClient = obj.ok_or_else(Error::from_win32)?.cast()?;
    let fmt = WAVEFORMATEX {
        wFormatTag: 1,
        nChannels: 2,
        nSamplesPerSec: 48000,
        nAvgBytesPerSec: 192000,
        nBlockAlign: 4,
        wBitsPerSample: 16,
        cbSize: 0,
    };
    client.Initialize(
        AUDCLNT_SHAREMODE_SHARED,
        AUDCLNT_STREAMFLAGS_LOOPBACK | AUDCLNT_STREAMFLAGS_AUTOCONVERTPCM,
        2000000,
        0,
        &fmt,
        None,
    )?;
    let cap: IAudioCaptureClient = client.GetService()?;
    client.Start()?;
    let mut buf = Vec::with_capacity(4096);
    while running.load(Ordering::Acquire) {
        std::thread::sleep(Duration::from_millis(8));
        while cap.GetNextPacketSize()? > 0 {
            let (mut p, mut n, mut flags) = (null_mut(), 0, 0);
            cap.GetBuffer(&mut p, &mut n, &mut flags, None, None)?;
            for j in 0..n as usize {
                let v = if flags & 2 != 0 || p.is_null() {
                    0i16
                } else {
                    let ch = p.cast::<i16>().add(2 * j);
                    ((*ch as i32 + *ch.add(1) as i32) / 2) as i16
                };
                buf.extend_from_slice(&v.to_le_bytes());
                if buf.len() == 4096 {
                    let _ = tx.try_send((3, std::mem::take(&mut buf)));
                }
            }
            cap.ReleaseBuffer(n)?;
        }
    }
    client.Stop()
}
