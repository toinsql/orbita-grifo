package app.vercel.orbitagrifo.mobile;

import static app.vercel.orbitagrifo.mobile.RoomLink.obj;

import android.app.*;
import android.graphics.Color;
import android.media.*;
import android.os.*;
import android.view.*;
import android.webkit.*;
import android.widget.*;
import java.util.*;
import org.json.*;

// Playback is per device. Only queue commands and clock state cross the socket.
final class Deck {
  final Main a;
  final LinearLayout strip;
  final TextView label, play;
  JSONObject d = new JSONObject();
  JSONArray lists = new JSONArray(), q = new JSONArray();
  String token = "", request = "";
  MediaPlayer audio;
  WebView video;
  long synced = -1;
  boolean prepared, watching, pausedHere;

  Deck(Main a) {
    this.a = a;
    strip = a.line(false);
    strip.setBackground(a.bg(0xff241f36, 14));
    a.add(a.root, strip, -1, 46, 0, 1);
    label = button("♫  Música e vídeo", this::menu, 1);
    play = button("▶", () -> send(d.optBoolean("playing") ? "pause" : "play"), 0);
    button("▶│", () -> send("skip"), 0).setContentDescription("Pular para próxima");
    button("☰", a::channels, 0).setContentDescription("Canais e DMs");
  }

  TextView button(String title, Runnable action, int weight) {
    TextView v = a.txt(title, 14, 0xffece5ff);
    v.setGravity(Gravity.CENTER);
    v.setSingleLine();
    v.setEllipsize(android.text.TextUtils.TruncateAt.END);
    v.setOnClickListener(
        x -> {
          a.cue(0);
          action.run();
        });
    a.add(strip, v, weight == 1 ? 0 : 46, -1, weight, 0);
    return v;
  }

  void send(String op) {
    emit(obj("op", op, "token", token));
  }

  void emit(JSONObject v) {
    if (a.ready()) a.link.emit("deck", v);
  }

  boolean owns() {
    return q.length() > 0
        && a.community != null
        && q.optJSONObject(0).optString("owner").equals(a.community.optString("me"));
  }

  boolean locked() {
    return q.length() > 0 && !owns() && q.optJSONObject(0).optBoolean("exclusive");
  }

  void command(String op, double value) {
    emit(obj("op", op, "token", token, "value", value));
  }

