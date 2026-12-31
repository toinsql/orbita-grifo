package app.vercel.orbitagrifo.mobile;

import static app.vercel.orbitagrifo.mobile.RoomLink.obj;

import android.app.*;
import android.content.*;
import android.content.pm.PackageManager;
import android.graphics.*;
import android.graphics.drawable.GradientDrawable;
import android.media.AudioManager;
import android.media.projection.MediaProjectionManager;
import android.net.Uri;
import android.os.*;
import android.text.*;
import android.text.InputFilter;
import android.view.*;
import android.view.inputmethod.*;
import android.widget.*;
import java.util.*;
import java.util.concurrent.*;
import java.util.regex.*;
import okhttp3.OkHttpClient;
import org.json.*;

public class Main extends Activity implements RoomLink.Listener {
  final Handler main = new Handler(Looper.getMainLooper());
  final OkHttpClient http =
      new OkHttpClient.Builder()
          .readTimeout(65, TimeUnit.SECONDS)
          .connectTimeout(30, TimeUnit.SECONDS)
          .build();
  final Map<String, Bitmap> images = new HashMap<>();
  final int accent = 0xff79d4ff, base = 0xff13121b, panel = 0xff282536;
  final String home = "https://" + RoomLink.HOST + "/";
  SharedPreferences prefs;
  volatile RoomLink link;
  volatile JSONObject room, people, media;
  JSONArray rooms = new JSONArray();
  String group, want, name, token;
  long last;
  int avatar, failures;
  boolean left, noise, chatOpen, muted, front = true, destroyed, waiting;
  Sound sound;
  Lens lens;
  RoomView scene;
  LinearLayout root, top, controls, chatPanel, feed, strip;
  ScrollView scroll;
  TextView title, status, tip;
  EditText draft;
  ImageButton mic, cam, cast, messages;
  final ChatMedia chatMedia = new ChatMedia(this);
  final int[] colors = {0xffbba0ff, 0xffffad73, 0xff9ce192, 0xffffa7c7, 0xff84dbff, 0xffffe68a};

  int dp(int n) {
    return Math.round(getResources().getDisplayMetrics().density * n);
  }

  Deck deck;
  volatile boolean sleeping, miniMode;
  boolean background;
  android.media.SoundPool fx;
  int[] tones = new int[6];

  void cue(int n) {
    if (fx != null && prefs.getBoolean("effects", true) && !sleeping)
      fx.play(tones[n], .32f, .32f, 1, 0, 1f);
  }

  void toggleBackground() {
    if (!ready()) return;
    background = !background;
    if (background
        && Build.VERSION.SDK_INT >= 33
        && checkSelfPermission(android.Manifest.permission.POST_NOTIFICATIONS)
            != PackageManager.PERMISSION_GRANTED)
      requestPermissions(new String[] {android.Manifest.permission.POST_NOTIFICATIONS}, 35);
    keepCall(sound.active());
    note(
        background
            ? "Chamada ativa em segundo plano. Use a notificação para voltar."
            : "Escuta em segundo plano desativada.");
  }

  void keepCall(boolean talking) {
    if (!talking && !background) {
      stopService(new Intent(this, Voice.class));
      return;
    }
    try {
      startForegroundService(new Intent(this, Voice.class).putExtra("mic", talking));
    } catch (RuntimeException e) {
      background = false;
      if (talking) throw e;
      stopService(new Intent(this, Voice.class));
    }
  }

  void mini() {
    if ((scene.screen == null && deck.video == null)
        || !getPackageManager().hasSystemFeature(PackageManager.FEATURE_PICTURE_IN_PICTURE)) {
      note("Abra um vídeo ou uma transmissão num aparelho compatível.");
      return;
    }
    try {
      enterPictureInPictureMode(
          new PictureInPictureParams.Builder()
              .setAspectRatio(new android.util.Rational(16, 9))
              .build());
    } catch (RuntimeException e) {
      note("Janela indisponível.");
    }
  }

  @Override
  public void onUserLeaveHint() {
    super.onUserLeaveHint();
    if (!left
        && !waiting
        && prefs.getBoolean("autopip", true)
        && (scene.screen != null || deck.video != null)
        && !isInPictureInPictureMode()) mini();
  }

  @Override
  public void onStart() {
    super.onStart();
    sleeping = false;
    if (link != null) link.emit("receiveVideo", true);
    if (deck != null && deck.watching && deck.video == null && deck.isVideo()) deck.openVideo();
  }

  Bitmap asset(String key) {
    if (!images.containsKey(key))
      try (java.io.InputStream input = getAssets().open(key + ".png")) {
        images.put(key, BitmapFactory.decodeStream(input));
      } catch (Exception ignored) {
      }
    return images.get(key);
  }

  String myId() {
    return link == null ? "" : link.id;
  }

  GradientDrawable bg(int color, int radius) {
    GradientDrawable d = new GradientDrawable();
    d.setColor(color);
    d.setCornerRadius(dp(radius));
    return d;
  }

  void note(String text) {
    Toast.makeText(this, text, Toast.LENGTH_SHORT).show();
  }

  TextView txt(String text, int size, int color) {
    TextView t = new TextView(this);
    t.setText(text);
    t.setTextSize(size);
    t.setTextColor(color);
    t.setGravity(Gravity.CENTER_VERTICAL);
    return t;
  }

  LinearLayout line(boolean vertical) {
    LinearLayout l = new LinearLayout(this);
    l.setOrientation(vertical ? LinearLayout.VERTICAL : LinearLayout.HORIZONTAL);
    l.setGravity(Gravity.CENTER_VERTICAL);
    return l;
  }

  void add(LinearLayout parent, View v, int w, int h, float weight, int margin) {
    LinearLayout.LayoutParams p =
        new LinearLayout.LayoutParams(w < 0 ? w : dp(w), h < 0 ? h : dp(h), weight);
    p.setMargins(dp(margin), dp(margin), dp(margin), dp(margin));
    parent.addView(v, p);
  }

  ImageButton icon(String key, String hint, Runnable action) {
    ImageButton v = new ImageButton(this);
    v.setImageBitmap(asset(key));
    v.setContentDescription(hint);
    v.setScaleType(ImageView.ScaleType.FIT_CENTER);
    v.setPadding(dp(10), dp(10), dp(10), dp(10));
    v.setBackground(bg(panel, 15));
    v.setOnClickListener(
        x -> {
          cue(0);
          action.run();
        });
    return v;
  }

  EditText field(String hint, int max) {
    EditText input = new EditText(this);
    input.setSingleLine();
    input.setHint(hint);
    input.setTextColor(Color.WHITE);
    input.setTextSize(15);
    input.setFilters(new InputFilter[] {new InputFilter.LengthFilter(max)});
    return input;
  }

