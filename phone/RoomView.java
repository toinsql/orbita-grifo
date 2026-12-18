package app.vercel.orbitagrifo.mobile;

import android.graphics.*;
import android.text.*;
import android.view.*;
import java.util.*;
import org.json.*;

final class RoomView extends View {
  final Main a;
  final Paint pen = new Paint(Paint.ANTI_ALIAS_FLAG);
  final Paint pixel = new Paint();
  final RectF tv = new RectF();
  final RectF[] chairs = new RectF[18];
  final Map<String, Bitmap> faces = new HashMap<>();
  final Map<String, String> bubbles = new HashMap<>();
  Map<String, Bitmap> photos = new HashMap<>();
  Map<String, String> keys = new HashMap<>();
  JSONArray layouts;
  boolean hotel;
  Bitmap screen;
  boolean full;
  float w, h;

  RoomView(Main a) {
    super(a);
    this.a = a;
    try (java.util.Scanner scanner =
        new java.util.Scanner(a.getAssets().open("layout.json"), "UTF-8")) {
      layouts = new JSONArray(scanner.useDelimiter("\\A").next());
    } catch (Exception ex) {
      throw new IllegalStateException(ex);
    }
    for (int i = 0; i < 18; i++) chairs[i] = new RectF();
    setContentDescription(
        "Sala com até dezoito poltronas. Toque no telão para ampliar ou numa poltrona para mudar de"
            + " lugar.");
    setClickable(true);
  }

  void box(Canvas c, RectF r, float radius, int color) {
    pen.setColor(color);
    c.drawRoundRect(r, radius, radius, pen);
  }

  void label(Canvas c, String s, float x, float y, float size, int color, float max) {
    pen.setTextAlign(Paint.Align.CENTER);
    pen.setColor(color);
    pen.setTypeface(Typeface.DEFAULT_BOLD);
    pen.setTextSize(size);
    if (pen.measureText(s) > max)
      s = s.substring(0, pen.breakText(s, true, max - size, null)) + "…";
    c.drawText(s, x, y - (pen.ascent() + pen.descent()) / 2, pen);
  }

  void pic(Canvas c, Bitmap b, RectF r, boolean fit) {
    if (b == null) return;
    if (!fit) c.drawBitmap(b, null, r, pixel);
    else {
      float k = Math.min(r.width() / b.getWidth(), r.height() / b.getHeight());
      float dx = b.getWidth() * k / 2, dy = b.getHeight() * k / 2;
      c.drawBitmap(
          b,
          null,
          new RectF(r.centerX() - dx, r.centerY() - dy, r.centerX() + dx, r.centerY() + dy),
          pixel);
    }
  }

  void bubble(String who, String msg) {
    bubbles.put(who, msg);
    invalidate();
    postDelayed(
        () -> {
          if (bubbles.get(who) == msg) bubbles.remove(who);
          invalidate();
        },
        6200);
  }

