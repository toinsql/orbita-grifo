package app.vercel.orbitagrifo.cast;
import android.app.*;
import android.os.*;
import android.content.*;
import android.graphics.*;
import android.hardware.display.*;
import android.media.*;
import android.media.projection.*;
import android.util.*;
import android.widget.Toast;
import java.io.ByteArrayOutputStream;
import okhttp3.*;

public class Cast extends Service {
  MediaProjection projection;
  VirtualDisplay display;
  ImageReader reader;
  HandlerThread worker;
  Handler main=new Handler(Looper.getMainLooper());
  WebSocket socket;
  OkHttpClient client=new OkHttpClient();
  volatile boolean paired,done;
  long nextFrame;
  int maxEdge, bitsPerMs, jpegQuality = 78;
  ResultReceiver stopped;
  public IBinder onBind(Intent i){return null;}
  void fail(String text){
    main.post(()->{if(!done){Toast.makeText(this,text,Toast.LENGTH_LONG).show();stopSelf();}});
  }
  public int onStartCommand(Intent i,int flags,int id){
    if(i==null||i.getBooleanExtra("stop",false)||socket!=null){stopSelf();return START_NOT_STICKY;}
    stopped=i.getParcelableExtra("stopped");
    int profile=i.getIntExtra("profile",1);
    maxEdge=profile==0?854:profile==2?1920:1280;
    bitsPerMs=profile==0?1500:profile==2?7000:4000;
    String[] ticket=i.getStringExtra("ticket").split("/");
    NotificationManager nm=getSystemService(NotificationManager.class);
    nm.createNotificationChannel(new NotificationChannel("screen","Tela compartilhada",NotificationManager.IMPORTANCE_DEFAULT));
    PendingIntent stop=PendingIntent.getService(this,1,new Intent(this,Cast.class).putExtra("stop",true),PendingIntent.FLAG_IMMUTABLE);
    startForeground(5,new Notification.Builder(this,"screen").setSmallIcon(android.R.drawable.ic_menu_view)
       .setContentTitle("Orbit • Compartilhando tela").setContentText(ticket[0]).setOngoing(true)
       .addAction(new Notification.Action.Builder(null,"Parar",stop).build()).build());
    try{
      Intent data=i.getParcelableExtra("capture");
      projection=getSystemService(MediaProjectionManager.class).getMediaProjection(Activity.RESULT_OK,data);
      projection.registerCallback(new MediaProjection.Callback(){
        public void onStop(){stopSelf();}
        public void onCapturedContentResize(int w,int h){if(display!=null&&!done&&w>0&&h>0)resize(w,h);}
      },main);
      int[] playback=i.getIntArrayExtra("playback");
      if(playback!=null && playback.length>0 && stopped!=null) startPlayback(playback);
      worker=new HandlerThread("Frames");worker.start();
      DisplayMetrics dm=getResources().getDisplayMetrics();
      resize(dm.widthPixels,dm.heightPixels);
      socket=client.newWebSocket(new Request.Builder().url("wss://"+ticket[0]+"/api/room?EIO=4&transport=websocket").build(),new WebSocketListener(){
        public void onMessage(WebSocket ws,String msg){
          if(msg.startsWith("0"))ws.send("40");
          else if(msg.startsWith("40"))ws.send("42[\"castJoin\",\""+ticket[1]+"\"]");
          else if(msg.equals("2"))ws.send("3");
          else if(msg.startsWith("42[\"castReady\""))paired=true;
          else if(msg.startsWith("42[\"castStop\"")||msg.equals("41"))fail("Transmissão encerrada. Para voltar, gere um novo código.");
        }
        public void onFailure(WebSocket ws,Throwable t,Response r){fail("Falha de conexão. Gere outro código na sala.");}
        public void onClosed(WebSocket ws,int code,String reason){fail("Conexão encerrada.");}
      });
      main.postDelayed(()->{if(!paired)fail("Código expirado ou sala indisponível.");},12000);
    }catch(Exception e){fail("Não foi possível iniciar a captura.");}
    return START_NOT_STICKY;
  }
  void startPlayback(int[] uids) {
    new Thread(() -> {
      AudioRecord input=null;
      try {
        AudioPlaybackCaptureConfiguration.Builder config =
            new AudioPlaybackCaptureConfiguration.Builder(projection)
                .addMatchingUsage(AudioAttributes.USAGE_MEDIA)
                .addMatchingUsage(AudioAttributes.USAGE_GAME);
        for(int uid:uids) {
          if(uid<10000 || uid==android.os.Process.myUid()) throw new IllegalArgumentException();
          config.addMatchingUid(uid);
        }
        AudioFormat format = new AudioFormat.Builder()
            .setEncoding(AudioFormat.ENCODING_PCM_16BIT)
            .setSampleRate(48000)
            .setChannelMask(AudioFormat.CHANNEL_IN_MONO).build();
        input=new AudioRecord.Builder().setAudioFormat(format)
            .setAudioPlaybackCaptureConfig(config.build())
            .setBufferSizeInBytes(Math.max(16384, AudioRecord.getMinBufferSize(
                48000,AudioFormat.CHANNEL_IN_MONO,AudioFormat.ENCODING_PCM_16BIT))).build();
        input.startRecording();
        while(!done) {
          byte[] pcm=new byte[4096];
          for(int offset=0;offset<pcm.length && !done;) {
            int count=input.read(pcm,offset,pcm.length-offset);
            if(count<=0) throw new IllegalStateException();
            offset+=count;
          }
          if(paired && !done) {
            Bundle data=new Bundle();
            data.putByteArray("pcm",pcm);
            stopped.send(1,data);
          }
        }
      } catch(RuntimeException e) {
        main.post(() -> {
          if(!done) Toast.makeText(this,"Áudio dos apps indisponível. Transmitindo só imagem.",
              Toast.LENGTH_LONG).show();
        });
      } finally {
        if(input!=null) input.release();
      }
    },"Orbit playback").start();
  }

