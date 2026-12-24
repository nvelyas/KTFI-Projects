package ir.javaneh.lock;

import android.app.Activity;
import android.app.ActivityManager;
import android.app.AlertDialog;
import android.app.WallpaperInfo;
import android.app.WallpaperManager;
import android.content.ComponentName;
import android.content.Intent;
import android.content.res.Configuration;
import android.graphics.Color;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.PowerManager;
import android.provider.Settings;
import android.view.View;
import android.view.WindowInsets;
import android.webkit.JavascriptInterface;
import android.webkit.WebResourceRequest;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import org.json.JSONObject;

public final class MainActivity extends Activity {
    private WebView web;
    private boolean ready, choosing;
    private static final String PAGE = "file:///android_asset/main.html";
    @Override public void onCreate(Bundle b) {
        setTheme(dark()?android.R.style.Theme_Material_NoActionBar:android.R.style.Theme_Material_Light_NoActionBar);
        super.onCreate(b);
        choosing = b != null && b.getBoolean("choosing");
        web = new WebView(this);
        web.getSettings().setJavaScriptEnabled(true);
        web.getSettings().setAllowFileAccess(false);
        web.getSettings().setAllowContentAccess(false);
        web.getSettings().setBlockNetworkLoads(true);
        web.getSettings().setAllowFileAccessFromFileURLs(false);
        web.getSettings().setAllowUniversalAccessFromFileURLs(false);
        web.getSettings().setTextZoom(100);
        web.setVerticalScrollBarEnabled(false);
        web.setWebViewClient(new WebViewClient() {
            @Override public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) { return !PAGE.equals(r.getUrl().toString()); }
        });
        web.addJavascriptInterface(new Bridge(), "Javaneh");
        setContentView(web);
        // Android 15 enforces edge-to-edge for target 35; inset the touch surface.
        if (Build.VERSION.SDK_INT >= 30) {
            getWindow().setDecorFitsSystemWindows(false);
            web.setOnApplyWindowInsetsListener((v, insets) -> {
                android.graphics.Insets a = insets.getInsets(WindowInsets.Type.systemBars() | WindowInsets.Type.displayCutout());
                v.setPadding(a.left,a.top,a.right,a.bottom); return insets;
            });
            web.requestApplyInsets();
        }
        bars();
        web.loadUrl(PAGE);
        SyncJob.schedule(this);
    }
    private boolean dark() { return (getResources().getConfiguration().uiMode & Configuration.UI_MODE_NIGHT_MASK) == Configuration.UI_MODE_NIGHT_YES; }
    private void bars() {
        int color=Color.parseColor(dark()?"#141311":"#FFFFFF");
        web.setBackgroundColor(color); getWindow().getDecorView().setBackgroundColor(color);
        getWindow().setStatusBarColor(color); getWindow().setNavigationBarColor(color);
        if (Build.VERSION.SDK_INT>=30 && getWindow().getInsetsController()!=null) {
            int flags=android.view.WindowInsetsController.APPEARANCE_LIGHT_STATUS_BARS|android.view.WindowInsetsController.APPEARANCE_LIGHT_NAVIGATION_BARS;
            getWindow().getInsetsController().setSystemBarsAppearance(dark()?0:flags,flags);
        } else getWindow().getDecorView().setSystemUiVisibility(dark()?0:View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR|View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR);
    }
    private boolean installed() {
        try {
            WallpaperManager m=WallpaperManager.getInstance(this);
            WallpaperInfo i=Build.VERSION.SDK_INT>=34?m.getWallpaperInfo(WallpaperManager.FLAG_LOCK):m.getWallpaperInfo();
            // Some Android implementations report the shared engine only on FLAG_SYSTEM.
            if(i==null && Build.VERSION.SDK_INT>=34 && m.getWallpaperId(WallpaperManager.FLAG_LOCK)<0) i=m.getWallpaperInfo();
            return i!=null && getPackageName().equals(i.getPackageName()) && JavanehWallpaper.class.getName().equals(i.getServiceName());
        } catch(RuntimeException e) {return false;}
    }
    private boolean active() { return installed() && Store.enabled(this); }
    private void js(String script) { if(ready && web!=null) web.evaluateJavascript(script,null); }
    private void refresh() {
        if(!ready)return;
        ActivityManager m=getSystemService(ActivityManager.class);
        PowerManager p=getSystemService(PowerManager.class);
        boolean weak=m==null||m.isLowRamDevice()||m.getMemoryClass()<128||Runtime.getRuntime().availableProcessors()<=2||(p!=null&&p.isPowerSaveMode());
        boolean reduce=Settings.Global.getFloat(getContentResolver(),Settings.Global.ANIMATOR_DURATION_SCALE,1f)==0f;
        js("nativeState("+active()+","+dark()+","+weak+","+reduce+")");
    }
    private void message(String s) {js("nativeMessage("+JSONObject.quote(s)+")");}
    private void toggle(boolean enable) {
        if (!enable) { Store.setEnabled(this,false);refresh();return; }
        if(installed()){Store.setEnabled(this,true);refresh();return;}
        WallpaperManager m=WallpaperManager.getInstance(this);
        if(!m.isWallpaperSupported()||!m.isSetWallpaperAllowed()){refresh();message("تغییر تصویر زمینه در این دستگاه در دسترس نیست.");return;}
        try {
            choosing=true;
            Intent i=new Intent(WallpaperManager.ACTION_CHANGE_LIVE_WALLPAPER);
            i.putExtra(WallpaperManager.EXTRA_LIVE_WALLPAPER_COMPONENT,new ComponentName(this,JavanehWallpaper.class));
            startActivityForResult(i,41);
        } catch(RuntimeException e){choosing=false;refresh();message("انتخاب تصویر زمینه زنده در این دستگاه در دسترس نیست.");}
    }
    @Override protected void onActivityResult(int request,int result,Intent data){super.onActivityResult(request,result,data);if(request==41){choosing=false;if(installed()){Store.setEnabled(this,true);}else{Store.setEnabled(this,false);message("جوانه هنوز روی صفحه قفل اعمال نشده است.");}refresh();web.postDelayed(()->{if(installed() && result==RESULT_OK)Store.setEnabled(this,true);refresh();},450);}}
    @Override protected void onResume(){super.onResume();if(web!=null){web.onResume();bars();refresh();}}
    @Override protected void onPause(){super.onPause();if(web!=null)web.onPause();}
    @Override protected void onSaveInstanceState(Bundle b){b.putBoolean("choosing",choosing);super.onSaveInstanceState(b);}
    @Override public void onConfigurationChanged(Configuration c){super.onConfigurationChanged(c);setTheme(dark()?android.R.style.Theme_Material_NoActionBar:android.R.style.Theme_Material_Light_NoActionBar);bars();refresh();}
    @Override public void onBackPressed(){if(!ready){super.onBackPressed();return;}web.evaluateJavascript("closeGuide()",s->{if(!"true".equals(s))finish();});}
    @Override protected void onDestroy(){if(web!=null){web.removeJavascriptInterface("Javaneh");web.destroy();web=null;}super.onDestroy();}
    private void open(String url){try{startActivity(new Intent(Intent.ACTION_VIEW,Uri.parse(url)));}catch(RuntimeException ignored){}}
    private void sources(){new AlertDialog.Builder(this).setTitle("منابع و مجوزها").setItems(new String[]{"گنجور — متن اشعار کلاسیک","ویکی‌گفتاورد — نویسندگان و تاریخچهٔ ویرایش","مجوز CC BY-SA 4.0","منبع متن فعلی"},(d,n)->{switch(n){case 0:open("https://ganjoor.net/");break;case 1:open("https://fa.wikiquote.org/");break;case 2:open("https://creativecommons.org/licenses/by-sa/4.0/");break;case 3:showAttribution();break;}}).setNegativeButton("بستن",null).show();}
    private void showAttribution(){new Thread(()->{Store.Entry x=Store.get(this).current();runOnUiThread(()->{if(isFinishing())return;AlertDialog.Builder d=new AlertDialog.Builder(this).setTitle("منبع متن فعلی").setNegativeButton("بستن",null);if(x==null)d.setMessage("پس از نخستین نمایش در صفحه قفل در دسترس است.");else d.setMessage(x.author+"\n"+x.source).setPositiveButton("مشاهده منبع",(a,b)->open(x.url));d.show();});}).start();}
    private final class Bridge {
        @JavascriptInterface public void ready(){runOnUiThread(()->{ready=true;refresh();});}
        @JavascriptInterface public void toggle(boolean enable){runOnUiThread(()->MainActivity.this.toggle(enable));}
        @JavascriptInterface public void sources(){runOnUiThread(()->MainActivity.this.sources());}
    }
}
