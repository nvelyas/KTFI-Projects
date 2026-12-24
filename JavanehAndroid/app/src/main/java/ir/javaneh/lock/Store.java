package ir.javaneh.lock;

import android.content.ContentValues;
import android.content.Context;
import android.content.SharedPreferences;
import android.database.Cursor;
import android.database.sqlite.SQLiteDatabase;
import android.database.sqlite.SQLiteOpenHelper;
import org.json.JSONArray;
import org.json.JSONObject;
import java.io.InputStream;
import java.io.ByteArrayOutputStream;
import java.nio.charset.StandardCharsets;
import java.text.Normalizer;
import java.util.ArrayList;
import java.util.List;
import java.util.regex.Pattern;

final class Store extends SQLiteOpenHelper {
    static final class Entry {
        final String id,text,author,kind,url,source;
        Entry(String text,String author,String kind,String url,String source){this.id=key(text);this.text=text;this.author=author;this.kind=kind;this.url=url;this.source=source;}
    }
    private static Store instance;
    private final Context app;
    static synchronized Store get(Context c){if(instance==null)instance=new Store(c.getApplicationContext());return instance;}
    private Store(Context c){super(c,"javaneh.db",null,1);app=c;setWriteAheadLoggingEnabled(true);}
    static SharedPreferences prefs(Context c){return c.getSharedPreferences("javaneh",Context.MODE_PRIVATE);}
    static boolean enabled(Context c){return prefs(c).getBoolean("enabled",false);}
    static void setEnabled(Context c,boolean v){prefs(c).edit().putBoolean("enabled",v).apply();}
    static String read(InputStream in) throws java.io.IOException {try(InputStream x=in;ByteArrayOutputStream out=new ByteArrayOutputStream()){byte[] b=new byte[8192];int n;while((n=x.read(b))!=-1){if(out.size()+n>16*1024*1024)throw new java.io.IOException("Response too large");out.write(b,0,n);}return out.toString("UTF-8");}}
    static String base(String s){return Normalizer.normalize(s,Normalizer.Form.NFKC).replace('ي','ی').replace('ى','ی').replace('ك','ک').replaceAll("[\\u064B-\\u065F\\u0670\\u0640]","");}
    static String key(String s){return base(s).replaceAll("[\\u200c\\u200d\\s\\p{P}\\p{S}]+","");}
    static String semantic(String s){return base(s).replaceAll("[\\u200c\\u200d]"," ").replaceAll("[^\\p{L}\\p{N}\\s]"," ").replaceAll("\\s+"," ").trim();}
    @Override public void onCreate(SQLiteDatabase d){
        d.execSQL("CREATE TABLE texts(id TEXT PRIMARY KEY, text TEXT NOT NULL, author TEXT NOT NULL, kind TEXT NOT NULL CHECK(kind IN ('poem','quote')), url TEXT NOT NULL, source TEXT NOT NULL, shown INTEGER NOT NULL DEFAULT 0)");
        d.execSQL("CREATE INDEX texts_kind_shown ON texts(kind,shown)");
        d.execSQL("CREATE TABLE visited(id TEXT PRIMARY KEY)");
        d.execSQL("CREATE TABLE state(k TEXT PRIMARY KEY,v TEXT NOT NULL)");
        try{JSONArray a=new JSONArray(read(app.getAssets().open("seed.json")));for(int i=0;i<a.length();i++){JSONObject o=a.getJSONObject(i);insert(d,new Entry(o.getString("text"),o.getString("author"),o.getString("kind"),o.getString("url"),o.getString("book")));}}catch(Exception e){throw new IllegalStateException("Seed content could not be loaded",e);}
    }
    @Override public void onUpgrade(SQLiteDatabase d,int old,int now){throw new IllegalStateException("Missing database migration");}
    private static void insert(SQLiteDatabase d,Entry x){if(x.id.isEmpty())return;ContentValues v=new ContentValues();v.put("id",x.id);v.put("text",x.text);v.put("author",x.author);v.put("kind",x.kind);v.put("url",x.url);v.put("source",x.source);d.insertWithOnConflict("texts",null,v,SQLiteDatabase.CONFLICT_IGNORE);}
    void addAll(List<Entry> rows){SQLiteDatabase d=getWritableDatabase();d.beginTransaction();try{for(Entry x:rows)insert(d,x);d.setTransactionSuccessful();}finally{d.endTransaction();}}
    boolean visited(String id){try(Cursor c=getReadableDatabase().rawQuery("SELECT 1 FROM visited WHERE id=?",new String[]{id})){return c.moveToFirst();}}
    void markVisited(String id){ContentValues v=new ContentValues();v.put("id",id);getWritableDatabase().insertWithOnConflict("visited",null,v,SQLiteDatabase.CONFLICT_IGNORE);}
    private static String getState(SQLiteDatabase d,String key,String fallback){try(Cursor c=d.rawQuery("SELECT v FROM state WHERE k=?",new String[]{key})){return c.moveToFirst()?c.getString(0):fallback;}}
    private static void state(SQLiteDatabase d,String k,String v){ContentValues c=new ContentValues();c.put("k",k);c.put("v",v);d.insertWithOnConflict("state",null,c,SQLiteDatabase.CONFLICT_REPLACE);}
    private static Entry entry(Cursor c){return new Entry(c.getString(0),c.getString(1),c.getString(2),c.getString(3),c.getString(4));}
    private static final String FIELDS="text,author,kind,url,source";
    Entry current(){SQLiteDatabase d=getReadableDatabase();try(Cursor c=d.rawQuery("SELECT "+FIELDS+" FROM texts WHERE id=?",new String[]{getState(d,"current","")})){return c.moveToFirst()?entry(c):null;}}
    Entry preview(){try(Cursor c=getReadableDatabase().rawQuery("SELECT "+FIELDS+" FROM texts WHERE kind='poem' LIMIT 1",null)){return c.moveToFirst()?entry(c):null;}}
    // Unseen entries first; when exhausted, choose least-recently displayed. Persist sequence and kind transactionally.
    synchronized Entry next(){SQLiteDatabase d=getWritableDatabase();d.beginTransaction();try{
        String last=getState(d,"last_kind","");String kind=last.equals("poem")?"quote":last.equals("quote")?"poem":(Math.random()<.5?"poem":"quote");Entry x=null;
        try(Cursor c=d.rawQuery("SELECT "+FIELDS+" FROM texts WHERE kind=? AND shown=0 ORDER BY RANDOM() LIMIT 1",new String[]{kind})){if(c.moveToFirst())x=entry(c);}
        if(x==null)try(Cursor c=d.rawQuery("SELECT "+FIELDS+" FROM texts WHERE kind=? ORDER BY shown ASC LIMIT 1",new String[]{kind})){if(c.moveToFirst())x=entry(c);}
        if(x!=null){long seq=Long.parseLong(getState(d,"seq","0"))+1;ContentValues v=new ContentValues();v.put("shown",seq);d.update("texts",v,"id=?",new String[]{x.id});state(d,"seq",Long.toString(seq));state(d,"last_kind",x.kind);state(d,"current",x.id);}
        d.setTransactionSuccessful();return x;
    }finally{d.endTransaction();}}
    static final class Filter {
        final Pattern deny;final List<Pattern> allow=new ArrayList<>();
        Filter(Context c)throws Exception{JSONObject j=new JSONObject(read(c.getAssets().open("filter.json")));deny=Pattern.compile(j.getString("deny"));JSONArray a=j.getJSONArray("rules");for(int i=0;i<a.length();i++)allow.add(Pattern.compile(a.getString(i)));}
        boolean accept(String t,String kind){if(t==null||t.contains("<")||t.contains(">"))return false;if(kind.equals("poem")){String[] p=t.split("\\n",-1);if(p.length!=2)return false;for(String x:p)if(x.length()<8||x.length()>76)return false;}else if(!kind.equals("quote")||t.length()<22||t.length()>185)return false;
            String s=semantic(t);if(s.isEmpty()||deny.matcher(s).find())return false;for(Pattern p:allow)if(p.matcher(s).find())return true;return false;}
    }
}
