package app.vercel.orbitagrifo.cast;
import android.app.*;
import android.os.*;
import android.content.*;
import android.media.projection.*;
import android.widget.*;
import android.view.*;
import android.graphics.Color;

public class Main extends Activity {
  EditText code;
  String ticket;
  TextView label(String s,int size){
    TextView v=new TextView(this);v.setText(s);v.setTextSize(size);v.setPadding(0,22,0,22);
    return v;
  }
  public void onCreate(Bundle b){
    super.onCreate(b);
    if(b!=null) ticket=b.getString("ticket");
    ScrollView scroll=new ScrollView(this);
    LinearLayout box=new LinearLayout(this);
    box.setOrientation(LinearLayout.VERTICAL);
    box.setPadding(56,150,56,120);
    scroll.setBackgroundColor(Color.rgb(24,21,36));
    scroll.addView(box);setContentView(scroll);
    box.addView(label("Concord Sky Tela",32));
    box.addView(label("Na sua sala, toque em Compartilhar tela e copie o código. Só use o código gerado no seu próprio celular.",17));
    code=new EditText(this);code.setHint("Código da sala");code.setSingleLine();box.addView(code);
    box.addView(label("Todos na sala verão a imagem enviada pelo servidor, sem áudio interno. Escolha um único app quando possível. Oculte notificações e informações privadas.",15));
    Button start=new Button(this);start.setText("Escolher o que transmitir");start.setBackgroundColor(Color.rgb(124,79,210));box.addView(start);
    Button stop=new Button(this);stop.setText("Parar transmissão");box.addView(stop);
    stop.setOnClickListener(v->stopService(new Intent(this,Cast.class)));
    start.setOnClickListener(v->{
      ticket=code.getText().toString().trim();
      if(!ticket.matches("(orbita-grifo[.]vercel[.]app|[a-z0-9-]+[.]onrender[.]com)/[a-f0-9]{24}")){
        code.setError("Cole o código completo gerado no Concord Sky.");return;
      }
      new AlertDialog.Builder(this).setTitle("Transmitir sua tela?").setMessage("Destino: "+ticket.split("/")[0]+"\nConfirme que é o mesmo site aberto na sua sala.")
      .setNegativeButton("Cancelar",null).setPositiveButton("Continuar",(d,w)->{
        stopService(new Intent(this,Cast.class));
        startActivityForResult(getSystemService(MediaProjectionManager.class).createScreenCaptureIntent(),11);
      }).show();
    });
    if(Build.VERSION.SDK_INT>=33)requestPermissions(new String[]{"android.permission.POST_NOTIFICATIONS"},12);
  }
  public void onSaveInstanceState(Bundle state){super.onSaveInstanceState(state);state.putString("ticket",ticket);}
  protected void onActivityResult(int req,int result,Intent data){
    super.onActivityResult(req,result,data);
    if(req==11&&result==RESULT_OK&&data!=null&&ticket!=null){
      startForegroundService(new Intent(this,Cast.class).putExtra("capture",data).putExtra("ticket",ticket));
      code.setText("");moveTaskToBack(true);
    }
  }
}