  protected void onDraw(Canvas c) {
    super.onDraw(c);
    w = getWidth();
    h = getHeight();
    if (w <= 0 || h <= 0) return;
    int save = c.save();
    Path path = new Path();
    path.addRoundRect(new RectF(0, 0, w, h), a.dp(20), a.dp(20), Path.Direction.CW);
    c.clipPath(path);
    String type = a.media == null ? "" : a.media.optString("type");
    int scene = a.room == null ? 1 : a.room.optInt("scene", 1);
    String mode = a.room == null ? "scene" : a.room.optString("mode", "scene");
    hotel = mode.equals("hotel");
    boolean painted = mode.equals("scene"), movie = scene == 1;
    float k = Math.min(w / 1536f, h / 1024f), ox = (w - 1536 * k) / 2, oy = (h - 1024 * k) / 2;
    int mul = movie ? 1 : 3;
    JSONArray map = layouts.optJSONArray(scene);
    for (RectF r : chairs) r.setEmpty();
    if (full) tv.set(0, 0, w, h);
    else if (painted) {
      int tx = movie ? 0 : map.optInt(0) * 512, ty = movie ? 0 : map.optInt(1) * 341;
      c.drawBitmap(
          a.asset(movie ? "cinema" : "rooms"),
          new Rect(tx, ty, tx + 1536 / mul, ty + 1024 / mul),
          new RectF(ox, oy, w - ox, h - oy),
          pen);
      JSONArray t = map.optJSONArray(2);
      float left = ox + t.optInt(0) * k * mul, top = oy + t.optInt(1) * k * mul;
      tv.set(left, top, left + t.optInt(2) * k * mul, top + t.optInt(3) * k * mul);
    } else {
      c.drawColor(0xff211e32);
      if (type.isEmpty()) tv.setEmpty();
      else tv.set(w * .08f, 0, w * .92f, h * .28f);
      if (hotel) {
        JSONObject furniture = a.room.optJSONObject("furniture");
        for (int x = 0; x < 10; x++)
          for (int y = 0; y < 10; y++) {
            float xx = w * (.5f + (x - y) * .047f), yy = h * (.32f + (x + y) * .033f);
            Path tile = new Path();
            tile.moveTo(xx, yy - h * .032f);
            tile.lineTo(xx + w * .046f, yy);
            tile.lineTo(xx, yy + h * .032f);
            tile.lineTo(xx - w * .046f, yy);
            tile.close();
            pen.setColor((x + y) % 2 == 0 ? 0xff695083 : 0xff785f94);
            c.drawPath(tile, pen);
            int item = furniture == null ? 0 : furniture.optInt("" + (y * 10 + x));
            if (item > 0 && item < 6)
              label(
                  c,
                  new String[] {"", "🪴", "🛋️", "🪵", "📻", "🐈"}[item],
                  xx,
                  yy - w * .02f,
                  w * .05f,
                  Color.WHITE,
                  w * .1f);
          }
      }
    }
    if (!tv.isEmpty()) {
      if (!type.isEmpty() || full) box(c, tv, 0, 0xff080710);
      if (screen != null && !type.isEmpty() && !type.equals("youtube")) pic(c, screen, tv, true);
      else {
        float size = Math.min(a.dp(22), tv.height() * .17f);
        label(
            c,
            type.isEmpty()
                ? "Assistir juntos"
                : type.equals("youtube") ? "YouTube" : "Recebendo tela…",
            tv.centerX(),
            tv.centerY() - size * .5f,
            size,
            Color.WHITE,
            tv.width() * .94f);
        label(
            c,
            type.isEmpty()
                ? "Toque para escolher"
                : type.equals("youtube") ? "Abrir no app YouTube" : "Toque para ampliar",
            tv.centerX(),
            tv.centerY() + size * .83f,
            size * .66f,
            Color.WHITE,
            tv.width() * .94f);
      }
    }
    if (full || a.people == null) {
      c.restoreToCount(save);
      return;
    }
    int count = painted && !movie ? 8 : 18;
    String[] seats = new String[18];
    for (Iterator<String> it = a.people.keys(); it.hasNext(); ) {
      String id = it.next();
      int i = a.people.optJSONObject(id).optInt("seat", -1);
      if (i >= 0 && i < count) seats[i] = id;
    }
    int n = 0;
    for (int i = 0; i < count; i++) {
      String id = seats[i];
      JSONObject p = id == null ? null : a.people.optJSONObject(id);
      float x, y, dx, dy;
      int dir = 0;
      if (painted) {
        int r = i / (movie ? 6 : 4);
        x = ox + map.optJSONArray(3 + r).optInt(i % (movie ? 6 : 4)) * k * mul;
        y = oy + map.optInt((movie ? 6 : 5) + r) * k * mul;
        dx = (movie ? 54 + r * 8 : 84) * k;
        dy = dx * .8f;
      } else if (hotel) {
        if (p == null) continue;
        JSONObject pos = p.optJSONObject("pos");
        if (pos == null) continue;
        int u = pos.optInt("x"), v = pos.optInt("y");
        dir = pos.optInt("dir", 4);
        x = w * (.5f + (u - v) * .047f);
        y = h * (.32f + (u + v) * .033f);
        dx = w * .052f;
        dy = dx * .7f;
      } else {
        if (p == null) continue;
        int cols = a.people.length() < 9 ? 2 : 3, rows = (a.people.length() + cols - 1) / cols;
        float top = tv.isEmpty() ? 0 : tv.bottom, step = (h - top) / rows;
        x = w * (n % cols + .5f) / cols;
        y = top + step * (n / cols + .67f);
        dx = Math.min(w / cols * .42f, step * .4f);
        dy = dx * .7f;
        n++;
        dir = 4;
        box(c, new RectF(x - dx, y - dy * 2, x + dx, y + dy), a.dp(10), 0xff393447);
      }
      chairs[i].set(x - dx, y - dy, x + dx, y + dy * 1.5f);
      if (p == null) continue;
      Bitmap photo = p.optBoolean("cam") ? faces.get(id) : null;
      String data = p.optString("photo");
      if (!data.equals(keys.get(id))) {
        keys.put(id, data);
        photos.remove(id);
        if (data.startsWith("data:image/jpeg;base64,"))
          try {
            byte[] bytes = android.util.Base64.decode(data.substring(23), 0);
            BitmapFactory.Options opts = new BitmapFactory.Options();
            opts.inJustDecodeBounds = true;
            BitmapFactory.decodeByteArray(bytes, 0, bytes.length, opts);
            if (opts.outWidth > 0 && opts.outWidth <= 256 && opts.outHeight <= 256)
              photos.put(id, BitmapFactory.decodeByteArray(bytes, 0, bytes.length));
          } catch (Exception ignored) {
          }
      }
      if (photo == null && !hotel) photo = photos.get(id);
      if (photo != null)
        pic(c, photo, new RectF(x - dx * .7f, y - 1.4f * dx, x + dx * .7f, y), true);
      else {
        int l = (p.optInt("avatar") * 8 + dir) * 32,
            t = (p.optInt("hat") * 6 + p.optInt("shirt")) * 42;
        c.drawBitmap(
            a.asset("cats"),
            new Rect(l, t, l + 32, t + (painted ? 23 : 42)),
            new RectF(
                x - dx * .85f, y - dx * (painted ? 1.19f : 2.1f), x + dx * .85f, y + dx * .06f),
            pixel);
      }
      boolean self = id.equals(a.myId());
      float size = Math.min(a.dp(12), dx * .51f);
      box(c, new RectF(x - dx, y, x + dx, y + size * 1.7f), size, self ? 0xff8758ec : 0xe3201630);
      label(
          c, self ? "Você" : p.optString("name"), x, y + size * .85f, size, Color.WHITE, dx * 1.9f);
    }
    for (int i = 0; i < count; i++) {
      String text = bubbles.get(seats[i]);
      if (text == null || chairs[i].isEmpty()) continue;
      float t = Math.min(a.dp(13), w * .034f), dx = .22f * w;
      float x = Math.max(dx, Math.min(w - dx, chairs[i].centerX())), y = chairs[i].top - 2.4f * t;
      box(c, new RectF(x - dx, y - t, x + dx, y + t), t, Color.WHITE);
      label(c, text, x, y, t, 0xff251940, dx * 2 - t);
    }
    c.restoreToCount(save);
  }

  @Override
  public boolean onTouchEvent(MotionEvent ev) {
    if (ev.getAction() == MotionEvent.ACTION_UP) {
      performClick();
      if (full || tv.contains(ev.getX(), ev.getY())) a.screenTap();
      else if (hotel && a.ready()) {
        float u = (ev.getX() / w - .5f) / .047f, v = (ev.getY() / h - .32f) / .033f;
        a.link.emit(
            "step", RoomLink.obj("x", Math.round((u + v) / 2), "y", Math.round((v - u) / 2)));
      } else for (int i = 0; i < 18; i++) if (chairs[i].contains(ev.getX(), ev.getY())) a.seat(i);
    }
    return true;
  }

  @Override
  public boolean performClick() {
    super.performClick();
    return true;
  }
}
