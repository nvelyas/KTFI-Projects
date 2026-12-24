package ir.javaneh.lock;

import android.app.job.JobInfo;
import android.app.job.JobParameters;
import android.app.job.JobScheduler;
import android.app.job.JobService;
import android.content.ComponentName;
import android.content.Context;
import android.net.Uri;
import android.util.Log;
import org.json.JSONArray;
import org.json.JSONObject;
import org.jsoup.Jsoup;
import org.jsoup.nodes.Element;
import org.jsoup.nodes.Document;
import java.net.HttpURLConnection;
import java.net.URL;
import java.util.ArrayList;
import java.util.Collections;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Random;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.FutureTask;
import java.util.regex.Pattern;

public final class SyncJob extends JobService {
    private static final int PERIODIC=101, INITIAL=102;
    private static final long PERIOD=15*60*1000L;
    private final ExecutorService worker=Executors.newSingleThreadExecutor();
    private final Map<Integer,FutureTask<Void>> running=new ConcurrentHashMap<>();
    private final Map<Integer,JobParameters> activeParams=new ConcurrentHashMap<>();
    static void schedule(Context c){JobScheduler s=c.getSystemService(JobScheduler.class);if(s==null)return;ComponentName cn=new ComponentName(c,SyncJob.class);
        if(s.getPendingJob(PERIODIC)==null)s.schedule(new JobInfo.Builder(PERIODIC,cn).setRequiredNetworkType(JobInfo.NETWORK_TYPE_ANY).setRequiresBatteryNotLow(true).setPeriodic(PERIOD).setPersisted(true).build());
        long last=Store.prefs(c).getLong("last_attempt",0);if(System.currentTimeMillis()-last>PERIOD&&s.getPendingJob(INITIAL)==null)s.schedule(new JobInfo.Builder(INITIAL,cn).setRequiredNetworkType(JobInfo.NETWORK_TYPE_ANY).setRequiresBatteryNotLow(true).setBackoffCriteria(30_000,JobInfo.BACKOFF_POLICY_EXPONENTIAL).build());
    }
    @Override public boolean onStartJob(JobParameters params){int id=params.getJobId();activeParams.put(id,params);FutureTask<Void> task=new FutureTask<>(()->{boolean retry=false;try{Store.prefs(this).edit().putLong("last_attempt",System.currentTimeMillis()).apply();retry=!new Fetch(this).run();}catch(InterruptedException e){Thread.currentThread().interrupt();}catch(Exception e){Log.w("Javaneh","Content sync failed",e);retry=true;}final boolean again=retry;android.os.Handler h=new android.os.Handler(getMainLooper());h.post(()->{if(activeParams.remove(id,params)){running.remove(id);jobFinished(params,again&&id==INITIAL);}});return null;});running.put(id,task);worker.execute(task);return true;}
    @Override public boolean onStopJob(JobParameters params){activeParams.remove(params.getJobId(),params);FutureTask<Void> t=running.remove(params.getJobId());if(t!=null)t.cancel(true);return true;}
    @Override public void onDestroy(){for(FutureTask<Void> t:running.values())t.cancel(true);running.clear();activeParams.clear();worker.shutdownNow();super.onDestroy();}
    private static final class Fetch {
        final Context c;final Store db;final Store.Filter filter;final Random random=new Random(); int remainingRequests=36;
        static final String GANJOOR="https://api.ganjoor.net/api/ganjoor/poem/", WIKI="https://fa.wikiquote.org/w/api.php", STATIC="https://raw.githubusercontent.com/ganjoor/ganjoor-data/main/poets";
        static final String[][] POETS={{"حافظ","2","hafez"},{"خیام","3","khayyam"},{"فردوسی","4","ferdousi"},{"مولوی","5","moulavi"},{"نظامی","6","nezami"},{"سعدی","7","saadi"},{"پروین اعتصامی","8","parvin"},{"عطار","9","attar"},{"سنایی","10","sanaee"},{"وحشی بافقی","11","vahshi"},{"رودکی","12","roodaki"},{"ناصرخسرو","13","naserkhosro"},{"منوچهری","14","manoochehri"},{"خاقانی","16","khaghani"},{"مسعود سعد سلمان","17","masood"},{"انوری","18","anvari"},{"اوحدی مراغه‌ای","19","ouhadi"},{"خواجوی کرمانی","20","khajoo"},{"عراقی","21","eraghi"},{"صائب","22","saeb"},{"شیخ محمود شبستری","23","shabestari"},{"جامی","24","jami"},{"هاتف اصفهانی","25","hatef"},{"ابوسعید ابوالخیر","26","abusaeed"},{"باباطاهر","28","babataher"}};
        static final String[] AUTHORS={"رالف والدو امرسن","میشل دو مونتنی","مارکوس اورلیوس","اپیکتتوس","سنکا","کنفوسیوس","لائوتسه","سقراط","افلاطون","ارسطو","فرانسیس بیکن","رنه دکارت","باروخ اسپینوزا","لئو تولستوی","ویکتور هوگو","آنتوان دو سنت‌اگزوپری","هنری دیوید ثورو","ویلیام جیمز","هلن کلر","مایا آنجلو","آلبرت اینشتین","ماری کوری","برتراند راسل","آرتور شوپنهاور","فریدریش نیچه","مارک توین","جبران خلیل جبران","اندرو متیوس","برنه براون","هنری فورد","میچ آلبوم","جین آستن","اسکار وایلد","جورج الیوت","بنجامین فرانکلین","گوته","فئودور داستایفسکی"};
        static final Pattern BAD=Pattern.compile("بدون.{0,3}منبع|بی.{0,3}منبع|نامعتبر|منسوب|مشکوک|نادرست|جعلی|درباره[ٔ‌ی\\u200c ]*او|درباره[ٔ‌ی\\u200c ]*وی|دیگران|پیوند|منابع|پانویس|جستار");
        Fetch(Context context)throws Exception{c=context;db=Store.get(c);filter=new Store.Filter(c);}
        void check()throws InterruptedException{if(Thread.currentThread().isInterrupted())throw new InterruptedException();}
        String request(String address)throws Exception{check();if(remainingRequests--<=0)throw new java.io.IOException("Batch request limit");HttpURLConnection con=(HttpURLConnection)new URL(address).openConnection();con.setConnectTimeout(7000);con.setReadTimeout(10000);con.setInstanceFollowRedirects(false);con.setRequestProperty("User-Agent","Javaneh/1.0 (Android wallpaper; public quote retrieval)");con.setRequestProperty("Accept","application/json");try{int code=con.getResponseCode();if(code!=200)throw new java.io.IOException("HTTP "+code);String s=Store.read(con.getInputStream());check();return s;}finally{con.disconnect();}}
        JSONObject json(String address)throws Exception{return new JSONObject(request(address));}
        JSONObject wiki(String... args)throws Exception{Uri.Builder b=Uri.parse(WIKI).buildUpon().appendQueryParameter("format","json").appendQueryParameter("formatversion","2");for(int i=0;i<args.length;i+=2)b.appendQueryParameter(args[i],args[i+1]);return json(b.build().toString());}
        boolean run()throws InterruptedException {int good=0;List<String[]> poets=new ArrayList<>(java.util.Arrays.asList(POETS));Collections.shuffle(poets,random);for(int i=0;i<5;i++){check();try{poem(poets.get(i));good++;}catch(InterruptedException e){throw e;}catch(Exception e){Log.d("Javaneh","Ganjoor request failed",e);}}
            remainingRequests=12; List<String> authors=new ArrayList<>(java.util.Arrays.asList(AUTHORS));Collections.shuffle(authors,random);int done=0;for(String a:authors){check();if(done>=3)break;if(db.visited("wiki:"+a))continue;try{quote(a,true);good++;done++;}catch(InterruptedException e){throw e;}catch(Exception e){done++;}}
            try{JSONObject r=wiki("action","query","list","random","rnnamespace","0","rnlimit","8");JSONArray arr=r.getJSONObject("query").getJSONArray("random");int n=0;for(int i=0;i<arr.length()&&n<3;i++){check();String a=arr.getJSONObject(i).getString("title");if(db.visited("wiki:"+a))continue;try{quote(a,false);good++;}catch(InterruptedException e){throw e;}catch(Exception ignored){}n++;}}catch(InterruptedException e){throw e;}catch(Exception e){Log.d("Javaneh","Wiki discovery failed",e);}return good>0;
        }
        static String field(JSONObject o,String a,String b){return o.optString(a,o.optString(b,""));}
        static JSONArray array(JSONObject o,String a,String b){JSONArray j=o.optJSONArray(a);return j!=null?j:o.optJSONArray(b);}
        static String line(String s){return s.replaceAll("\\s+"," ").trim();}
        void poem(String[] poet)throws Exception{
            JSONObject o=null;String path="";
            try{o=json(GANJOOR+"random?poetId="+poet[1]);path=field(o,"fullUrl","FullUrl");if(!validPath(path,poet[2])||db.visited("ganjoor:"+path))o=null;}catch(InterruptedException e){throw e;}catch(Exception ignored){}
            if(o==null){path=findPath("/"+poet[2],poet[2],0);if(path==null)return;o=json(STATIC+path+".json");}
            JSONArray verses=array(o,"verses","Verses");if(verses==null||verses.length()==0){int id=o.optInt("id",o.optInt("Id",0));if(id>0){Object obj=new org.json.JSONTokener(request(GANJOOR+id+"/verses")).nextValue();if(obj instanceof JSONArray)verses=(JSONArray)obj;}}
            if(verses==null||verses.length()==0)throw new java.io.IOException("No verses");
            Map<String,String[]> groups=new HashMap<>();for(int i=0;i<verses.length();i++){JSONObject v=verses.optJSONObject(i);if(v==null)continue;String text=line(field(v,"text","Text")),position=field(v,"versePosition","VersePosition");if(position.isEmpty())position=field(v,"position","Position");int idx=v.optInt("coupletIndex",v.optInt("CoupletIndex",-1));if(idx<0)continue;int side="0".equals(position)||"right".equalsIgnoreCase(position)?0:"1".equals(position)||"left".equalsIgnoreCase(position)?1:-1;if(side<0||text.length()<8||text.length()>76)continue;String k=v.optInt("sectionIndex1",v.optInt("SectionIndex1",0))+":"+idx;String[] pair=groups.computeIfAbsent(k,z->new String[2]);if(pair[side]!=null)pair[side]="";else pair[side]=text;}
            List<Store.Entry> rows=new ArrayList<>();for(String[] p:groups.values()){if(p[0]==null||p[1]==null||p[0].isEmpty()||p[1].isEmpty())continue;String t=p[0]+"\n"+p[1];if(filter.accept(t,"poem"))rows.add(new Store.Entry(t,poet[0],"poem","https://ganjoor.net"+path,"گنجور"));}check();db.addAll(rows);db.markVisited("ganjoor:"+path);
        }
        static boolean validPath(String p,String slug){return p.startsWith("/"+slug+"/")&&p.matches("/[a-zA-Z0-9_./-]+")&&!p.contains("..");}
        String findPath(String root,String slug,int depth)throws Exception{check();if(depth>8)return null;JSONObject cat=json(STATIC+root+"/_cat.json");List<String> poems=new ArrayList<>(),children=new ArrayList<>();JSONArray a=array(cat,"poems","Poems"),b=array(cat,"childCats","ChildCats");if(a!=null)for(int i=0;i<a.length();i++){JSONObject item=a.optJSONObject(i);if(item==null)continue;String p=field(item,"fullUrl","FullUrl");if(validPath(p,slug)&&!db.visited("ganjoor:"+p))poems.add(p);}if(!poems.isEmpty())return poems.get(random.nextInt(poems.size()));if(b!=null)for(int i=0;i<b.length();i++){JSONObject item=b.optJSONObject(i);if(item==null)continue;String p=field(item,"fullUrl","FullUrl");if(validPath(p,slug))children.add(p);}Collections.shuffle(children,random);for(String p:children.subList(0,Math.min(2,children.size()))){String found=findPath(p,slug,depth+1);if(found!=null)return found;}return null;}
        void quote(String title,boolean trusted)throws Exception{
            JSONObject result=wiki("action","parse","page",title,"redirects","1","prop","text|categories|revid");JSONObject parse=result.optJSONObject("parse");if(parse==null){db.markVisited("wiki:"+title);return;}String author=parse.optString("title",title);JSONArray cats=parse.optJSONArray("categories");String categories=cats==null?"":cats.toString();if(author.length()>65||(!trusted&&!categories.matches("(?s).*(زادگان|درگذشتگان).*"))){db.markVisited("wiki:"+title);return;}
            Object raw=parse.opt("text");String html=raw instanceof JSONObject?((JSONObject)raw).optString("*"):raw instanceof String?(String)raw:"";if(html.isEmpty())throw new java.io.IOException("Empty page");Document doc=Jsoup.parse(html);Element root=doc.selectFirst(".mw-parser-output");if(root==null)root=doc.body();Map<Integer,String> headings=new HashMap<>();List<Store.Entry> rows=new ArrayList<>();
            for(Element el:root.select("h2,h3,h4,h5,h6,li")){String tag=el.tagName();if(tag.matches("h[2-6]")){int level=Integer.parseInt(tag.substring(1));headings.keySet().removeIf(k->k>=level);headings.put(level,el.text());continue;}if(headings.isEmpty()||headings.values().stream().anyMatch(x->BAD.matcher(x).find()))continue;if(el.parent()!=null&&el.parent().closest("li, .references, .reflist, .navbox, .infobox, .gallery, .toc, table, ol")!=null)continue;
                List<String> sources=new ArrayList<>();for(Element note:el.select("ul,ol,dl"))if(note.text().length()>5)sources.add(note.text());for(Element a:el.select("a[href^='#cite_note']")){String href=a.attr("href");if(href.length()<2)continue;Element note=doc.getElementById(Uri.decode(href.substring(1)));if(note!=null&&note.text().length()>5)sources.add(note.text());}
                String evidence=String.join(" ؛ ",sources);if(evidence.isEmpty()||evidence.matches("(?s).*(بدون منبع|منسوب|نادرست).*"))continue;Element clone=el.clone();clone.select("ul,ol,dl,sup,.reference,.mw-editsection,.noprint").remove();String t=line(clone.text()).replaceAll("^[«“”]+|[»“”]+$","").trim();if(t.matches("^(منبع|ترجمه|نقل از|برگرفته|گفتاورد|همچنین|به نقل).*")||!filter.accept(t,"quote"))continue;
                String url="https://fa.wikiquote.org/wiki/"+Uri.encode(author.replace(' ','_'));long rev=parse.optLong("revid",0);if(rev>0)url="https://fa.wikiquote.org/w/index.php?oldid="+rev;rows.add(new Store.Entry(t,author,"quote",url,"ویکی‌گفتاورد · "+evidence.substring(0,Math.min(300,evidence.length()))+" · CC BY-SA"));}
            check();db.addAll(rows);db.markVisited("wiki:"+title);db.markVisited("wiki:"+author);
        }
    }
}
