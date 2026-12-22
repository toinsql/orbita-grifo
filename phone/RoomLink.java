package app.vercel.orbitagrifo.mobile;

import java.util.*;
import okhttp3.*;
import okio.ByteString;
import org.json.*;

/** Engine.IO 4 over WebSocket. Socket.IO binary events use one attachment. */
final class RoomLink extends WebSocketListener {
  interface Listener {
    void event(RoomLink link, String event, JSONArray args);

    void frame(RoomLink link, String from, int kind, byte[] data);

    void disconnected(RoomLink link);
  }

  final Listener listener;
  static final String HOST = "orbita-grifo.onrender.com";
  static final String ADDRESS = "wss://" + HOST + "/api/room?EIO=4&transport=websocket";
  volatile String id = "";
  volatile WebSocket socket;
  volatile boolean done;
  private JSONObject attachment;
  private volatile String[] targets = new String[0];

  RoomLink(Listener l) {
    listener = l;
  }

  static JSONObject obj(Object... values) {
    JSONObject o = new JSONObject();
    try {
      for (int i = 0; i < values.length; i += 2) o.put((String) values[i], values[i + 1]);
    } catch (JSONException ex) {
      throw new IllegalArgumentException(ex);
    }
    return o;
  }

  void connect(OkHttpClient client, String url) {
    socket = client.newWebSocket(new Request.Builder().url(url).build(), this);
  }

  synchronized void emit(String event, Object... fields) {
    if (done || socket == null || id.isEmpty()) return;
    JSONArray array = new JSONArray().put(event);
    for (Object field : fields) array.put(field);
    socket.send("42" + array.toString());
  }

  private final java.util.concurrent.ConcurrentMap<Integer, java.util.concurrent.CompletableFuture<Object>>
      replies = new java.util.concurrent.ConcurrentHashMap<>();
  private int requestId;

  // Called from a worker, never the WebSocket reader or Android UI thread.
  Object request(String event, JSONObject body) throws Exception {
    java.util.concurrent.CompletableFuture<Object> reply = new java.util.concurrent.CompletableFuture<>();
    final int number;
    synchronized (this) {
      if (done || id.isEmpty() || socket == null) throw new java.io.IOException();
      number = ++requestId;
      replies.put(number, reply);
      if (!socket.send("42" + number + new JSONArray().put(event).put(body))) {
        replies.remove(number);
        throw new java.io.IOException();
      }
    }
    try {
      return reply.get(12, java.util.concurrent.TimeUnit.SECONDS);
    } finally {
      replies.remove(number);
    }
  }

  synchronized void sendMedia(int slot, byte[] bytes) {
    String[] audience = targets;
    if (done
        || socket == null
        || audience.length == 0
        || bytes.length > 180000
        || socket.queueSize() > (slot == 0 ? 96000 : 24000)) return;
    JSONArray ids = new JSONArray();
    for (String peer : audience) ids.put(peer);
    JSONObject meta = obj("ids", ids, "i", slot, "data", obj("_placeholder", true, "num", 0));
    if (socket.send("451-" + new JSONArray().put("frame").put(meta).toString()))
      socket.send(ByteString.of(bytes));
  }

  private void roster(JSONObject room) {
    JSONObject people = room.optJSONObject("people");
    if (people == null) return;
    ArrayList<String> next = new ArrayList<>();
    for (Iterator<String> it = people.keys(); it.hasNext(); ) {
      String who = it.next();
      if (who.equals(id)) continue;
      next.add(who);
      if (!Arrays.asList(targets).contains(who)) emit("signal", obj("to", who, "fallback", true));
    }
    targets = next.toArray(new String[0]);
  }

  public void onMessage(WebSocket ws, String msg) {
    if (done) return;
    try {
      if (msg.equals("2")) {
        ws.send("3");
        return;
      }
      if (msg.startsWith("0")) {
        ws.send("40");
        return;
      }
      if (msg.startsWith("40")) {
        id = new JSONObject(msg.substring(2)).getString("sid");
        listener.event(this, "connected", new JSONArray());
        return;
      }
      if (msg.startsWith("451-")) {
        JSONArray a = new JSONArray(msg.substring(4));
        attachment = "frame".equals(a.optString(0)) ? a.optJSONObject(1) : null;
        return;
      }
      if (msg.startsWith("43")) {
        int split = msg.indexOf('[');
        if (split < 3 || split > 11) return;
        try {
          java.util.concurrent.CompletableFuture<Object> reply =
              replies.get(Integer.parseInt(msg.substring(2, split)));
          if (reply != null) reply.complete(new JSONArray(msg.substring(split)).opt(0));
        } catch (NumberFormatException ignored) {}
        return;
      }
      if (msg.startsWith("42")) {
        JSONArray a = new JSONArray(msg.substring(2));
        String name = a.getString(0);
        if (name.equals("state")) roster(a.getJSONObject(1));
        if (!name.equals("signal")) listener.event(this, name, a);
      } else if (msg.equals("1") || msg.equals("41") || msg.startsWith("44")) fail();
    } catch (JSONException invalid) {
      attachment = null;
    }
  }

  public void onMessage(WebSocket ws, ByteString bytes) {
    JSONObject header = attachment;
    attachment = null;
    if (done || header == null || bytes.size() > 180000) return;
    String from = header.optString("from");
    int index = header.optInt("i", -1);
    if (index >= 0 && index <= 3 && Arrays.asList(targets).contains(from))
      listener.frame(this, from, index, bytes.toByteArray());
  }

  public void onClosing(WebSocket ws, int code, String reason) {
    fail();
  }

  public void onClosed(WebSocket ws, int code, String reason) {
    fail();
  }

  public void onFailure(WebSocket ws, Throwable t, Response r) {
    fail();
  }

  synchronized void close() {
    done = true;
    for (java.util.concurrent.CompletableFuture<Object> reply : replies.values())
      reply.cancel(false);
    replies.clear();
    targets = new String[0];
    if (socket != null) socket.cancel();
  }

  private synchronized void fail() {
    if (!done) {
      close();
      listener.disconnected(this);
    }
  }
}
