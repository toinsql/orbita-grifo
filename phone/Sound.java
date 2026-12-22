package app.vercel.orbitagrifo.mobile;

import android.content.Context;
import android.media.*;
import android.media.audiofx.*;
import android.os.Process;
import java.util.*;
import java.util.concurrent.*;

final class Sound {
  private final AudioManager manager;
  private final HashMap<String, Channel> streams = new HashMap<>();
  private volatile AudioRecord input;
  private volatile boolean muted;
  private NoiseSuppressor filter;
  private AcousticEchoCanceler echo;
  private boolean speaker = true, used;

  private final Map<String,VoiceActivity> levels = new ConcurrentHashMap<>();
  private final Main activity;
  private final Runnable redraw;

  Sound(Main c) {
    activity = c;
    redraw = () -> { if (activity.scene != null) activity.scene.invalidate(); };
    manager = c.getSystemService(AudioManager.class);
  }

  private void measure(String id, byte[] pcm) {
    VoiceActivity voice = levels.computeIfAbsent(id, k -> new VoiceActivity());
    if (voice.sample(pcm, android.os.SystemClock.elapsedRealtime())) activity.main.post(redraw);
  }
  boolean talking(String id) {
    VoiceActivity voice = levels.get(id + "/0");
    return voice != null && android.os.SystemClock.elapsedRealtime() < voice.until;
  }

  void route(boolean speaker) {
    this.speaker = speaker;
    manager.setMode(AudioManager.MODE_IN_COMMUNICATION);
    used = true;
    boolean accessory = false;
    for (AudioDeviceInfo d : manager.getDevices(AudioManager.GET_DEVICES_OUTPUTS)) {
      int type = d.getType();
      if (type == AudioDeviceInfo.TYPE_WIRED_HEADSET
          || type == AudioDeviceInfo.TYPE_WIRED_HEADPHONES
          || type == AudioDeviceInfo.TYPE_BLUETOOTH_A2DP
          || type == AudioDeviceInfo.TYPE_BLUETOOTH_SCO
          || type == AudioDeviceInfo.TYPE_USB_HEADSET) accessory = true;
    }
    manager.setSpeakerphoneOn(speaker && !accessory);
  }

  boolean active() {
    return input != null;
  }

  void setFilter(boolean enable) {
    if (filter != null) filter.setEnabled(enable);
  }

  boolean start(RoomLink link, boolean noise, Runnable failed) {
    stopInput();
    try {
      route(speaker);
      int min =
          AudioRecord.getMinBufferSize(
              48000, AudioFormat.CHANNEL_IN_MONO, AudioFormat.ENCODING_PCM_16BIT);
      AudioRecord record =
          new AudioRecord(
              MediaRecorder.AudioSource.VOICE_COMMUNICATION,
              48000,
              AudioFormat.CHANNEL_IN_MONO,
              AudioFormat.ENCODING_PCM_16BIT,
              Math.max(16384, min * 2));
      input = record;
      if (record.getState() != AudioRecord.STATE_INITIALIZED) throw new IllegalStateException();
      try {
        if (AcousticEchoCanceler.isAvailable())
          echo = AcousticEchoCanceler.create(record.getAudioSessionId());
        if (echo != null) echo.setEnabled(true);
        if (NoiseSuppressor.isAvailable())
          filter = NoiseSuppressor.create(record.getAudioSessionId());
        setFilter(noise);
      } catch (RuntimeException unsupported) {
      }
      record.startRecording();
      if (record.getRecordingState() != AudioRecord.RECORDSTATE_RECORDING)
        throw new IllegalStateException();
      new Thread(
              () -> {
                Process.setThreadPriority(Process.THREAD_PRIORITY_AUDIO);
                byte[] block = new byte[4096];
                try {
                  while (input == record && !link.done) {
                    int size = 0;
                    while (size < block.length && input == record) {
                      int n = record.read(block, size, block.length - size);
                      if (n <= 0) throw new IllegalStateException();
                      size += n;
                    }
                    if (input == record) {
                      measure(link.id + "/0", block);
                      link.sendMedia(0, block);
                    }
                  }
                } catch (RuntimeException e) {
                  if (input == record) failed.run();
                }
              },
              "OrbitaMic")
          .start();
      return true;
    } catch (RuntimeException e) {
      stopInput();
      return false;
    }
  }

