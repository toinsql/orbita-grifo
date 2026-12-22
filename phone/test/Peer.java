package app.vercel.orbitagrifo.mobile;

import static app.vercel.orbitagrifo.mobile.RoomLink.obj;

import java.nio.file.*;
import java.util.*;
import java.util.concurrent.*;
import okhttp3.*;
import org.json.*;

public class Peer implements RoomLink.Listener {
  volatile boolean ready, received, seat, joined;
  final boolean[] media = new boolean[4];
  volatile String group;
  volatile boolean photo, voice, screenSound;

  public void disconnected(RoomLink l) {
    System.err.println("DISCONNECTED");
  }

  public void event(RoomLink link, String name, JSONArray a) {
    if (name.equals("connected")) link.emit("init", group, obj("name", "Celular", "avatar", 3));
    if (name.equals("rooms") && !joined) {
      joined = true;
      link.emit("join", "cine");
    }
    if (name.equals("state")) {
      JSONObject r = a.optJSONObject(1);
      if (!ready && r.optJSONObject("people").length() == 2) {
        link.emit("seat", 17);
        link.emit("profile", obj("mic", true, "cam", true));
        link.emit("message", "Olá do Android");
        ready = true;
      }
      seat = r.optJSONObject("people").optJSONObject(link.id).optInt("seat") == 17;
      received = r.optJSONArray("chat").toString().contains("Resposta do PC");
    }
  }

  public synchronized void frame(RoomLink link, String id, int slot, byte[] buf) {
    if ((slot == 0 || slot == 3) && buf.length == 4096) {
      int crossings = 0, peak = 0;
      for (int i = 2; i < buf.length; i += 2) {
        int value = (short)((buf[i] & 255) | buf[i+1] << 8);
        peak = Math.max(peak, Math.abs(value));
        if (buf[i-1] < 0 && value >= 0) crossings++;
      }
      double hz = crossings * 48000.0 / 2048;
      if (peak > 500 && slot == 0 && Math.abs(hz - 440) < 25) voice = true;
      if (peak > 500 && slot == 3 && Math.abs(hz - 880) < 25) screenSound = true;
    }
    if (!media[slot]
        && (slot == 0 ? buf.length == 4096 : buf.length > 2 && buf[0] == -1 && buf[1] == -40)) {
      media[slot] = true;
      System.out.println("received " + slot);
    }
  }

  public static void main(String[] args) throws Exception {
    Peer p = new Peer();
    p.group = args[0];
    OkHttpClient client = new OkHttpClient.Builder().readTimeout(45, TimeUnit.SECONDS).build();
    RoomLink l = new RoomLink(p);
    l.connect(client, args[1]);
    byte[] jpeg = Files.readAllBytes(Paths.get(args[2])), pcm = new byte[4096];
    for (int i = 0; i < 2048; i++) {
      int v = (int) (Math.sin(i * .08) * 500);
      pcm[2 * i] = (byte) v;
      pcm[2 * i + 1] = (byte) (v >> 8);
    }
    for (int i = 0; i < 1100 && !l.done; i++) {
      if (p.ready) {
        if (!p.photo && p.received) {
          ChatImage.upload(client, args[3], l, "cine", "Foto do Android", jpeg, () -> !l.done,
              percent -> System.out.println("Android upload " + percent + "%"));
          p.photo = true;
        }
        l.sendMedia(0, pcm);
        if (i % 4 == 0) l.sendMedia(1, jpeg);
        synchronized (p) {
          if (p.photo && p.voice && p.screenSound && p.seat && p.received && p.media[0] && p.media[1] && p.media[2]) {
            System.out.println("Native transport OK • microphone 440 Hz and screen 880 Hz");
            System.exit(0);
          }
        }
      }
      Thread.sleep(43);
    }
    throw new AssertionError(
        "native test failed "
            + p.ready
            + " "
            + p.seat
            + " "
            + p.received
            + " "
            + Arrays.toString(p.media));
  }
}