  @Override
  public void onCreate(Bundle state) {
    super.onCreate(state);
    setVolumeControlStream(AudioManager.STREAM_VOICE_CALL);
    prefs = getSharedPreferences("orbita", MODE_PRIVATE);
    group = prefs.getString("group", UUID.randomUUID().toString());
    name = prefs.getString("name", "Luna");
    avatar = prefs.getInt("avatar", 0);
    noise = prefs.getBoolean("noise", true);
    want = null;
    sound = new Sound(this);
    fx = new android.media.SoundPool.Builder().setMaxStreams(3).build();
    for (int i = 0; i < tones.length; i++)
      try (android.content.res.AssetFileDescriptor f = getAssets().openFd("tone" + i + ".wav")) {
        tones[i] = fx.load(f, 1);
      } catch (Exception ignore) {
      }
    root = line(true);
    root.setBackgroundColor(base);
    root.setOnApplyWindowInsetsListener(
        (v, i) -> {
          v.setPadding(
              dp(9) + i.getSystemWindowInsetLeft(),
              i.getSystemWindowInsetTop() + dp(4),
              dp(9) + i.getSystemWindowInsetRight(),
              i.getSystemWindowInsetBottom() + dp(6));
          return i.consumeSystemWindowInsets();
        });
    setContentView(root);
    top = line(false);
    add(root, top, -1, 54, 0, 0);
    add(top, icon("Menu", "Salas", this::menu), 42, 42, 0, 2);
    title = txt("Orbit", 19, Color.WHITE);
    title.setTypeface(Typeface.DEFAULT_BOLD);
    title.setSingleLine();
    title.setEllipsize(TextUtils.TruncateAt.END);
    title.setOnClickListener(x -> menu());
    add(top, title, 0, -1, 1, 6);
    add(top, icon("Link2", "Entrar por convite", this::invite), 41, 41, 0, 2);
    ImageButton share = icon("UserPlus", "Copiar convite", this::copy);
    share.setBackground(bg(accent, 14));
    add(top, share, 41, 41, 0, 2);
    add(top, icon("Settings", "Meu perfil", this::settings), 41, 41, 0, 2);
    strip = line(false);
    add(root, strip, -1, 42, 0, 1);
    status = txt("Conectando…", 13, 0xff74dfbe);
    add(strip, status, 0, -1, 1, 5);
    tip = txt("Assistir juntos  ▾", 13, 0xff9bdeff);
    tip.setOnClickListener(v -> mediaMenu());
    add(strip, tip, -2, -1, 0, 5);
    deck = new Deck(this);
    scene = new RoomView(this);
    add(root, scene, -1, 0, 1, 2);
    chatPanel = line(true);
    chatPanel.setBackground(bg(0xff1f1d2b, 16));
    chatPanel.setPadding(dp(9), dp(4), dp(9), dp(4));
    add(root, chatPanel, -1, 0, 1, 3);
    scroll = new ScrollView(this);
    feed = line(true);
    scroll.addView(feed);
    add(chatPanel, scroll, -1, 0, 1, 0);
    LinearLayout compose = line(false);
    add(chatPanel, compose, -1, 50, 0, 0);
    TextView photo = txt("+", 27, accent);
    photo.setContentDescription("Enviar foto");
    photo.setGravity(Gravity.CENTER);
    photo.setBackground(bg(base, 15));
    photo.setOnClickListener(v -> chatMedia.pick());
    add(compose, photo, 44, 44, 0, 1);
    draft = field("Enviar mensagem…", 400);
    draft.setImeOptions(EditorInfo.IME_ACTION_SEND);
    draft.setOnEditorActionListener(
        (v, code, e) -> {
          if (code == EditorInfo.IME_ACTION_SEND) send();
          return true;
        });
    add(compose, draft, 0, -1, 1, 2);
    add(compose, icon("SendHorizontal", "Enviar", this::send), 42, 42, 0, 1);
    controls = line(false);
    add(root, controls, -1, 62, 0, 1);
    mic = icon("MicOff", "Microfone", this::toggleMic);
    cam = icon("VideoOff", "Câmera", this::toggleCam);
    cast = icon("MonitorUp", "Compartilhar tela", this::shareScreen);
    messages = icon("MessageSquare", "Chat", () -> showChat(!chatOpen));
    ImageButton leave = icon("PhoneOff", "Sair ou voltar", this::leave);
    leave.setBackground(bg(0xffcd3c59, 16));
    for (ImageButton button : new ImageButton[] {mic, cam, cast, messages, leave})
      add(controls, button, 0, 48, 1, 4);
    showChat(false);
    left=true;
    status.setText("Escolha um servidor ou abra um convite");
    if(getIntent().getData()!=null) incoming(getIntent().getData());
    else startPage();
  }

  void showChat(boolean open) {
    chatOpen = open;
    chatPanel.setVisibility(open ? View.VISIBLE : View.GONE);
    messages.setBackground(bg(open ? accent : panel, 15));
    if (open) {
      refreshChat();
    } else
      getSystemService(InputMethodManager.class).hideSoftInputFromWindow(draft.getWindowToken(), 0);
  }

  void refreshChat() {
    feed.removeAllViews();
    JSONArray log = room == null ? null : room.optJSONArray("chat");
    if (log == null || log.length() == 0) {
      add(feed, txt("Comece a conversa com a turma.", 14, 0xffc7c2d7), -1, 48, 0, 3);
      return;
    }
    for (int i = 0; i < log.length(); i++) {
      JSONObject m = log.optJSONObject(i);
      TextView who =
          txt(m.optString("name"), 13, colors[Math.max(0, Math.min(5, m.optInt("avatar")))]);
      who.setTypeface(Typeface.DEFAULT_BOLD);
      add(feed, who, -1, -2, 0, 2);
      if (!m.optString("text").isEmpty())
        add(feed, txt(m.optString("text"), 15, Color.WHITE), -1, -2, 0, 2);
      if (m.has("file")) chatMedia.row(m.optJSONObject("file"));
    }
    scroll.post(() -> scroll.fullScroll(View.FOCUS_DOWN));
  }

  void send() {
    if (!ready()) return;
    String value = draft.getText().toString().trim();
    if (value.length() > 0) {
      link.emit("message", value);
      draft.setText("");
    }
  }

  void connect() {
    if (destroyed || left) return;
    if (link != null) link.close();
    RoomLink next = new RoomLink(this);
    link = next;
    status.setText(failures == 0 ? "Conectando…" : "Reconectando…");
    next.connect(http, RoomLink.ADDRESS);
  }