  void stopInput() {
    AudioRecord old = input;
    input = null;
    if (old != null) {
      try {
        old.stop();
      } catch (RuntimeException ignored) {
      }
      if (filter != null) filter.release();
      if (echo != null) echo.release();
      echo = null;
      filter = null;
      old.release();
    }
  }

  static final class Channel extends Thread {
    final ArrayBlockingQueue<byte[]> buffer = new ArrayBlockingQueue<>(5);
    volatile boolean closed;

    Channel() {
      super("OrbitaAudio");
    }

    public void run() {
      Process.setThreadPriority(Process.THREAD_PRIORITY_AUDIO);
      AudioTrack out = null;
      try {
        int min =
            AudioTrack.getMinBufferSize(
                48000, AudioFormat.CHANNEL_OUT_MONO, AudioFormat.ENCODING_PCM_16BIT);
        out =
            new AudioTrack.Builder()
                .setAudioAttributes(
                    new AudioAttributes.Builder()
                        .setUsage(AudioAttributes.USAGE_VOICE_COMMUNICATION)
                        .setContentType(AudioAttributes.CONTENT_TYPE_SPEECH)
                        .build())
                .setAudioFormat(
                    new AudioFormat.Builder()
                        .setSampleRate(48000)
                        .setChannelMask(AudioFormat.CHANNEL_OUT_MONO)
                        .setEncoding(AudioFormat.ENCODING_PCM_16BIT)
                        .build())
                .setBufferSizeInBytes(Math.max(8192, min))
                .setTransferMode(AudioTrack.MODE_STREAM)
                .build();
        out.play();
        while (!closed) {
          byte[] data = buffer.take();
          if (!closed) out.write(data, 0, data.length);
        }
      } catch (InterruptedException | RuntimeException e) {
      } finally {
        closed = true;
        if (out != null) out.release();
      }
    }

    void close() {
      closed = true;
      interrupt();
    }
  }

  final Map<String, Integer> volumes = new ConcurrentHashMap<>();

  synchronized void receive(String id, byte[] pcm) {
    if (pcm.length != 4096) return;
    if (id.endsWith("/0")) measure(id, pcm);
    if (muted) return;
    Channel ch = streams.get(id);
    if (ch == null || ch.closed) {
      if (!used) route(speaker);
      ch = new Channel();
      streams.put(id, ch);
      ch.start();
    }
    int level = volumes.getOrDefault(id, 100);
    if (level != 100) {
      for (int i = 0; i < pcm.length; i += 2) {
        int v = (short) ((pcm[i] & 255) | (pcm[i + 1] << 8));
        v = Math.max(-32768, Math.min(32767, v * level / 100));
        pcm[i] = (byte) v;
        pcm[i + 1] = (byte) (v >> 8);
      }
    }
    if (!ch.buffer.offer(pcm)) {
      ch.buffer.poll();
      ch.buffer.offer(pcm);
    }
  }

  synchronized void keep(Set<String> ids) {
    levels.keySet().retainAll(ids);
    Iterator<Map.Entry<String, Channel>> iter = streams.entrySet().iterator();
    while (iter.hasNext()) {
      Map.Entry<String, Channel> e = iter.next();
      if (!ids.contains(e.getKey())) {
        e.getValue().close();
        iter.remove();
      }
    }
  }

  synchronized void mute(boolean yes) {
    muted = yes;
    if (yes) keep(Collections.emptySet());
  }

  void close() {
    stopInput();
    keep(Collections.emptySet());
    if (used) {
      manager.setSpeakerphoneOn(false);
      manager.setMode(AudioManager.MODE_NORMAL);
      used = false;
    }
  }
}