  void videoControls() {
    final String current = token;
    JSONObject item = q.optJSONObject(0);
    ArrayList<String> names = new ArrayList<>();
    ArrayList<Runnable> actions = new ArrayList<>();
    java.util.function.BiConsumer<String, Runnable> row =
        (n, r) -> {
          names.add(n);
          actions.add(r);
        };
    if (owns())
      row.accept(
          item.optBoolean("exclusive") ? "Permitir controle de todos" : "Apenas eu controlo",
          () ->
              emit(
                  obj(
                      "op",
                      "access",
                      "token",
                      current,
                      "exclusive",
                      !item.optBoolean("exclusive"))));
    if (!locked()) {
      row.accept(
          d.optBoolean("playing") ? "Pausar para todos" : "Reproduzir para todos",
          () -> send(d.optBoolean("playing") ? "pause" : "play"));
      if (!item.optBoolean("live")) {
        row.accept("Voltar 10 segundos", () -> command("jump", -10));
        row.accept("Avançar 10 segundos", () -> command("jump", 10));
        row.accept(
            "Ir para um trecho",
            () -> {
              int max = d.optInt("duration");
              if (max <= 0) {
                a.ask(
                    "Ir para o segundo",
                    "Tempo em segundos",
                    "",
                    7,
                    v -> {
                      try {
                        if (token.equals(current)) command("seek", Integer.parseInt(v));
                      } catch (Exception ignored) {
                        a.note("Use somente números.");
                      }
                    });
                return;
              }
              SeekBar bar = new SeekBar(a);
              bar.setMax(max);
              bar.setProgress(
                  (int)
                      (d.optDouble("time")
                          + (d.optBoolean("playing")
                              ? Math.max(0, System.currentTimeMillis() - d.optLong("stamp"))
                                  * d.optDouble("rate", 1)
                                  / 1000
                              : 0)));
              AlertDialog dialog =
                  new AlertDialog.Builder(a)
                      .setTitle("Posição do vídeo")
                      .setView(bar)
                      .setPositiveButton(
                          "Ir",
                          (x, y) -> {
                            if (token.equals(current)) command("seek", bar.getProgress());
                          })
                      .setNegativeButton("Cancelar", null)
                      .show();
              bar.setOnSeekBarChangeListener(
                  new SeekBar.OnSeekBarChangeListener() {
                    public void onStartTrackingTouch(SeekBar s) {}

                    public void onStopTrackingTouch(SeekBar s) {}

                    public void onProgressChanged(SeekBar s, int v, boolean b) {
                      dialog.setTitle(String.format(Locale.ROOT, "%d:%02d", v / 60, v % 60));
                    }
                  });
            });
        JSONArray rates = d.optJSONArray("rates");
        if (rates != null && rates.length() > 1)
          row.accept(
              "Velocidade · " + d.optDouble("rate", 1) + "×",
              () -> {
                List<String> options = new ArrayList<>();
                for (int i = 0; i < rates.length(); i++) options.add(rates.optDouble(i) + "×");
                a.choose(
                    "Velocidade",
                    options,
                    i -> {
                      if (current.equals(token)) command("rate", rates.optDouble(i));
                    });
              });
      }
    }
    row.accept(
        "Qualidade individual", () -> a.note("Toque na engrenagem do vídeo e escolha Qualidade."));
    row.accept("Janela flutuante", a::mini);
    a.choose(
        locked()
            ? "Controle de " + item.optString("by")
            : item.optBoolean("live") ? "Ao vivo" : "Controles do vídeo",
        names,
        i -> {
          if (token.equals(current)) actions.get(i).run();
        });
  }

  void menu() {
    if (!a.ready()) return;
    ArrayList<String> names = new ArrayList<>();
    ArrayList<Runnable> actions = new ArrayList<>();
    java.util.function.BiConsumer<String, Runnable> row =
        (n, r) -> {
          names.add(n);
          actions.add(r);
        };
    row.accept(
        "＋  Buscar música",
        () ->
            a.ask(
                "Buscar música",
                "Artista, título ou link do YouTube Music",
                "",
                500,
                v -> {
                  request = UUID.randomUUID().toString();
                  if (a.ready()) a.link.emit("music:search", obj("query", v, "id", request));
                  a.note("Buscando versões disponíveis…");
                }));
    row.accept(
        "＋  Vídeo do YouTube",
        () ->
            a.ask(
                "Bot de vídeo",
                "Link do vídeo",
                "",
                500,
                v ->
                    a.choose(
                        "Quem pode controlar?",
                        Arrays.asList("Todos na sala", "Só eu"),
                        k ->
                            emit(
                                obj(
                                    "op",
                                    "add",
                                    "kind",
                                    "video",
                                    "url",
                                    v,
                                    "exclusive",
                                    k == 1)))));
    row.accept("Playlists da sala  ·  " + lists.length(), this::library);
    if (q.length() > 0) {
      row.accept("Ver fila  ·  " + q.length(), this::queue);
      row.accept("Embaralhar próximas", () -> send("shuffle"));
      if (!locked())
        row.accept(
            d.optBoolean("loop") ? "Desligar repetição" : "Repetir fila", () -> send("loop"));
      if (!locked() && !q.optJSONObject(0).optBoolean("live"))
        row.accept("Recomeçar", () -> send("restart"));
      if (isVideo()) {
        row.accept("Controles do vídeo", this::videoControls);
        row.accept(
            video == null ? "Assistir aqui" : "Fechar vídeo neste aparelho",
            () -> {
              if (video == null) {
                watching = true;
                openVideo();
              } else {
                watching = false;
                release();
              }
            });
      } else {
        row.accept(
            "Volume da música",
            () -> {
              SeekBar bar = new SeekBar(a);
              bar.setMax(100);
              bar.setProgress(a.prefs.getInt("skyMusic", 60));
              bar.setOnSeekBarChangeListener(
                  new SeekBar.OnSeekBarChangeListener() {
                    public void onStartTrackingTouch(SeekBar s) {}

                    public void onStopTrackingTouch(SeekBar s) {}

                    public void onProgressChanged(SeekBar s, int v, boolean b) {
                      a.prefs.edit().putInt("skyMusic", v).apply();
                      if (audio != null) audio.setVolume(v / 100f, v / 100f);
                    }
                  });
              new AlertDialog.Builder(a)
                  .setTitle("Volume só para mim")
                  .setView(bar)
                  .setPositiveButton("Pronto", null)
                  .show();
            });
        row.accept(
            pausedHere ? "Ouvir neste aparelho" : "Silenciar música só para mim",
            () -> {
              pausedHere = !pausedHere;
              if (pausedHere) release();
              else openAudio();
            });
      }
      if (!locked())
        row.accept(
            "Encerrar bot e limpar fila",
            () ->
                new AlertDialog.Builder(a)
                    .setMessage("Limpar a fila para todos?")
                    .setPositiveButton("Encerrar", (x, y) -> send("stop"))
                    .setNegativeButton("Cancelar", null)
                    .show());
    }
    row.accept("Janela flutuante", a::mini);
    row.accept(
        a.background ? "Desativar escuta em segundo plano" : "Manter chamada em segundo plano",
        a::toggleBackground);
    row.accept("Opções de tela", a::mediaMenu);
    a.choose("Central da chamada", names, i -> actions.get(i).run());
  }

