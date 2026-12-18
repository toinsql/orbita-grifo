use cpal::traits::{DeviceTrait, HostTrait, StreamTrait};
use std::{
    collections::{HashMap, VecDeque},
    sync::{mpsc::SyncSender, Arc, Mutex},
};
pub type Tx = SyncSender<(usize, Vec<u8>)>;
#[derive(Default)]
pub struct Mixer {
    pub levels: HashMap<String, f32>,
    pub queues: HashMap<String, VecDeque<f32>>,
}
pub type Shared = Arc<Mutex<Mixer>>;
impl Mixer {
    pub fn push(&mut self, id: String, data: &[u8]) {
        if data.len() != 4096 {
            return;
        }
        let q = self.queues.entry(id).or_default();
        if q.len() > 9600 {
            q.clear()
        }
        q.extend(
            data.chunks_exact(2)
                .map(|x| i16::from_le_bytes([x[0], x[1]]) as f32 / 32768.),
        )
    }
    fn next(&mut self) -> f32 {
        self.queues
            .iter_mut()
            .map(|(k, q)| q.pop_front().unwrap_or(0.) * self.levels.get(k).copied().unwrap_or(1.))
            .sum::<f32>()
            .clamp(-1., 1.)
    }
}
pub fn devices(input: bool) -> Vec<cpal::Device> {
    let host = cpal::default_host();
    if input {
        host.input_devices()
    } else {
        host.output_devices()
    }
    .map(|d| d.collect())
    .unwrap_or_default()
}
pub fn names(d: &[cpal::Device]) -> Vec<slint::SharedString> {
    std::iter::once("Padrão do Windows".into())
        .chain(d.iter().map(|v| v.name().unwrap_or_default().into()))
        .collect()
}
pub fn output(dev: Option<&cpal::Device>, mix: Shared) -> Option<cpal::Stream> {
    let d = dev
        .cloned()
        .or_else(|| cpal::default_host().default_output_device())?;
    let c = d.default_output_config().ok()?.config();
    let mut phase = 0;
    let mut v = 0.;
    let stream = d
        .build_output_stream(
            &c,
            move |samples: &mut [f32], _| {
                let mut m = mix.lock().unwrap();
                for frame in samples.chunks_mut(c.channels as usize) {
                    phase += 48000;
                    while phase >= c.sample_rate.0 {
                        phase -= c.sample_rate.0;
                        v = m.next()
                    }
                    frame.fill(v);
                }
            },
            |_| {},
            None,
        )
        .ok()?;
    stream.play().ok()?;
    Some(stream)
}
pub fn input(dev: Option<&cpal::Device>, tx: Tx) -> Option<cpal::Stream> {
    let d = dev
        .cloned()
        .or_else(|| cpal::default_host().default_input_device())?;
    let c = d.default_input_config().ok()?.config();
    let mut phase = 0;
    let mut buf = Vec::with_capacity(4096);
    let stream = d
        .build_input_stream(
            &c,
            move |samples: &[f32], _| {
                for frame in samples.chunks_exact(c.channels as usize) {
                    phase += 48000;
                    while phase >= c.sample_rate.0 {
                        phase -= c.sample_rate.0;
                        buf.extend_from_slice(
                            &((frame[0].clamp(-1., 1.) * 32767.) as i16).to_le_bytes(),
                        );
                        if buf.len() == 4096 {
                            let _ = tx.try_send((
                                0,
                                std::mem::replace(&mut buf, Vec::with_capacity(4096)),
                            ));
                        }
                    }
                }
            },
            |_| {},
            None,
        )
        .ok()?;
    stream.play().ok()?;
    Some(stream)
}