  public void event(RoomLink client, String key, JSONArray a) {
    if (client != link) return;
    if (key.equals("castImage")) {
      if (sleeping || client.id.equals(a.optString(1))) return;
      String b = a.optString(2);
      if (b.length() <= 200000)
        try {
          image(client, a.optString(1), 2, android.util.Base64.decode(b, 0));
        } catch (IllegalArgumentException ignored) {
        }
      return;
    }
    main.post(
        () -> {
          if (link != client || destroyed) return;
          if ("server:removed".equals(key)) {
            left = true;
            want = inviteCode = pendingThread = pendingMessage = null;
            pendingProfile = null;
            showRooms = false;
            if (group.equals(prefs.getString("group", "")))
              prefs.edit().remove("group").remove("room").apply();
            client.close();
            link = null;
            reset();
            rooms = new JSONArray();
            status.setText("Escolha um servidor");
            note("delete".equals(a.optString(1)) ? "Servidor excluído." : "Você saiu do servidor.");
            startPage();
            return;
          }
          if (client.done) return;
          switch (key) {
            case "connected":
              if (!prefs.contains("identity"))
                prefs.edit().putString("identity", java.util.UUID.randomUUID().toString()).apply();
              failures = 0;
              client.emit(
                  "init",
                  group,
                  obj(
                      "identity",
                      prefs.getString("identity", ""),
                      "name",
                      name,
                      "avatar",
                      avatar,
                      "shirt",
                      prefs.getInt("shirt", 0),
                      "hat",
                      prefs.getInt("hat", 0),
                      "photo",
                      prefs.getString("photo", "")));
              break;
            case "links:result":
              JSONObject result=a.optJSONObject(1);
              if(result!=null&&result.has("path"))shareLink(home+result.optString("path").substring(1));
              else note("Sem permissão para convidar ou limite atingido.");
              break;
            case "community":
              community = a.optJSONObject(1);
              prefs.edit().putString("group",group).apply();
              openPendingDestination();
              break;
            case "opened":
              openThread(a.optString(1));
              break;
            case "thread:changed":
              if (conversation.equals(a.optString(1))) client.emit("thread:read", conversation);
              break;
            case "thread:history":
              {
                if (threadDialog == null || !conversation.equals(a.optString(1))) break;
                JSONArray rows = a.optJSONArray(2);
                SpannableStringBuilder text = new SpannableStringBuilder();
                int highlight = -1;
                for (int j = 0; j < rows.length(); j++) {
                  JSONObject m = rows.optJSONObject(j);
                  int start = text.length();
                  text.append(m.optString("name"))
                      .append("   ")
                      .append(m.optString("body"))
                      .append(m.has("file") ? " [anexo]" : "")
                      .append("\n\n");
                  if (m.optString("mid").equals(pendingMessage)) {
                    highlight = start;
                    text.setSpan(new android.text.style.BackgroundColorSpan(0xff204864),
                        start, text.length(), Spanned.SPAN_EXCLUSIVE_EXCLUSIVE);
                  }
                }
                if (pendingMessage != null && highlight == -1) note("Mensagem indisponível.");
                pendingMessage = null;
                final int offset = highlight;
                TextView target = history;
                target.setText(text);
                ScrollView sc = (ScrollView) target.getParent();
                sc.post(() -> {
                  Layout layout = target.getLayout();
                  if (offset < 0 || layout == null) sc.fullScroll(View.FOCUS_DOWN);
                  else sc.scrollTo(0, layout.getLineTop(layout.getLineForOffset(offset)));
                });
                break;
              }
            case "deck":
              deck.receive(a.optJSONObject(1), a.optJSONArray(2));
              break;
            case "music:results":
              deck.results(a.optJSONObject(1));
              break;
            case "voice:removed":
              want = inviteCode = null;
              prefs.edit().remove("room").apply();
              reset();
              showRooms = true;
              connect();
              break;
            case "rooms":
              rooms = a.optJSONArray(1);
              if (room == null && !left && want != null) {
                String r = null;
                for (int i = 0; i < rooms.length(); i++)
                  if (want.equals(rooms.optJSONObject(i).optString("id"))) r = want;
                want = null;
                if(r!=null) client.emit("join", r, inviteCode);else note("Sala indisponível.");
                inviteCode = null;
              }
              break;
            case "position":
              {
                JSONObject p = people == null ? null : people.optJSONObject(a.optString(1));
                if (p != null)
                  try {
                    p.put("pos", a.optJSONObject(2));
                  } catch (JSONException ignored) {
                  }
                scene.invalidate();
                break;
              }
            case "whisper":
              {
                JSONObject msg = a.optJSONObject(1);
                if (msg == null || myId().equals(msg.optString("from"))) break;
                String id = msg.optString("from");
                if (people != null && people.has(id) && hasWindowFocus())
                  new AlertDialog.Builder(this)
                      .setTitle("Privado • " + msg.optString("name"))
                      .setMessage(msg.optString("text"))
                      .setPositiveButton("Responder", (d, w) -> whisper(id))
                      .setNegativeButton("Fechar", null)
                      .show();
                break;
              }
            case "reaction":
              {
                String[] symbols = {
                  "😂", "❤️", "🔥", "🎉", "😭", "🕺", "👏", "💫", "🥁", "🦗", "❌", "🔔", "🎲"
                };
                int k = a.optInt(2, -1);
                if (k >= 0 && k < symbols.length)
                  scene.bubble(a.optString(1), symbols[k] + (k == 12 ? " " + a.optString(3) : ""));
                break;
              }
            case "state":
              state(a.optJSONObject(1));
              break;
            case "created":
              client.emit("join", a.optString(1));
              break;
            case "errorMsg":
              note(a.optString(1));
              if (room == null) status.setText("Escolha uma sala");
              break;
            case "castCode":
              if (!waiting || room == null) return;
              token = RoomLink.HOST + "/" + a.optString(1);
              waiting = false;
              if (Build.VERSION.SDK_INT >= 33
                  && checkSelfPermission(android.Manifest.permission.POST_NOTIFICATIONS)
                      != PackageManager.PERMISSION_GRANTED)
                requestPermissions(
                    new String[] {android.Manifest.permission.POST_NOTIFICATIONS}, 22);
              else capture();
              break;
            case "sync":
              media = a.optJSONObject(1);
              scene.invalidate();
              break;
          }
        });
  }

  void state(JSONObject r) {
    boolean changed = room == null || !r.optString("id").equals(room.optString("id"));
    if (changed) {
      chatMedia.reset();
      deck.reset();
      cue(1);
      if (sleeping) link.emit("receiveVideo", false);
    } else if (people != null && people.length() != r.optJSONObject("people").length())
      cue(people.length() < r.optJSONObject("people").length() ? 1 : 2);
    if (changed) {
      scene.faces.clear();
      scene.bubbles.clear();
      last = 0;
      full(false);
      prefs.edit().putString("group", group).putString("room", r.optString("id")).apply();
    }
    String previous = owner();
    room = r;
    people = r.optJSONObject("people");
    media = r.optJSONObject("media");
    if (changed || media == null || !previous.equals(owner())) {
      scene.screen = null;
      if (media == null && !miniMode) full(false);
    }
    HashSet<String> audio = new HashSet<>();
    for (Iterator<String> it = people.keys(); it.hasNext(); ) {
      String id = it.next();
      if (people.optJSONObject(id).optBoolean("mic")) audio.add(id + "/0");
    }
    if (!owner().isEmpty()) audio.add(owner() + "/3");
    sound.keep(audio);
    scene.photos.keySet().removeIf(k -> !people.has(k));
    scene.keys.keySet().removeIf(k -> !people.has(k));
    scene.faces.keySet().removeIf(key -> !people.has(key));
    title.setText(r.optString("name"));
    status.setText("●  " + people.length() + "/" + r.optInt("capacity", 8) + "   ·   Via servidor");
    tip.setText(media == null ? "Assistir juntos  ▾" : "Telão  ▾");
    JSONArray history = r.optJSONArray("chat");
    if (history != null && history.length() > 0) {
      JSONObject msg = history.optJSONObject(history.length() - 1);
      long time = msg.optLong("time");
      if (!changed && time != last) {
        cue(3);
        String text = msg.optString("text");
        scene.bubble(msg.optString("id"), text.isEmpty() && msg.has("file") ? "Anexo" : text);
        if (!chatOpen) messages.setBackground(bg(0xff79d4ff, 15));
      }
      if (chatOpen && (changed || time != last)) refreshChat();
      last = time;
    } else if (changed && chatOpen) refreshChat();
    controls();
    scene.invalidate();
  }

  String owner() {
    return media == null ? "" : media.optString("owner");
  }