  void results(JSONObject r) {
    if (!request.equals(r.optString("id")) || a.sleeping) return;
    JSONArray rows = r.optJSONArray("items");
    if (rows == null || rows.length() == 0) {
      a.note(r.optString("error", "Nenhuma versão encontrada. Tente outro título."));
      return;
    }
    ArrayList<String> names = new ArrayList<>();
    for (int i = 0; i < rows.length(); i++) {
      JSONObject x = rows.optJSONObject(i);
      int sec = x.optInt("duration");
      names.add(
          x.optString("title")
              + "\n"
              + x.optString("artist")
              + String.format(Locale.ROOT, "  ·  %d:%02d", sec / 60, sec % 60));
    }
    a.choose(
        "Adicionar à fila",
        names,
        i -> emit(obj("op", "select", "source", rows.optJSONObject(i).optString("source"))));
  }

  void library() {
    ArrayList<String> names = new ArrayList<>();
    names.add("Salvar fila atual");
    for (int i = 0; i < lists.length(); i++) {
      JSONObject x = lists.optJSONObject(i);
      names.add(x.optString("name") + "  ·  " + x.optInt("count"));
    }
    a.choose(
        "Playlists",
        names,
        i -> {
          if (i == 0) {
            if (q.length() == 0) a.note("Adicione algo à fila primeiro.");
            else
              a.ask(
                  "Salvar fila",
                  "Nome da playlist",
                  "",
                  36,
                  n -> emit(obj("op", "save", "name", n)));
            return;
          }
          JSONObject x = lists.optJSONObject(i - 1);
          boolean own =
              a.community != null && x.optString("owner").equals(a.community.optString("me"));
          a.choose(
              x.optString("name"),
              own
                  ? Arrays.asList("Adicionar à fila", "Excluir")
                  : Arrays.asList("Adicionar à fila"),
              k -> emit(obj("op", k == 0 ? "load" : "delete", "id", x.optString("id"))));
        });
  }

