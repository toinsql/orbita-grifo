package app.vercel.orbitagrifo.mobile;

import android.app.*;
import android.content.*;
import android.graphics.*;
import android.net.Uri;
import android.view.*;
import android.widget.*;
import java.io.*;
import java.util.concurrent.*;
import okhttp3.*;
import org.json.JSONObject;

final class ChatMedia {
  static final int PICK = 87;
  final Main a;
  final ExecutorService worker = Executors.newSingleThreadExecutor();
  volatile int session;
  int pickerSession = -1;
  AlertDialog dialog;

  ChatMedia(Main activity) { a = activity; }

  void reset() {
    session++;
    if (dialog != null) dialog.dismiss();
    dialog = null;
  }

  void pick() {
    if (!a.ready()) return;
    pickerSession = session;
    Intent open = new Intent(Intent.ACTION_OPEN_DOCUMENT).setType("image/*")
        .addCategory(Intent.CATEGORY_OPENABLE);
    try { a.startActivityForResult(open, PICK); }
    catch (ActivityNotFoundException e) { a.note("Não encontrei um seletor de imagens."); }
  }

  Bitmap decode(ImageDecoder.Source source) throws IOException {
    return ImageDecoder.decodeBitmap(source, (decoder, info, src) -> {
      int w = info.getSize().getWidth(), h = info.getSize().getHeight();
      double scale = Math.min(1.0, 2048.0 / Math.max(w, h));
      decoder.setAllocator(ImageDecoder.ALLOCATOR_SOFTWARE);
      decoder.setTargetSize(Math.max(1,(int)(w*scale)), Math.max(1,(int)(h*scale)));
    });
  }

  void prepare(Uri uri) {
    if (pickerSession != session || uri == null || !"content".equals(uri.getScheme()) || !a.ready()) return;
    pickerSession = -1;
    int turn = session;
    worker.execute(() -> {
      try {
        Bitmap photo = decode(ImageDecoder.createSource(a.getContentResolver(), uri));
        a.main.post(() -> { if (turn == session) preview(photo, true, ""); });
      } catch (Exception e) {
        a.main.post(() -> { if (turn == session) a.note("Não foi possível abrir esta imagem."); });
      }
    });
  }

  void preview(Bitmap photo, boolean outgoing, String text) {
    ImageView image = new ImageView(a);
    image.setAdjustViewBounds(true);
    image.setMaxHeight(a.getResources().getDisplayMetrics().heightPixels / 2);
    image.setImageBitmap(photo);
    image.setContentDescription(outgoing ? "Foto selecionada" : "Foto da chamada");
    LinearLayout box = a.line(true);
    box.setPadding(a.dp(14),a.dp(8),a.dp(14),a.dp(8));
    a.add(box, image, -1, -2, 0, 0);
    AlertDialog.Builder b = new AlertDialog.Builder(a).setView(box)
        .setNegativeButton(outgoing ? "Cancelar" : "Fechar", null);
    if (outgoing) {
      EditText caption = a.field("Legenda opcional", 400);
      caption.setText(text);
      a.add(box, caption, -1, -2, 0, 4);
      b.setTitle("Enviar foto").setPositiveButton("Enviar",
          (d, which) -> upload(photo, caption.getText().toString().trim()));
    }
    dialog = b.show();
  }

  void upload(Bitmap photo, String caption) {
    if (!a.ready()) return;
    int turn = session;
    RoomLink link = a.link;
    String room = a.room.optString("id");
    AlertDialog progress = new AlertDialog.Builder(a).setMessage("Preparando foto…")
        .setCancelable(false).setNegativeButton("Cancelar", (d, which) -> session++).show();
    dialog = progress;
    worker.execute(() -> {
      boolean success = false;
      try {
        ByteArrayOutputStream bytes = new ByteArrayOutputStream();
        if (!photo.compress(Bitmap.CompressFormat.JPEG, 90, bytes)) throw new IOException();
        ChatImage.upload(a.http, a.home, link, room, caption, bytes.toByteArray(),
            () -> turn == session && a.link == link && !link.done,
            percent -> a.main.post(() -> {
              if (turn == session) progress.setMessage("Enviando foto · " + percent + "%");
            }));
        success = true;
      } catch (Exception ignored) {}
      final boolean sent = success;
      a.main.post(() -> {
        if (turn != session) return;
        progress.dismiss();
        if (!sent) {
          a.note("Não consegui enviar. Confira a conexão e as permissões da sala.");
          preview(photo, true, caption);
        }
      });
    });
  }

  void row(JSONObject file) {
    if (file == null || !file.optString("key").matches("[a-zA-Z0-9_-]{32}")) return;
    String url = a.home + "api/attachment/" + file.optString("key");
    String type = file.optString("type");
    boolean photo = type.startsWith("image/");
    String label = photo ? "Abrir foto" : type.startsWith("audio/") ? "Ouvir áudio" : "Assistir ao vídeo";
    TextView button = a.txt(label + "  ·  " + Math.max(1, file.optLong("size") / 1024) + " KB", 14, a.accent);
    button.setPadding(a.dp(12),0,a.dp(12),0);
    button.setGravity(Gravity.CENTER_VERTICAL);
    button.setBackground(a.bg(a.base, 12));
    button.setOnClickListener(v -> {
      if (photo) load(url);
      else play(url);
    });
    a.add(a.feed, button, -1, 46, 0, 4);
  }

  void load(String url) {
    int turn = session;
    Call call = a.http.newCall(new Request.Builder().url(url).build());
    AlertDialog loading = new AlertDialog.Builder(a).setMessage("Abrindo foto…")
        .setNegativeButton("Cancelar", null).show();
    dialog = loading;
    loading.setOnDismissListener(d -> call.cancel());
    worker.execute(() -> {
      Bitmap bitmap = null;
      try (Response response = call.execute()) {
        if (!response.isSuccessful() || response.body().contentLength() < 1 ||
            response.body().contentLength() > ChatImage.LIMIT) throw new IOException();
        bitmap = decode(ImageDecoder.createSource(java.nio.ByteBuffer.wrap(response.body().bytes())));
      } catch (Exception ignored) {}
      final Bitmap result = bitmap;
      a.main.post(() -> {
        if (session != turn || !loading.isShowing()) return;
        loading.dismiss();
        if (result != null) preview(result, false, "");
        else a.note("Foto indisponível ou expirada.");
      });
    });
  }

  void play(String url) {
    VideoView player = new VideoView(a);
    player.setAudioFocusRequest(android.media.AudioManager.AUDIOFOCUS_NONE);
    player.setMediaController(new MediaController(a));
    AlertDialog viewer = new AlertDialog.Builder(a).setView(player).setNegativeButton("Fechar", null).show();
    dialog = viewer;
    viewer.setOnDismissListener(d -> player.stopPlayback());
    player.setOnErrorListener((p, what, extra) -> {
      viewer.dismiss();
      a.note("Mídia expirada ou formato incompatível.");
      return true;
    });
    player.setVideoURI(Uri.parse(url));
    player.start();
  }
}
