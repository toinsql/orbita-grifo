package app.vercel.orbitagrifo.mobile;

import static app.vercel.orbitagrifo.mobile.RoomLink.obj;
import java.io.IOException;
import java.util.function.BooleanSupplier;
import java.util.function.IntConsumer;
import okhttp3.*;

final class ChatImage {
  static final int LIMIT = 25 * 1024 * 1024;

  static void upload(OkHttpClient http, String home, RoomLink link, String room,
      String caption, byte[] jpeg, BooleanSupplier current, IntConsumer progress) throws Exception {
    if (jpeg.length == 0 || jpeg.length > LIMIT || !current.getAsBoolean()) throw new IOException();
    Object ticket = link.request("room:ticket", obj("room", room, "size", jpeg.length,
        "type", "image/jpeg", "name", "foto.jpg"));
    if (!(ticket instanceof String) || !((String) ticket).matches("[a-zA-Z0-9_-]{32}"))
      throw new IOException("ticket");
    String url = home + "api/attachment/" + ticket;
    boolean sent = false;
    try {
      for (int offset = 0; offset < jpeg.length; ) {
        if (!current.getAsBoolean()) throw new IOException();
        int size = Math.min(1048576, jpeg.length - offset);
        RequestBody part = RequestBody.create(MediaType.parse("application/octet-stream"), jpeg, offset, size);
        try (Response res = http.newCall(new Request.Builder().url(url + "/" + offset).put(part).build()).execute()) {
          if (!res.isSuccessful()) throw new IOException();
        }
        offset += size;
        progress.accept((int)(100L * offset / jpeg.length));
      }
      if (!current.getAsBoolean()) throw new IOException();
      sent = Boolean.TRUE.equals(link.request("message", obj("key", ticket, "text", caption)));
      if (!sent) throw new IOException();
    } finally {
      if (!sent) {
        try (Response ignored = http.newCall(new Request.Builder().url(url).delete().build()).execute()) {
        } catch (IOException ignored) {}
      }
    }
  }
}