  void queue() {
    final JSONArray items = q;
    ArrayList<String> names = new ArrayList<>();
    for (int i = 0; i < items.length(); i++) {
      JSONObject x = items.optJSONObject(i);
      names.add(
          (i == 0 ? "▶  " : i + "   ")
              + x.optString("title")
              + "\n"
              + x.optString("provider")
              + "  ·  "
              + x.optString("by"));
    }
    a.choose(
        "Fila compartilhada",
        names,
        i -> {
          if (i == 0) {
            menu();
            return;
          }
          String id = items.optJSONObject(i).optString("id");
          a.choose(
              "Editar fila",
              Arrays.asList("Tocar a seguir", "Subir", "Descer", "Remover"),
              k ->
                  emit(
                      obj(
                          "op",
                          k == 3 ? "remove" : "move",
                          "id",
                          id,
                          "to",
                          k == 0 ? 1 : i + (k == 1 ? -1 : 1))));
        });
  }

  boolean isVideo() {
    return q.length() > 0 && "video".equals(q.optJSONObject(0).optString("kind"));
  }

  void receive(JSONObject next, JSONArray saved) {
    if (a.room == null || !a.room.optString("id").equals(next.optString("room"))) return;
    d = next;
    lists = saved;
    q = next.optJSONArray("queue");
    String key = next.isNull("token") ? "" : next.optString("token");
    boolean changed = !key.equals(token);
    if (changed) release();
    token = key;
    label.setText(
        q.length() == 0
            ? "♫  Música e vídeo"
            : (isVideo() ? "▶  Orbit Vídeo · " : "♫  Orbit Música · ")
                + q.optJSONObject(0).optString("title"));
    play.setText(d.optBoolean("playing") ? "Ⅱ" : "▶");
    play.setEnabled(q.length() > 0 && !locked());
    strip.getChildAt(2).setEnabled(q.length() > 0 && !locked());
    play.setContentDescription(d.optBoolean("playing") ? "Pausar para todos" : "Tocar para todos");
    if (q.length() == 0) return;
    if (changed) {
      a.cue(4);
      if (isVideo()) {
        if (watching && !a.sleeping) openVideo();
      } else if (!pausedHere) openAudio();
    } else sync();
  }

  void openAudio() {
    if (q.length() == 0 || isVideo() || audio != null) return;
    String id = q.optJSONObject(0).optString("source");
    boolean file = "MP3".equals(q.optJSONObject(0).optString("provider"));
    boolean song = "YouTube Music".equals(q.optJSONObject(0).optString("provider"));
    if (!id.matches(song ? "[a-zA-Z0-9_-]{11}" : file ? "[a-f0-9-]{36}" : "[a-zA-Z0-9]{3,18}")) return;
    final String key = token;
    try {
      MediaPlayer p = audio = new MediaPlayer();
      p.setAudioAttributes(
          new AudioAttributes.Builder()
              .setUsage(AudioAttributes.USAGE_MEDIA)
              .setContentType(AudioAttributes.CONTENT_TYPE_MUSIC)
              .build());
      p.setDataSource(
          song ? a.home+"api/song/"+key : file
              ? a.home + "api/audio/" + id
              : "https://api.audius.co/v1/tracks/" + id + "/stream?app_name=Orbit");
      float volume = a.prefs.getInt("skyMusic", 60) / 100f;
      p.setVolume(volume, volume);
      p.setOnPreparedListener(
          mp -> {
            if (audio == mp) {
              prepared = true;
              sync();
            }
          });
      p.setOnCompletionListener(
          mp -> {
            if (mp == audio && key.equals(token)) send("end");
          });
      p.setOnErrorListener(
          (mp, what, extra) -> {
            if (mp == audio) {
              release();
              pausedHere = true;
              a.note("Faixa indisponível. Tente outra versão.");
            }
            return true;
          });
      p.prepareAsync();
    } catch (Exception e) {
      release();
      pausedHere = true;
      a.note("Não foi possível iniciar a música.");
    }
  }