  void image(RoomLink client, String id, int kind, byte[] data) {
    if (sleeping || miniMode && (kind == 1 || deck.video != null)) return;
    if (kind == 2 && !id.equals(owner())) return;
    BitmapFactory.Options options = new BitmapFactory.Options();
    options.inJustDecodeBounds = true;
    BitmapFactory.decodeByteArray(data, 0, data.length, options);
    if (options.outWidth <= 0
        || options.outHeight <= 0
        || (long) options.outWidth * options.outHeight > 4000000L) return;
    options.inJustDecodeBounds = false;
    int bound =
        miniMode
            ? 480
            : kind == 1 ? 320 : Math.max(720, getResources().getDisplayMetrics().widthPixels);
    options.inSampleSize = 1;
    while (options.outWidth / options.inSampleSize > bound * 1.4) options.inSampleSize *= 2;
    Bitmap img = BitmapFactory.decodeByteArray(data, 0, data.length, options);
    if (img == null) return;
    main.post(
        () -> {
          if (sleeping || client != link || people == null || !people.has(id)) return;
          if (kind == 1) scene.faces.put(id, img);
          else if (id.equals(owner())) scene.screen = img;
          scene.invalidate();
        });
  }

  public void frame(RoomLink client, String from, int kind, byte[] data) {
    JSONObject users = people;
    if (link != client || users == null || !users.has(from)) return;
    if (kind == 0 || kind == 3) {
      if (kind == 0 ? !users.optJSONObject(from).optBoolean("mic") : !from.equals(owner())) return;
      sound.receive(from + "/" + kind, data);
    } else image(client, from, kind, data);
  }

  public void disconnected(RoomLink client) {
    main.post(
        () -> {
          if (client != link || destroyed || left) return;
          if(room!=null)want=room.optString("id");
          reset();
          status.setText("Reconectando…");
          main.postDelayed(
              () -> {
                if (link == client) connect();
              },
              Math.min(12000, 1000 << Math.min(4, failures++)));
        });
  }

  void controls() {
    mic.setImageBitmap(asset(sound.active() ? "Mic" : "MicOff"));
    mic.setBackground(bg(sound.active() ? accent : panel, 15));
    cam.setImageBitmap(asset(lens != null ? "Video" : "VideoOff"));
    cam.setBackground(bg(lens != null ? accent : panel, 15));
    cast.setBackground(bg(media != null && owner().equals(myId()) ? accent : panel, 15));
  }

  boolean ready() {
    if (room != null && link != null && !link.done) return true;
    note(left ? "Toque no telefone para voltar à sala." : "Aguarde a conexão com a sala.");
    return false;
  }

  void stopMic() {
    sound.stopInput();
    keepCall(false);
    if (link != null) link.emit("profile", obj("mic", false));
    controls();
  }

  void toggleMic() {
    if (!ready()) return;
    if (sound.active()) {
      stopMic();
      return;
    }
    if (checkSelfPermission(android.Manifest.permission.RECORD_AUDIO)
        != PackageManager.PERMISSION_GRANTED) {
      requestPermissions(new String[] {android.Manifest.permission.RECORD_AUDIO}, 31);
      return;
    }
    try {
      keepCall(true);
      if (!sound.start(
          link,
          noise,
          () ->
              main.post(
                  () -> {
                    stopMic();
                    note("Áudio interrompido");
                  }))) throw new IllegalStateException();
      cue(5);
      link.emit("profile", obj("mic", true));
      controls();
    } catch (RuntimeException e) {
      stopMic();
      note("O microfone está indisponível.");
    }
  }

  void stopCam() {
    if (lens != null) {
      lens.close();
      lens = null;
    }
    if (link != null) link.emit("profile", obj("cam", false));
    scene.faces.remove(myId());
    controls();
    scene.invalidate();
  }

  void toggleCam() {
    if (!ready()) return;
    if (lens != null) {
      stopCam();
      return;
    }
    if (checkSelfPermission(android.Manifest.permission.CAMERA)
        != PackageManager.PERMISSION_GRANTED) {
      requestPermissions(new String[] {android.Manifest.permission.CAMERA}, 32);
      return;
    }
    Lens current = new Lens(this);
    lens = current;
    link.emit("profile", obj("cam", true));
    controls();
    current.start(
        front,
        link,
        b ->
            main.post(
                () -> {
                  if (lens == current) {
                    scene.faces.put(myId(), b);
                    scene.invalidate();
                  }
                }),
        () ->
            main.post(
                () -> {
                  if (lens == current) {
                    stopCam();
                    note("Não foi possível abrir a câmera.");
                  }
                }));
  }

  int shareProfile = 1;
  int projectionSession;

  int[] playbackApps = new int[0];

  void requestProjection() {
    if (!ready() || waiting) return;
    if (playbackApps.length > 0 && checkSelfPermission(android.Manifest.permission.RECORD_AUDIO)
        != PackageManager.PERMISSION_GRANTED) {
      requestPermissions(new String[] {android.Manifest.permission.RECORD_AUDIO}, 36);
      return;
    }
    waiting = true;
    link.emit("castTicket");
  }

