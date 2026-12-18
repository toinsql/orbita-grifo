package app.vercel.orbitagrifo.mobile;

import android.app.*;
import android.content.*;
import android.os.*;

public final class Voice extends Service {
  public IBinder onBind(Intent intent) {
    return null;
  }

  public int onStartCommand(Intent intent, int flags, int id) {
    NotificationManager m = getSystemService(NotificationManager.class);
    m.createNotificationChannel(
        new NotificationChannel("call", "Chamadas", NotificationManager.IMPORTANCE_LOW));
    PendingIntent back =
        PendingIntent.getActivity(
            this,
            2,
            new Intent(this, Main.class).addFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP),
            PendingIntent.FLAG_IMMUTABLE);
    PendingIntent silence =
        PendingIntent.getActivity(
            this,
            3,
            new Intent(this, Main.class)
                .setAction("orbita.mute")
                .addFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP),
            PendingIntent.FLAG_IMMUTABLE);
    boolean active = intent != null && intent.getBooleanExtra("mic", false);
    PendingIntent end =
        PendingIntent.getActivity(
            this,
            4,
            new Intent(this, Main.class)
                .setAction("orbita.end")
                .addFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP),
            PendingIntent.FLAG_IMMUTABLE);
    startForeground(
        10,
        new Notification.Builder(this, "call")
            .setSmallIcon(android.R.drawable.ic_btn_speak_now)
            .setContentTitle(
                active ? "Concord Sky • Microfone ligado" : "Concord Sky • Ouvindo a chamada")
            .setContentText("Toque para voltar à chamada")
            .setContentIntent(back)
            .setOngoing(true)
            .addAction(
                new Notification.Action.Builder(
                        null, active ? "Silenciar" : "Sair da chamada", active ? silence : end)
                    .build())
            .build(),
        active && Build.VERSION.SDK_INT >= 30
            ? android.content.pm.ServiceInfo.FOREGROUND_SERVICE_TYPE_MICROPHONE
            : android.content.pm.ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PLAYBACK);
    return START_NOT_STICKY;
  }

  public void onTaskRemoved(Intent intent) {
    stopSelf();
  }
}