  void sync() {
    if (synced == d.optLong("stamp")) return;
    if (prepared && audio != null) {
      boolean on = d.optBoolean("playing");
      long ms =
          (long) (d.optDouble("time") * 1000)
              + (on ? Math.max(0, System.currentTimeMillis() - d.optLong("stamp")) : 0);
      if (Math.abs(ms - audio.getCurrentPosition()) > 1200)
        audio.seekTo(ms, MediaPlayer.SEEK_CLOSEST);
      if (on) audio.start();
      else if (audio.isPlaying()) audio.pause();
      synced = d.optLong("stamp");
    }
    if (video != null) video.evaluateJavascript("window.skySync && skySync(" + clock() + ")", null);
  }

  String clock() {
    return obj(
            "rate",
            d.optDouble("rate", 1),
            "live",
            isVideo() && q.optJSONObject(0).optBoolean("live"),
            "playing",
            d.optBoolean("playing"),
            "time",
            d.optDouble("time", 0),
            "stamp",
            d.optLong("stamp"))
        .toString();
  }

  void openVideo() {
    if (!isVideo() || video != null) return;
    a.full(false);
    String id = q.optJSONObject(0).optString("source");
    if (!id.matches("[A-Za-z0-9_-]{11}")) return;
    try (java.util.Scanner scanner =
        new java.util.Scanner(a.getAssets().open("players.js"), "UTF-8")) {
      String script = scanner.useDelimiter("\\A").next();
      WebView w = video = new WebView(a);
      w.setBackgroundColor(Color.BLACK);
      w.getSettings().setJavaScriptEnabled(true);
      w.getSettings().setAllowFileAccess(false);
      w.getSettings().setAllowContentAccess(false);
      w.getSettings().setMediaPlaybackRequiresUserGesture(false);
      w.setWebViewClient(
          new WebViewClient() {
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest req) {
              return req.isForMainFrame();
            }

            public void onPageFinished(WebView view, String url) {
              if (video == view) sync();
            }
          });
      a.root.addView(w, a.root.indexOfChild(a.scene), new LinearLayout.LayoutParams(-1, 0, 1.5f));
      w.loadDataWithBaseURL(
          "https://orbita-grifo.onrender.com/",
          "<meta name='viewport'"
              + " content='width=device-width,initial-scale=1'><style>body,iframe{margin:0;border:0;width:100%;height:100%}</style><div"
              + " id='provider'></div><script>"
              + script
              + ";window.skySync=createDeckPlayer({provider:'YouTube',source:'"
              + id
              + "'},location.origin,e=>(window.skyEvents=window.skyEvents||[]).push(e));skySync("
              + clock()
              + ")</script>",
          "text/html",
          "UTF-8",
          null);
      a.main.postDelayed(poll, 1400);
    } catch (Exception e) {
      release();
      a.note("Vídeo indisponível.");
    }
  }

  final Runnable poll =
      new Runnable() {
        public void run() {
          final WebView w = video;
          if (w == null || a.sleeping) return;
          w.evaluateJavascript(
              "(()=>{return window.skyEvents?.shift()})()",
              r -> {
                if (w != video) return;
                if (r != null && r.startsWith("{"))
                  try {
                    JSONObject info = new JSONObject(r);
                    info.put("op", "info");
                    info.put("token", token);
                    emit(info);
                  } catch (JSONException ignored) {
                  }
                if ("\"end\"".equals(r) && !locked()) send("end");
                if ("\"error\"".equals(r)) a.note("O vídeo não permite reprodução aqui.");
              });
          a.main.postDelayed(this, 1200);
        }
      };

  void release() {
    a.main.removeCallbacks(poll);
    synced = -1;
    prepared = false;
    if (audio != null) {
      MediaPlayer old = audio;
      audio = null;
      old.release();
    }
    if (video != null) {
      a.root.removeView(video);
      video.destroy();
      video = null;
      a.scene.setVisibility(View.VISIBLE);
    }
  }

  void reset() {
    release();
    watching = false;
    token = "";
    q = new JSONArray();
    lists = new JSONArray();
    label.setText("♫  Música e vídeo");
  }
}
