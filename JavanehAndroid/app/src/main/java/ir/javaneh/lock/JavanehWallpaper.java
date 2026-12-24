package ir.javaneh.lock;

import android.app.KeyguardManager;
import android.app.WallpaperManager;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.content.SharedPreferences;
import android.graphics.*;
import android.os.Build;
import android.os.Handler;
import android.os.Looper;
import android.os.PowerManager;
import android.service.wallpaper.WallpaperService;
import android.text.Layout;
import android.text.StaticLayout;
import android.text.TextDirectionHeuristics;
import android.text.TextPaint;
import android.view.SurfaceHolder;
import java.util.ArrayList;
import java.util.List;

public final class JavanehWallpaper extends WallpaperService {
    private final Handler main=new Handler(Looper.getMainLooper());
    private final List<Screen> screens=new ArrayList<>();
    private Store.Entry item;
    private boolean armed=true,registered;
    private KeyguardManager keyguard;
    private PowerManager power;
    private final BroadcastReceiver receiver=new BroadcastReceiver(){@Override public void onReceive(Context c,Intent i){switch(i.getAction()){
        case Intent.ACTION_SCREEN_OFF:armed=true;break;
        case Intent.ACTION_SCREEN_ON:refresh();main.postDelayed(JavanehWallpaper.this::refresh,250);break;
        case Intent.ACTION_USER_PRESENT:refresh();break;
    }}};
    private final SharedPreferences.OnSharedPreferenceChangeListener listener=(p,k)->{if(k.equals("enabled")){armed=true;main.post(this::refresh);}};
    @Override public void onCreate(){super.onCreate();keyguard=getSystemService(KeyguardManager.class);power=getSystemService(PowerManager.class);IntentFilter f=new IntentFilter();f.addAction(Intent.ACTION_SCREEN_OFF);f.addAction(Intent.ACTION_SCREEN_ON);f.addAction(Intent.ACTION_USER_PRESENT);if(Build.VERSION.SDK_INT>=33)registerReceiver(receiver,f,Context.RECEIVER_NOT_EXPORTED);else registerReceiver(receiver,f);registered=true;Store.prefs(this).registerOnSharedPreferenceChangeListener(listener);SyncJob.schedule(this);}
    @Override public Engine onCreateEngine(){return new Screen();}
    @Override public void onDestroy(){main.removeCallbacksAndMessages(null);if(registered)unregisterReceiver(receiver);Store.prefs(this).unregisterOnSharedPreferenceChangeListener(listener);super.onDestroy();}
    private boolean locked(){return keyguard!=null&&keyguard.isKeyguardLocked();}
    private void refresh(){boolean lock=locked(),interactive=power==null||power.isInteractive();boolean eligible=false;for(Screen e:screens)if(e.visible&&e.surface&&!e.isPreview()&&e.lockCapable())eligible=true;
        if(eligible&&lock&&interactive&&Store.enabled(this)&&(armed||item==null)){item=Store.get(this).next();armed=false;}
        for(Screen e:new ArrayList<>(screens))if(e.visible&&e.surface)e.draw();
    }
    private final class Screen extends Engine {
        boolean visible,surface; int w,h;
        private final Paint p=new Paint(Paint.ANTI_ALIAS_FLAG);
        private final TextPaint text=new TextPaint(Paint.ANTI_ALIAS_FLAG|Paint.SUBPIXEL_TEXT_FLAG);
        private final Typeface sans=loadFont();
        private Typeface loadFont(){try{return Typeface.createFromAsset(getAssets(),"fonts/Vazirmatn-Medium.ttf");}catch(RuntimeException e){return Typeface.create("sans-serif",Typeface.NORMAL);}}
        private Store.Entry demo;
        @Override public void onCreate(SurfaceHolder holder){super.onCreate(holder);screens.add(this);setTouchEventsEnabled(false);setOffsetNotificationsEnabled(false);}
        boolean lockCapable(){return Build.VERSION.SDK_INT<34||(getWallpaperFlags()&WallpaperManager.FLAG_LOCK)!=0;}
        @Override public void onSurfaceCreated(SurfaceHolder holder){super.onSurfaceCreated(holder);surface=true;w=holder.getSurfaceFrame().width();h=holder.getSurfaceFrame().height();refresh();}
        @Override public void onSurfaceChanged(SurfaceHolder holder,int format,int width,int height){super.onSurfaceChanged(holder,format,width,height);surface=true;w=width;h=height;refresh();if(!visible)draw();}
        @Override public void onSurfaceRedrawNeeded(SurfaceHolder holder){super.onSurfaceRedrawNeeded(holder);draw();}
        @Override public void onVisibilityChanged(boolean value){visible=value;if(value)refresh();}
        @Override public void onWallpaperFlagsChanged(int which){super.onWallpaperFlagsChanged(which);refresh();}
        @Override public void onSurfaceDestroyed(SurfaceHolder holder){surface=false;super.onSurfaceDestroyed(holder);}
        @Override public void onDestroy(){screens.remove(this);super.onDestroy();}
        private int color(String s){return Color.parseColor(s);}
        private void land(Canvas c,int fill,float a,float b,float end){p.setColor(fill);Path path=new Path();path.moveTo(0,h*a);path.cubicTo(w*.16f,h*(a-.13f),w*.27f,h*(a-.02f),w*.44f,h*b);path.cubicTo(w*.62f,h*(b+.07f),w*.84f,h*(end+.03f),w,h*end);path.lineTo(w,h);path.lineTo(0,h);path.close();c.drawPath(path,p);}
        void draw(){if(!surface||w<=0||h<=0)return;Canvas c=null;try{c=getSurfaceHolder().lockCanvas();if(c==null)return;w=c.getWidth();h=c.getHeight();p.setShader(new LinearGradient(0,0,w,h,new int[]{color("#152822"),color("#0B1718")},null,Shader.TileMode.CLAMP));c.drawRect(0,0,w,h,p);p.setShader(new RadialGradient(w*.75f,h*.03f,Math.max(w,h)*.6f,new int[]{color("#344B40"),0x00344B40},null,Shader.TileMode.CLAMP));c.drawRect(0,0,w,h,p);p.setShader(null);land(c,0x40567361,.76f,.78f,.71f);land(c,0xE6102621,.82f,.86f,.79f);land(c,0xB306110F,.88f,.91f,.86f);
            Store.Entry entry=null;if(isPreview()){if(demo==null)demo=Store.get(JavanehWallpaper.this).preview();entry=demo;}else if(lockCapable()&&locked()&&Store.enabled(JavanehWallpaper.this))entry=item!=null?item:Store.get(JavanehWallpaper.this).current();if(entry!=null)drawEntry(c,entry);
        }catch(IllegalArgumentException|IllegalStateException ignored){}finally{if(c!=null)try{getSurfaceHolder().unlockCanvasAndPost(c);}catch(RuntimeException ignored){}}}
        private StaticLayout layout(String s,int width){return StaticLayout.Builder.obtain(s,0,s.length(),text,width).setTextDirection(TextDirectionHeuristics.RTL).setAlignment(Layout.Alignment.ALIGN_CENTER).setIncludePad(false).setLineSpacing(0,1.6f).setBreakStrategy(Layout.BREAK_STRATEGY_BALANCED).build();}
        private void drawEntry(Canvas c,Store.Entry x){float density=getResources().getDisplayMetrics().density;int pad=Math.round(12*density),width=Math.max(1,w-2*pad);float size=14*density; // Fixed 14dp, auto shrink only to keep each hemistich intact.
            text.setTypeface(sans);text.setColor(color("#F4F3E8"));text.setTextSize(size);float y=h*.39f;
            if(x.kind.equals("poem")){String[] lines=x.text.split("\\n");float max=0;for(String line:lines)max=Math.max(max,Layout.getDesiredWidth(line,text));if(max>width-2)text.setTextSize(size*(width-2)/max*.99f);for(String line:lines){StaticLayout l=layout(line,width);c.save();c.translate(pad,y);l.draw(c);c.restore();y+=Math.max(l.getHeight(),text.getTextSize()*1.85f);}}
            else{StaticLayout l=layout(x.text,width);c.save();c.translate(pad,y);l.draw(c);c.restore();y+=l.getHeight()+5*density;}
            text.setTextSize(10*density);text.setColor(0xBFFFFFF0);StaticLayout a=layout("— "+x.author+" —",width);c.save();c.translate(pad,y+4*density);a.draw(c);c.restore();
            // Decorative quotation mark, below and to the left, no card or frame.
            p.setTypeface(Typeface.create("serif",Typeface.NORMAL));p.setTextSize(38*density);p.setColor(0x80F4F3E8);c.drawText("❝",pad+4*density,y+a.getHeight()+16*density,p);
        }
    }
}