  void choosePlayback() {
    // Capture by UID, never the system mix. Apps sharing a UID share one checkbox.
    PackageManager pm = getPackageManager();
    Intent launcher = new Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_LAUNCHER);
    Map<Integer, String> apps = new HashMap<>();
    for (android.content.pm.ResolveInfo info : pm.queryIntentActivities(launcher, 0)) {
      android.content.pm.ApplicationInfo app = info.activityInfo.applicationInfo;
      if (app.uid == android.os.Process.myUid() || app.uid < 10000
          || app.packageName.startsWith("app.vercel.orbitagrifo.")) continue;
      apps.put(app.uid, app.loadLabel(pm).toString() + " · " + app.packageName);
    }
    List<Integer> ids = new ArrayList<>(apps.keySet());
    ids.sort((a, b) -> apps.get(a).compareToIgnoreCase(apps.get(b)));
    String[] labels = new String[ids.size()];
    boolean[] checked = new boolean[ids.size()];
    for (int i = 0; i < labels.length; i++) labels[i] = apps.get(ids.get(i));
    new AlertDialog.Builder(this)
        .setTitle("Áudio · deixe desmarcado para excluir")
        .setMultiChoiceItems(labels, checked, (dialog, index, on) -> checked[index] = on)
        .setPositiveButton("Continuar", (dialog, which) -> {
          ArrayList<Integer> selected = new ArrayList<>();
          for (int i = 0; i < checked.length; i++) if (checked[i]) selected.add(ids.get(i));
          playbackApps = new int[selected.size()];
          for (int i = 0; i < selected.size(); i++) playbackApps[i] = selected.get(i);
          requestProjection();
        })
        .setNegativeButton("Cancelar", null)
        .show();
  }

  void shareScreen() {
    if (!ready() || waiting) return;
    if (myId().equals(owner())) {
      link.emit("media");
      stopService(new Intent(this, Cast.class));
      return;
    }
    new AlertDialog.Builder(this)
        .setTitle("Qualidade da transmissão")
        .setSingleChoiceItems(
            new String[] {
              "Economia · até 854 px · 1,5 Mbps",
              "Equilibrada · até 1280 px · 4 Mbps",
              "Detalhes · até 1920 px · 7 Mbps"
            },
            shareProfile,
            (dialog, index) -> shareProfile = index)
        .setPositiveButton(
            "Continuar",
            (d, w) -> {
              if (ready()) {
                new AlertDialog.Builder(this)
                    .setTitle("Escolha o que mostrar")
                    .setMessage("O Orbit fica protegido e sem áudio na captura. Só o som de mídia ou jogos dos apps marcados pode entrar, mesmo em segundo plano. Alguns apps bloqueiam a gravação. "
                        + "Para ocultar os outros apps, escolha um único aplicativo no seletor "
                        + "do Android, se disponível. Na tela inteira, outros apps e notificações "
                        + "podem aparecer para todos na sala.")
                    .setPositiveButton("Escolher áudio", (dialog, button) -> choosePlayback())
                    .setNeutralButton("Só imagem", (dialog, button) -> {
                      playbackApps = new int[0];
                      requestProjection();
                    })
                    .setNegativeButton("Cancelar", null)
                    .show();
              }
            })
        .setNegativeButton("Cancelar", null)
        .show();
  }

  void capture() {
    if (token != null && ready())
      startActivityForResult(
          getSystemService(MediaProjectionManager.class).createScreenCaptureIntent(), 23);
  }

  @Override
  public void onRequestPermissionsResult(int code, String[] requested, int[] results) {
    super.onRequestPermissionsResult(code, requested, results);
    if (code == 35) return;
    if (code == 36) {
      if (results.length > 0 && results[0] == PackageManager.PERMISSION_GRANTED)
        requestProjection();
      else note("Sem permissão de áudio. Escolha Só imagem para continuar.");
      return;
    }
    if (code == 22) {
      capture();
      return;
    }
    if (results.length == 0 || results[0] != PackageManager.PERMISSION_GRANTED) {
      note("Permissão não concedida.");
      return;
    }
    if (code == 31 && !sound.active()) toggleMic();
    if (code == 32 && lens == null) toggleCam();
  }

  @Override
  protected void onActivityResult(int code, int result, Intent data) {
    super.onActivityResult(code, result, data);
    if (code == ChatMedia.PICK) {
      if (result == RESULT_OK && data != null) chatMedia.prepare(data.getData());
      return;
    }
    if (code == 45) {
      if (result != RESULT_OK || data == null || data.getData() == null) return;
      try {
        Bitmap bmp =
            ImageDecoder.decodeBitmap(
                ImageDecoder.createSource(getContentResolver(), data.getData()),
                (decoder, info, source) -> {
                  decoder.setAllocator(ImageDecoder.ALLOCATOR_SOFTWARE);
                  decoder.setTargetSize(96, 96);
                });
        java.io.ByteArrayOutputStream out = new java.io.ByteArrayOutputStream();
        bmp.compress(Bitmap.CompressFormat.JPEG, 65, out);
        String photo =
            "data:image/jpeg;base64," + android.util.Base64.encodeToString(out.toByteArray(), 2);
        if (photo.length() >= 10500) {
          note("Escolha outra imagem.");
          return;
        }
        prefs.edit().putString("photo", photo).apply();
        profile();
      } catch (Exception e) {
        note("Não foi possível abrir essa imagem.");
      }
      return;
    }
    if (code != 23) return;
    if (result == RESULT_OK && data != null && token != null && ready()) {
      int session = ++projectionSession;
      getWindow().addFlags(WindowManager.LayoutParams.FLAG_SECURE);
      RoomLink audience = link;
      ResultReceiver stopped = new ResultReceiver(main) {
        @Override protected void onReceiveResult(int code, Bundle extras) {
          if (destroyed || session != projectionSession) return;
          if (code == 0) getWindow().clearFlags(WindowManager.LayoutParams.FLAG_SECURE);
          if (code == 1 && link == audience && media != null
              && "android".equals(media.optString("type")) && audience.id.equals(owner())) {
            byte[] block = extras.getByteArray("pcm");
            if (block != null && block.length == 4096) audience.sendMedia(3, block);
          }
        }
      };
      try {
        startForegroundService(new Intent(this, Cast.class)
            .putExtra("ticket", token).putExtra("capture", data)
            .putExtra("playback", playbackApps)
            .putExtra("profile", shareProfile).putExtra("stopped", stopped));
      } catch (RuntimeException error) {
        stopped.send(0, null);
        link.emit("castCancel");
        note("Não foi possível iniciar a transmissão.");
      }
    } else if (link != null) link.emit("castCancel");
    token = null;
  }

  void full(boolean on) {
    scene.full = on;
    deck.strip.setVisibility(on ? View.GONE : View.VISIBLE);
    if (deck.video != null) deck.video.setVisibility(on && !miniMode ? View.GONE : View.VISIBLE);
    if (on) showChat(false);
    top.setVisibility(on ? View.GONE : View.VISIBLE);
    controls.setVisibility(on ? View.GONE : View.VISIBLE);
    scene.invalidate();
  }

  void screenTap() {
    if (scene.full) {
      full(false);
      return;
    }
    if (media == null) mediaMenu();
    else if ("youtube".equals(media.optString("type"))) youtube();
    else full(true);
  }

  void youtube() {
    if (media == null || !media.optString("video").matches("[A-Za-z0-9_-]{11}")) return;
    long pos = (long) media.optDouble("time", 0);
    if (media.optBoolean("playing"))
      pos +=
          Math.max(
              0,
              (System.currentTimeMillis() - media.optLong("stamp", System.currentTimeMillis()))
                  / 1000);
    Uri uri =
        Uri.parse(
            "https://www.youtube.com/watch?v=" + media.optString("video") + "&t=" + pos + "s");
    try {
      startActivity(new Intent(Intent.ACTION_VIEW, uri).setPackage("com.google.android.youtube"));
    } catch (ActivityNotFoundException e) {
      note("Instale o aplicativo YouTube para assistir.");
    }
  }

  void mediaMenu() {
    if (!ready()) return;
    boolean yt = media != null && "youtube".equals(media.optString("type"));
    ArrayList<String> items =
        new ArrayList<>(Arrays.asList("Compartilhar minha tela", "Colocar vídeo do YouTube"));
    if (media != null) {
      items.add(yt ? "Abrir no YouTube" : "Ampliar ou reduzir");
      items.add("Encerrar transmissão");
    }
    choose(
        "Telão",
        items,
        i -> {
          if (!ready()) return;
          switch (i) {
            case 0:
              shareScreen();
              break;
            case 1:
              ask(
                  "Assistir juntos",
                  "Link do YouTube",
                  "",
                  600,
                  v -> {
                    Matcher m =
                        Pattern.compile(
                                "^(?:https?://)?(?:(?:www|m|music)\\.)?(?:youtu\\.be/|youtube\\.com/(?:watch\\?(?:[^#]*&)?v=|shorts/|embed/|live/))([A-Za-z0-9_-]{11})(?:[?&#/].*)?$")
                            .matcher(v);
                    if (!m.matches()) {
                      note("Confira o link do YouTube.");
                      return;
                    }
                    if (ready()) link.emit("media", obj("type", "youtube", "video", m.group(1)));
                  });
              break;
            case 2:
              if (yt) youtube();
              else full(!scene.full);
              break;
            case 3:
              link.emit("media");
              break;
          }
        });
  }

  void choose(String label, List<String> options, java.util.function.IntConsumer cb) {
    AlertDialog sheet =
        new AlertDialog.Builder(this, android.R.style.Theme_Material_Dialog_Alert)
            .setTitle(label)
            .setItems(
                options.toArray(new String[0]),
                (d, i) -> {
                  cue(0);
                  cb.accept(i);
                })
            .create();
    sheet.show();
    Window win = sheet.getWindow();
    if (win != null) {
      win.setGravity(Gravity.BOTTOM);
      win.setBackgroundDrawable(bg(0xff20202d, 22));
      win.setLayout(Math.min(dp(540), getResources().getDisplayMetrics().widthPixels), -2);
    }
  }

  void ask(
      String title,
      String placeholder,
      String value,
      int length,
      java.util.function.Consumer<String> cb) {
    EditText field = field(placeholder, length);
    field.setText(value);
    field.setSelectAllOnFocus(true);
    new AlertDialog.Builder(this)
        .setTitle(title)
        .setView(field)
        .setPositiveButton(
            "Continuar",
            (d, w) -> {
              String v = field.getText().toString().trim();
              if (!v.isEmpty()) cb.accept(v);
              else note("Preencha o campo.");
            })
        .setNegativeButton("Cancelar", null)
        .show();
  }

  JSONObject community;
  String conversation = "", inviteCode;
  AlertDialog threadDialog;
  TextView history;

  void channels() {
    if (community == null || link == null) return;
    JSONArray threads = community.optJSONArray("threads"),
        members = community.optJSONArray("members");
    List<String> names = new ArrayList<>(), destinations = new ArrayList<>();
    for (int i = 0; i < threads.length(); i++) {
      JSONObject t = threads.optJSONObject(i);
      JSONArray peers = t.optJSONArray("members");
      String label = t.optString("name");
      if (peers != null && label.isEmpty())
        for (int j = 0; j < members.length(); j++) {
          JSONObject person = members.optJSONObject(j);
          if (!person.optString("uid").equals(community.optString("me"))
              && peers.toString().contains(person.optString("uid")))
            label = person.optString("name");
        }
      names.add((peers == null ? "# " : "DM · ") + label);
      destinations.add(t.optString("id"));
    }
    int count = names.size();
    for (int i = 0; i < members.length(); i++) {
      JSONObject person = members.optJSONObject(i);
      if (person.optString("uid").equals(community.optString("me"))) continue;
      names.add("Conversar com " + person.optString("name"));
      destinations.add(person.optString("uid"));
    }
    choose(
        community.optString("name"),
        names,
        i -> {
          if (link == null) return;
          if (i < count) openThread(destinations.get(i));
          else
            link.emit(
                "community:action",
                obj("type", "dm", "ids", new JSONArray().put(destinations.get(i))));
        });
  }

  void openThread(String id) {
    if (link == null) return;
    if (threadDialog != null) threadDialog.dismiss();
    conversation = id;
    LinearLayout column = new LinearLayout(this);
    column.setOrientation(LinearLayout.VERTICAL);
    ScrollView sc = new ScrollView(this);
    history = txt("", 15, Color.WHITE);
    history.setPadding(dp(14), dp(10), dp(14), dp(10));
    sc.addView(history);
    column.addView(sc, new LinearLayout.LayoutParams(-1, dp(210)));
    EditText entry = field("Mensagem", 1600);
    column.addView(entry);
    threadDialog =
        new AlertDialog.Builder(this)
            .setTitle("Conversa")
            .setView(column)
            .setPositiveButton("Enviar", null)
            .setNegativeButton("Fechar", null)
            .create();
    AlertDialog dialog = threadDialog;
    dialog.setOnDismissListener(
        d -> {
          if (threadDialog == dialog) {
            conversation = "";
            threadDialog = null;
          }
        });
    dialog.show();
    dialog
        .getButton(AlertDialog.BUTTON_POSITIVE)
        .setOnClickListener(
            v -> {
              if (link != null && entry.length() > 0) {
                link.emit(
                    "thread:write",
                    obj("op", "send", "id", id, "text", entry.getText().toString()));
                entry.setText("");
              }
            });
    link.emit("thread:read", id);
  }

  void menu() {
    ArrayList<String> items = new ArrayList<>(), ids = new ArrayList<>();
    for (int i = 0; i < rooms.length(); i++) {
      JSONObject r = rooms.optJSONObject(i);
      ids.add(r.optString("id"));
      items.add(
          r.optString("name") + "   ·   " + r.optInt("count") + "/" + r.optInt("capacity", 18));
    }
    items.add("+ Criar sala");
    items.add("Editar sala atual");
    items.add("Entrar por convite");
    items.add("Canais e mensagens diretas");
    choose(
        "Salas",
        items,
        i -> {
          if (i < ids.size()) {
            String next = ids.get(i);
            if (left) {
              left = false;
              want = next;
              connect();
            } else if (link != null
                && !link.done
                && !next.equals(room == null ? "" : room.optString("id"))) {
              stopMic();
              stopCam();
              link.emit("join", next);
            }
          } else if (i == ids.size() + 2) invite();
          else if (i == ids.size() + 3) channels();
          else if (link!=null && (i==ids.size() || ready())) {
            boolean edit = i > ids.size();
            String old = room==null?"":room.optString("id");
            ask(
                edit ? "Editar sala" : "Criar sala",
                "Nome da sala",
                edit ? room.optString("name") : "",
                24,
                n ->
                    choose(
                        "Cenário",
                        Arrays.asList("Noite lilás", "Aurora", "Pôr do sol"),
                        theme -> {
                          if (link!=null && (!edit || ready()))
                            link.emit(
                                "custom", obj("name", n, "theme", theme, "id", edit ? old : ""));
                        }));
          }
        });
  }

  void seat(int index) {
    if (!ready()) return;
    for (Iterator<String> it = people.keys(); it.hasNext(); ) {
      String id = it.next();
      JSONObject p = people.optJSONObject(id);
      if (p.optInt("seat") == index) {
        if (id.equals(myId())) settings();
        else participant(id);
        return;
      }
    }
    link.emit("seat", index);
  }

  void profile() {
    prefs.edit().putString("name", name).putInt("avatar", avatar).apply();
    if (link != null)
      link.emit(
          "profile",
          obj(
              "name",
              name,
              "avatar",
              avatar,
              "shirt",
              prefs.getInt("shirt", 0),
              "hat",
              prefs.getInt("hat", 0),
              "photo",
              prefs.getString("photo", "")));
  }

  void whisper(String id) {
    if (!ready() || !people.has(id)) return;
    ask(
        "Privado • " + people.optJSONObject(id).optString("name"),
        "Mensagem temporária via servidor",
        "",
        400,
        v -> {
          if (ready() && people.has(id)) link.emit("whisper", id, v);
        });
  }

  void participant(String id) {
    if (!ready() || !people.has(id)) return;
    choose(
        people.optJSONObject(id).optString("name"),
        Arrays.asList("Volume da voz", "Volume da transmissão", "Mensagem privada"),
        i -> {
          if (i == 2) {
            whisper(id);
            return;
          }
          String k = id + (i == 0 ? "/0" : "/3");
          SeekBar bar = new SeekBar(this);
          bar.setMax(200);
          bar.setProgress(sound.volumes.getOrDefault(k, 100));
          bar.setPadding(dp(24), dp(20), dp(24), dp(20));
          AlertDialog dialog =
              new AlertDialog.Builder(this)
                  .setTitle("Volume • " + bar.getProgress() + "%")
                  .setView(bar)
                  .setPositiveButton("Pronto", null)
                  .create();
          bar.setOnSeekBarChangeListener(
              new SeekBar.OnSeekBarChangeListener() {
                public void onProgressChanged(SeekBar b, int v, boolean user) {
                  sound.volumes.put(k, v);
                  dialog.setTitle("Volume • " + v + "%");
                }

                public void onStartTrackingTouch(SeekBar b) {}

                public void onStopTrackingTouch(SeekBar b) {}
              });
          dialog.show();
        });
  }

  @Override
  public void onPictureInPictureModeChanged(boolean pip, android.content.res.Configuration config) {
    super.onPictureInPictureModeChanged(pip, config);
    miniMode = pip;
    full(pip);
    scene.setVisibility(pip && deck.video != null ? View.GONE : View.VISIBLE);
    if (link != null) link.emit("receiveVideo", pip && deck.video != null ? false : true);
    strip.setVisibility(pip ? View.GONE : View.VISIBLE);
  }

  void settings() {
    choose(
        "Meu perfil • " + name,
        Arrays.asList(
            "Alterar meu nome",
            "Personagem",
            "Supressão de ruído • " + (noise ? "ligada" : "desligada"),
            muted ? "Ouvir participantes" : "Silenciar participantes",
            front ? "Usar câmera traseira" : "Usar câmera frontal",
            "Sobre a conexão",
            "Foto da galeria",
            "Remover foto",
            "Trocar de sala",
            "Cenário",
            "Janela flutuante",
            "Reagir",
            "Participantes",
            "Moletom",
            "Acessório",
            background ? "Desativar escuta em segundo plano" : "Manter chamada em segundo plano",
            prefs.getBoolean("autopip", true)
                ? "Desativar minijanela automática"
                : "Minijanela automática",
            prefs.getBoolean("effects", true)
                ? "Desligar efeitos sonoros"
                : "Ligar efeitos sonoros"),
        i -> {
          if (i == 0)
            ask(
                "Meu perfil",
                "Seu nome",
                name,
                22,
                v -> {
                  name = v;
                  profile();
                });
          if (i == 1)
            choose(
                "Avatar",
                Arrays.asList("Alex", "Davi", "Lia", "Bia", "Kai", "Mel"),
                x -> {
                  avatar = x;
                  profile();
                });
          if (i == 2) {
            noise = !noise;
            prefs.edit().putBoolean("noise", noise).apply();
            sound.setFilter(noise);
            note(noise ? "Filtro ligado quando disponível." : "Filtro desativado.");
          }
          if (i == 3) {
            muted = !muted;
            sound.mute(muted);
            note(muted ? "Som desligado" : "Som ligado");
          }
          if (i == 4) {
            front = !front;
            if (lens != null) {
              stopCam();
              toggleCam();
            }
          }
          if (i == 13)
            choose(
                "Moletom",
                Arrays.asList("Lilás", "Rosa", "Verde", "Azul", "Laranja", "Cinza"),
                v -> {
                  prefs.edit().putInt("shirt", v).apply();
                  profile();
                });
          if (i == 14)
            choose(
                "Acessório",
                Arrays.asList("Nenhum", "Boné", "Fone", "Óculos"),
                v -> {
                  prefs.edit().putInt("hat", v).apply();
                  profile();
                });
          if (i == 6)
            startActivityForResult(new Intent(Intent.ACTION_GET_CONTENT).setType("image/*"), 45);
          if (i == 7) {
            prefs.edit().remove("photo").apply();
            profile();
          }
          if (i == 8 && ready())
            choose(
                "Trocar de sala",
                Arrays.asList("Call", "Cenário", "Hotel"),
                v -> {
                  if (ready()) link.emit("join", new String[] {"chill", "cine", "games"}[v]);
                });
          if (i == 9 && ready())
            choose(
                "Cenário",
                Arrays.asList(
                    "Apartamento",
                    "Cinema",
                    "Cobertura",
                    "Cabana",
                    "Praia",
                    "Estúdio",
                    "Estação",
                    "Cafeteria",
                    "Quarto RGB",
                    "Piscina"),
                v -> {
                  if (ready()) link.emit("ambience", obj("mode", "scene", "scene", v));
                });
          if (i == 10) mini();
          if (i == 15) toggleBackground();
          if (i == 16)
            prefs.edit().putBoolean("autopip", !prefs.getBoolean("autopip", true)).apply();
          if (i == 17)
            prefs.edit().putBoolean("effects", !prefs.getBoolean("effects", true)).apply();
          if (i == 11 && ready())
            choose(
                "Reagir",
                Arrays.asList(
                    "😂",
                    "❤️",
                    "🔥",
                    "🎉",
                    "😭",
                    "🕺",
                    "👏",
                    "💫",
                    "🥁",
                    "🦗",
                    "❌",
                    "🔔",
                    "🎲 Sortear"),
                v -> {
                  if (ready()) link.emit("reaction", v);
                });
          if (i == 12 && ready()) {
            ArrayList<String> ids = new ArrayList<>(), names = new ArrayList<>();
            for (Iterator<String> it = people.keys(); it.hasNext(); ) {
              String k = it.next();
              if (!k.equals(myId())) {
                ids.add(k);
                names.add(people.optJSONObject(k).optString("name"));
              }
            }
            if (ids.isEmpty()) note("Convide um amigo.");
            else choose("Participantes", names, v -> participant(ids.get(v)));
          }
          if (i == 5)
            new AlertDialog.Builder(this)
                .setTitle("Chamadas pelo Render")
                .setMessage(
                    "A mídia passa pelo servidor, sem criptografia de ponta a ponta. O telão recebe"
                        + " até 960 pixels de largura e cerca de 7 quadros por segundo. Use Wi-Fi e"
                        + " convide apenas pessoas de confiança.")
                .setPositiveButton("Entendi", null)
                .show();
        });
  }

  void copy() {
    if (!ready()) return;
    link.emit("links:create",obj("kind","invite","room",room.optString("id"),"mins",60,"uses",5));
  }
  void shareLink(String url){
    new AlertDialog.Builder(this)
        .setTitle("Convidar amigos")
        .setMessage("Convite para os canais públicos e esta sala. Válido por uma hora ou cinco usos.")
        .setPositiveButton(
            "Copiar link",
            (d, w) -> {
              getSystemService(android.content.ClipboardManager.class)
                  .setPrimaryClip(ClipData.newPlainText("Orbit", url));
              note("Convite copiado");
            })
        .setNeutralButton(
            "Compartilhar",
            (d, w) ->
                startActivity(
                    Intent.createChooser(
                        new Intent(Intent.ACTION_SEND)
                            .setType("text/plain")
                            .putExtra(Intent.EXTRA_TEXT, url),
                        "Enviar convite")))
        .show();
  }

  void invite() {
    ask(
        "Entrar por convite",
        "Cole o link da sala",
        "",
        500,
        v -> {
          String value = v.trim();
          if (value.matches("[a-zA-Z0-9_-]{16}")) value = "invite/" + value;
          if (value.matches("(invite|server|user|call|hotel|channel|message)/[a-zA-Z0-9_-]{16}"))
            value = home + value;
          incoming(Uri.parse(value));
        });
  }
  boolean showRooms;
  String pendingThread, pendingMessage;
  JSONObject pendingProfile;
  AlertDialog invitePreview;
  void openPendingDestination() {
    if (community == null || link == null) return;
    if (pendingProfile != null) {
      JSONObject person = pendingProfile;
      pendingProfile = null;
      AlertDialog.Builder card = new AlertDialog.Builder(this)
          .setTitle(person.optString("name"))
          .setMessage(person.optString("role") + "\n" + person.optString("bio"))
          .setNegativeButton("Fechar", null);
      String uid = person.optString("uid");
      if (!uid.isEmpty() && !uid.equals(community.optString("me"))) {
        card.setPositiveButton("Mensagem direta", (d,i) -> {
          if (link != null) link.emit("community:action",
              obj("type","dm","ids",new JSONArray().put(uid)));
        });
      }
      card.show();
    } else if (pendingThread != null) {
      String id = pendingThread;
      pendingThread = null;
      openThread(id);
    } else if (showRooms) {
      showRooms = false;
      menu();
    }
  }
  int invitation;
  void startPage(){
    List<String> entries=new ArrayList<>();
    entries.add("Entrar por convite");
    entries.add("Criar servidor");
    if(prefs.contains("group"))entries.add("Abrir último servidor");
    choose("Orbit",entries,i->{
      if(i==0){invite();return;}
      group=i==1 ? UUID.randomUUID().toString() : prefs.getString("group",group);
      want=null;showRooms=true;left=false;connect();
    });
  }
  void incoming(Uri u){
    int serial=++invitation;
    if (invitePreview != null) invitePreview.dismiss();
    if(u==null || !u.isHierarchical() || u.getFragment()!=null){note("Convite inválido.");return;}
    String path;
    if("https".equals(u.getScheme()) && RoomLink.HOST.equals(u.getAuthority())){
      path=u.getPath();
      if("/".equals(path)){
        JSONObject dest=obj("group",u.getQueryParameter("grupo"),"room",u.getQueryParameter("sala"),"ticket",u.getQueryParameter("convite"));
        if (!dest.optString("group").matches("[-a-z0-9]{8,50}") ||
            !dest.optString("room").matches("[-a-z0-9]{1,50}")) {
          note("Convite inválido."); return;
        }
        previewLink("Convite de versão anterior",()->{if(serial==invitation)acceptLink(dest);});return;
      }
    }else if("concordsky".equals(u.getScheme()))path="/"+u.getAuthority()+u.getPath();
    else{note("Use um convite do Orbit.");return;}
    if(path==null || !path.matches("/(invite|server|user|call|hotel|channel|message)/[a-zA-Z0-9_-]{16}") || u.getQuery()!=null){note("Convite inválido.");return;}
    requestLink(path,false,serial);
  }
  void requestLink(String path,boolean accept,int serial){
    new Thread(()->{
      okhttp3.Request.Builder req=new okhttp3.Request.Builder().url(home+"api/links"+path);
      if(accept)req.post(okhttp3.RequestBody.create(null,new byte[0]));
      try(okhttp3.Response result=http.newBuilder().followRedirects(false).build().newCall(req.build()).execute()){
        if(!result.isSuccessful())throw new java.io.IOException();
        JSONObject d=new JSONObject(result.body().string());
        main.post(()->{
          if(destroyed || serial!=invitation)return;
          if(accept)acceptLink(d);
          else previewLink(d.optString("title")+" · "+d.optString("server")+"\nConvite de "+d.optString("by"),()->{if(serial==invitation)requestLink(path,true,serial);});
        });
      }catch(Exception e){main.post(()->{if(!destroyed&&serial==invitation){note("Convite expirado ou indisponível.");if(link==null)startPage();}});}
    }).start();
  }
  void previewLink(String label,Runnable yes){
    invitePreview = new AlertDialog.Builder(this).setTitle(label)
        .setMessage(room==null ? "Abrir este destino?" : "Se precisar mudar de servidor ou sala, a chamada atual será encerrada. Continuar?")
        .setNegativeButton("Cancelar",(d,i)->{if(link==null) startPage();})
        .setOnCancelListener(d->{if(link==null) startPage();})
        .setPositiveButton("Abrir",(d,i)->yes.run()).show();
  }
  void acceptLink(JSONObject d){
    String g=d.optString("group"),r=d.optString("room",null);
    if(!g.matches("[-a-z0-9]{8,50}") || (r!=null&&!r.matches("[-a-z0-9]{1,50}"))){note("Convite inválido.");return;}
    String kind = d.optString("kind");
    pendingThread = "channel".equals(kind) ? d.optString("target") :
        "message".equals(kind) ? d.optString("thread", null) :
        "server".equals(kind) ? "geral" : null;
    pendingMessage = "message".equals(kind) ? d.optString("target", null) : null;
    pendingProfile = "user".equals(kind) ? d.optJSONObject("profile") : null;
    showRooms = r == null && pendingThread == null && pendingProfile == null;
    if (g.equals(group) && !left && link != null && !link.done && community != null &&
        (r == null || (room != null && r.equals(room.optString("id"))))) {
      openPendingDestination();
      return;
    }
    if(link!=null)link.close();
    reset();rooms=new JSONArray();group=g;want=r;
    inviteCode=d.optString("ticket",null);
    left=false;connect();
  }

  void reset() {
    chatMedia.reset();
    background = false;
    deck.reset();
    if (threadDialog != null) threadDialog.dismiss();
    community = null;
    stopCam();
    stopMic();
    sound.close();
    stopService(new Intent(this, Cast.class));
    room = null;
    people = null;
    media = null;
    token = null;
    waiting = false;
    scene.faces.clear();
    scene.bubbles.clear();
    scene.screen = null;
    full(false);
    showChat(false);
    draft.setText("");
    title.setText("Orbit");
    tip.setText("Assistir juntos  ▾");
    controls();
  }

  void leave() {
    if (left) {
      if(want==null){startPage();return;}
      left = false;
      connect();
      return;
    }
    want = room == null ? "cine" : room.optString("id");
    cue(2);
    left = true;
    if (link != null) link.close();
    reset();
    status.setText("Toque no telefone para voltar");
  }

  @Override
  public void onNewIntent(Intent intent) {
    super.onNewIntent(intent);
    setIntent(intent);
    if(intent.getData()!=null)incoming(intent.getData());
    if ("orbita.mute".equals(intent.getAction())) stopMic();
    if ("orbita.end".equals(intent.getAction()) && !left) leave();
  }

  @Override
  public void onStop() {
    sleeping = true;
    if (link != null) link.emit("receiveVideo", false);
    if (deck.video != null) deck.release();
    scene.screen = null;
    scene.faces.clear();
    scene.photos.clear();
    scene.keys.clear();
    for (String key : new String[] {"people", "rooms", "skyloft", "cinema"}) images.remove(key);
    if (lens != null) stopCam();
    super.onStop();
  }

  @Override
  public void onBackPressed() {
    if (scene.full) full(false);
    else if (chatOpen) showChat(false);
    else if (left) finish();
    else
      new AlertDialog.Builder(this)
          .setTitle("Sair da chamada e fechar?")
          .setPositiveButton("Sair", (d, w) -> finish())
          .setNegativeButton("Cancelar", null)
          .show();
  }

  @Override
  public void onDestroy() {
    destroyed = true;
    if (fx != null) {
      fx.release();
      fx = null;
    }
    if (link != null) link.close();
    reset();
    chatMedia.worker.shutdownNow();
    main.removeCallbacksAndMessages(null);
    http.dispatcher().executorService().shutdown();
    super.onDestroy();
  }
}