  void resize(int width,int height){
    float factor=Math.min(1f,(float)maxEdge/Math.max(width,height));
    int w=Math.max(2,Math.round(width*factor)),h=Math.max(2,Math.round(height*factor));
    int dpi=getResources().getDisplayMetrics().densityDpi;
    ImageReader old=reader;
    if(old!=null&&old.getWidth()==w&&old.getHeight()==h)return;
    reader=ImageReader.newInstance(w,h,PixelFormat.RGBA_8888,3);
    reader.setOnImageAvailableListener(this::capture,new Handler(worker.getLooper()));
    if(display==null)display=projection.createVirtualDisplay("Orbit",w,h,dpi,DisplayManager.VIRTUAL_DISPLAY_FLAG_AUTO_MIRROR,reader.getSurface(),null,main);
    else{display.resize(w,h,dpi);display.setSurface(reader.getSurface());}
    if(old!=null)new Handler(worker.getLooper()).post(old::close);
  }
  void capture(ImageReader src){
    try(Image im=src.acquireLatestImage()){
      long now=SystemClock.elapsedRealtime();
      if(im==null||!paired||done||socket==null||now<nextFrame)return;
      if(socket.queueSize()>64000){
        jpegQuality=Math.max(36,jpegQuality-8);
        nextFrame=now+120;
        return;
      }
      Image.Plane p=im.getPlanes()[0];
      Bitmap raw=Bitmap.createBitmap(p.getRowStride()/p.getPixelStride(),im.getHeight(),Bitmap.Config.ARGB_8888);
      raw.copyPixelsFromBuffer(p.getBuffer());
      Bitmap frame=Bitmap.createBitmap(raw,0,0,im.getWidth(),im.getHeight());
      ByteArrayOutputStream bytes=new ByteArrayOutputStream();
      // Keep the Base64 payload under the server limit, even for noisy scenes.
      int quality=jpegQuality;
      while(true){
        bytes.reset();
        frame.compress(Bitmap.CompressFormat.JPEG,quality,bytes);
        if(bytes.size()<148000)break;
        if(quality>32){quality=Math.max(32,quality-16);continue;}
        Bitmap smaller=Bitmap.createScaledBitmap(frame,Math.max(1,frame.getWidth()/2),
            Math.max(1,frame.getHeight()/2),true);
        if(frame!=raw)frame.recycle();
        frame=smaller;
        quality=56;
      }
      if(!done){
        String packet="42[\"castFrame\",\""+Base64.encodeToString(bytes.toByteArray(),Base64.NO_WRAP)+"\"]";
        if(!socket.send(packet))fail("Transmissão interrompida.");
        // The server accepts one frame every 95 ms. Pace encoded bytes, not raw pixels.
        int interval=(packet.length()*8+bitsPerMs-1)/bitsPerMs;
        nextFrame=SystemClock.elapsedRealtime()+Math.max(100,interval);
        jpegQuality=Math.max(36,Math.min(84,interval>145?quality-4:quality+2));
      }
      frame.recycle();if(raw!=frame)raw.recycle();
    }catch(RuntimeException e){if(src==reader&&!done)fail("Falha na captura da tela.");}
  }
  public void onDestroy(){
    done=true;paired=false;
    main.removeCallbacksAndMessages(null);
    if(socket!=null)socket.cancel();
    if(display!=null)display.release();
    if(projection!=null)projection.stop();
    if(stopped!=null)stopped.send(0,null);
    if(reader!=null)new Handler(worker.getLooper()).post(reader::close);
    if(worker!=null)worker.quitSafely();
    client.dispatcher().executorService().shutdown();
    stopForeground(STOP_FOREGROUND_REMOVE);
    super.onDestroy();
  }
}
