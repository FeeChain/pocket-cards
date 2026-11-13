package app.pocketcards.local;

import android.app.Activity;
import android.content.Intent;
import android.content.pm.ActivityInfo;
import android.content.res.Configuration;
import android.graphics.Color;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.view.View;
import android.view.WindowInsets;
import android.view.WindowInsetsController;
import android.webkit.JavascriptInterface;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;
import android.widget.Toast;
import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import org.json.JSONObject;
import java.io.InputStream;
import java.io.OutputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.FilterInputStream;
import java.io.OutputStreamWriter;
import java.nio.charset.StandardCharsets;
import java.util.HashMap;
import java.util.Locale;

/** Local assets for offline study; parent-initiated LAN sync through a restricted bridge. */
public final class MainActivity extends Activity {
    private static final String HOST = "appassets.androidplatform.net";
    private static final String HOME = "https://" + HOST + "/assets/index.html";
    private static final int PICK_JSON = 101, SAVE_JSON = 102;
    private WebView web;
    private ValueCallback<Uri[]> fileCallback;
    private String pendingExport;
    private boolean fullscreen;
    private boolean pageReady;
    private AutoConnector autoConnector;

    @Override public void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        FrameLayout frame = new FrameLayout(this);
        frame.setBackgroundColor(Color.rgb(247,245,238));
        web = new WebView(this);
        web.setBackgroundColor(Color.rgb(247,245,238));
        frame.addView(web, new FrameLayout.LayoutParams(-1,-1));
        frame.setOnApplyWindowInsetsListener((v,insets) -> {
            if (Build.VERSION.SDK_INT >= 30) {
                android.graphics.Insets safe = insets.getInsets(WindowInsets.Type.systemBars() | WindowInsets.Type.displayCutout());
                v.setPadding(safe.left,safe.top,safe.right,safe.bottom);
            } else {
                v.setPadding(insets.getSystemWindowInsetLeft(),insets.getSystemWindowInsetTop(),insets.getSystemWindowInsetRight(),insets.getSystemWindowInsetBottom());
            }
            return insets;
        });
        setContentView(frame);
        getWindow().setStatusBarColor(Color.rgb(247,245,238));
        getWindow().setNavigationBarColor(Color.rgb(247,245,238));
        getWindow().getDecorView().setSystemUiVisibility(View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR | (Build.VERSION.SDK_INT>=26 ? View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR : 0));
        WebSettings settings = web.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setAllowFileAccess(false);
        settings.setAllowContentAccess(true); // Only user-selected JSON via the system document picker.
        settings.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        settings.setSupportMultipleWindows(false);
        settings.setJavaScriptCanOpenWindowsAutomatically(false);
        web.addJavascriptInterface(new LocalBridge(), "PocketCardsAndroid");
        web.setWebViewClient(new WebViewClient() {
            @Override public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
                return localAsset(request.getUrl());
            }
            @Override public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                return routeNavigation(request.getUrl());
            }
            @Override public boolean shouldOverrideUrlLoading(WebView view, String url) {
                return routeNavigation(Uri.parse(url));
            }
        });
        web.setWebChromeClient(new WebChromeClient() {
            @Override public boolean onShowFileChooser(WebView view, ValueCallback<Uri[]> callback, FileChooserParams params) {
                if (fileCallback != null) fileCallback.onReceiveValue(null);
                fileCallback = callback;
                Intent intent = new Intent(Intent.ACTION_OPEN_DOCUMENT);
                intent.addCategory(Intent.CATEGORY_OPENABLE);
                intent.setType("*/*");
                intent.putExtra(Intent.EXTRA_MIME_TYPES,new String[]{"application/json","text/plain"});
                intent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
                try { startActivityForResult(intent,PICK_JSON); }
                catch (Exception e) { fileCallback.onReceiveValue(null); fileCallback=null; message("這部手機沒有可用的檔案選擇器。"); }
                return true;
            }
        });
        web.loadUrl(HOME);
    }

    private WebResourceResponse localAsset(Uri url) {
        if (!"https".equals(url.getScheme()) || !HOST.equals(url.getHost())) return missing();
        String path = url.getPath();
        if (path==null || !path.startsWith("/assets/")) return missing();
        path=path.substring("/assets/".length());
        if(path.isEmpty() || path.contains("..") || path.contains("\\") || path.indexOf('\0')>=0) return missing();
        try {
            InputStream stream;
            if(path.matches("sync-[0-9]{1,20}\\.json")) {
                final File payload=new File(new File(getCacheDir(),"sync-responses"),path);
                stream=new FilterInputStream(new FileInputStream(payload)) {
                    @Override public void close() throws java.io.IOException {
                        try { super.close(); } finally { payload.delete(); }
                    }
                };
            } else stream=getAssets().open("www/"+path);
            HashMap<String,String> headers=new HashMap<>();
            headers.put("Cache-Control","no-store");
            headers.put("X-Content-Type-Options","nosniff");
            return new WebResourceResponse(mime(path),"UTF-8",200,"OK",headers,stream);
        } catch(Exception e) { return missing(); }
    }
    private static String mime(String path) {
        String lower=path.toLowerCase(Locale.ROOT);
        if(lower.endsWith(".html"))return "text/html";
        if(lower.endsWith(".js"))return "application/javascript";
        if(lower.endsWith(".css"))return "text/css";
        if(lower.endsWith(".json")||lower.endsWith(".webmanifest"))return "application/json";
        if(lower.endsWith(".svg"))return "image/svg+xml";
        if(lower.endsWith(".png"))return "image/png";
        if(lower.endsWith(".jpg")||lower.endsWith(".jpeg"))return "image/jpeg";
        return "application/octet-stream";
    }
    private static WebResourceResponse missing() {
        return new WebResourceResponse("text/plain","UTF-8",404,"Not Found",new HashMap<>(),new ByteArrayInputStream(new byte[0]));
    }
    private boolean routeNavigation(Uri url) {
        if("https".equals(url.getScheme())&&HOST.equals(url.getHost())&&url.getPath()!=null&&url.getPath().startsWith("/assets/")) return false;
        if("https".equals(url.getScheme())) {
            try { startActivity(new Intent(Intent.ACTION_VIEW,url)); }
            catch(Exception e) { message("未能開啟外部連結。"); }
        }
        return true;
    }
    private void message(String value) { Toast.makeText(this,value,Toast.LENGTH_LONG).show(); }

    private void deliverSync(JSONObject result) {
        String script="window.pocketCardsSyncResult(JSON.parse("+JSONObject.quote(result.toString())+"));";
        runOnUiThread(() -> { if(!isFinishing()&&!isDestroyed())web.evaluateJavascript(script,null); });
    }
    static boolean privateHost(String host) {
        if(host==null)return false;
        if(!host.matches("[0-9.]+"))return false;
        String[] octets=host.split("\\.");
        if(octets.length!=4)return false;
        int[] n=new int[4];
        try { for(int i=0;i<4;i++){n[i]=Integer.parseInt(octets[i]);if(n[i]<0||n[i]>255)return false;} }
        catch(NumberFormatException e){return false;}
        return n[0]==10 || n[0]==127 || (n[0]==192&&n[1]==168) || (n[0]==172&&n[1]>=16&&n[1]<=31);
    }
    private void fetchLibraries(String code,String requestId) {
        JSONObject result=new JSONObject();
        HttpURLConnection connection=null;
        File temporary=null;
        try {
            result.put("requestId",requestId);
            String[] parts=code==null?new String[0]:code.trim().split("\\|",-1);
            if(parts.length!=3||!"PC1".equals(parts[0])||!parts[2].matches("[A-Za-z0-9_-]{20,100}"))throw new Exception("請貼上電腦的完整連接碼。");
            URL base=new URL(parts[1]);
            if(!"http".equals(base.getProtocol())||!privateHost(base.getHost())||base.getUserInfo()!=null||base.getQuery()!=null||base.getRef()!=null||!(base.getPath().isEmpty()||"/".equals(base.getPath())))throw new Exception("請使用電腦管理頁提供的家庭 Wi-Fi 連接碼。");
            connection=(HttpURLConnection)new URL(base,"/api/sync").openConnection();
            connection.setInstanceFollowRedirects(false);
            connection.setConnectTimeout(6000);connection.setReadTimeout(20000);
            connection.setRequestProperty("Authorization","Bearer "+parts[2]);
            connection.setRequestProperty("X-PocketCards-Version","0.4.6");connection.setRequestProperty("Accept","application/json");connection.setUseCaches(false);
            int status=connection.getResponseCode();
            if(status==426)throw new Exception("請先更新手機 App，再同步新詞庫。");
            if(status==401)throw new Exception("連接碼已失效，請從電腦重新複製。");
            if(status!=200)throw new Exception("電腦未能提供詞庫，請確認字卡服務已開啟。");
            if(connection.getContentLength()>67108864)throw new Exception("詞庫過大，請在電腦縮小圖片。");
            long deadline=System.currentTimeMillis()+90000;
            File folder=new File(getCacheDir(),"sync-responses");
            if(!folder.isDirectory()&&!folder.mkdirs())throw new Exception("手機空間不足，未能下載詞庫。");
            File[] stale=folder.listFiles();
            if(stale!=null)for(File file:stale)if(file.getName().matches("sync-[0-9]{1,20}\\.(json|part)")&&System.currentTimeMillis()-file.lastModified()>86400000L)file.delete();
            temporary=new File(folder,"sync-"+requestId+".part");
            File ready=new File(folder,"sync-"+requestId+".json");
            // Stream to disk. Never expand the whole illustrated catalog in the Activity's Java heap.
            try(InputStream input=connection.getInputStream();FileOutputStream output=new FileOutputStream(temporary)){
                byte[] buffer=new byte[8192];int count;long total=0;
                while((count=input.read(buffer))!=-1){
                    total+=count;
                    if(total>67108864)throw new Exception("詞庫過大，請在電腦縮小圖片。");
                    if(System.currentTimeMillis()>deadline)throw new Exception("同步逾時，請再試一次。");
                    output.write(buffer,0,count);
                }
                if(total==0)throw new Exception("電腦沒有提供詞庫，原有資料保留。");
                output.getFD().sync();
            }
            if(!temporary.renameTo(ready))throw new Exception("手機未能保存下載檔案，原有詞庫保留。");
            temporary=null;
            result.put("catalogUrl","/assets/"+ready.getName());result.put("ok",true);
        } catch(Exception error) {
            try { result.put("ok",false);result.put("error",error instanceof java.io.IOException?"連不上電腦。請確認同一 Wi-Fi，並保持電腦字卡服務開啟。":error.getMessage()); }catch(Exception ignored){}
        } finally { if(connection!=null)connection.disconnect();if(temporary!=null)temporary.delete(); }
        deliverSync(result);
    }

    public final class LocalBridge {
        @JavascriptInterface public void ready() { runOnUiThread(() -> pageReady=true); }
        @JavascriptInterface public void discoverComputer(String requestId,String rememberedId) {
            if(requestId==null||!requestId.matches("[0-9]{1,20}")||rememberedId==null||!rememberedId.matches("[a-f0-9]{0,20}"))return;
            runOnUiThread(() -> {
                if(autoConnector!=null)autoConnector.close();
                autoConnector=new AutoConnector(MainActivity.this,rememberedId,result -> {
                    try{result.put("requestId",requestId);}catch(Exception ignored){}
                    String script="window.pocketCardsConnectionResult(JSON.parse("+JSONObject.quote(result.toString())+"));";
                    if(!isFinishing()&&!isDestroyed())web.evaluateJavascript(script,null);
                });
                autoConnector.start();
            });
        }
        @JavascriptInterface public void syncLibraries(String code,String requestId) {
            if(requestId==null||!requestId.matches("[0-9]{1,20}"))return;
            new Thread(() -> fetchLibraries(code,requestId),"pocket-cards-sync").start();
        }
        @JavascriptInterface public void saveJson(String filename,String json) {
            if(json==null||json.length()>67108864||filename==null||!filename.matches("[a-zA-Z0-9_.-]{1,120}\\.json"))return;
            runOnUiThread(() -> {
                if(pendingExport!=null){message("請先完成上一個檔案的儲存。");return;}
                pendingExport=json;
                Intent intent=new Intent(Intent.ACTION_CREATE_DOCUMENT);
                intent.addCategory(Intent.CATEGORY_OPENABLE);
                intent.setType("application/json");
                intent.putExtra(Intent.EXTRA_TITLE,filename);
                try{startActivityForResult(intent,SAVE_JSON);}
                catch(Exception e){pendingExport=null;message("未能開啟儲存位置。");}
            });
        }
        @JavascriptInterface public void toggleOrientation() {
            runOnUiThread(() -> setRequestedOrientation(getResources().getConfiguration().orientation==Configuration.ORIENTATION_LANDSCAPE ? ActivityInfo.SCREEN_ORIENTATION_SENSOR_PORTRAIT : ActivityInfo.SCREEN_ORIENTATION_SENSOR_LANDSCAPE));
        }
        @JavascriptInterface public void toggleFullscreen() {
            runOnUiThread(() -> {
                fullscreen=!fullscreen;
                if(Build.VERSION.SDK_INT>=30){
                    WindowInsetsController controller=getWindow().getInsetsController();
                    if(controller!=null){
                        controller.setSystemBarsBehavior(WindowInsetsController.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE);
                        if(fullscreen)controller.hide(WindowInsets.Type.systemBars());else controller.show(WindowInsets.Type.systemBars());
                    }
                }else{
                    getWindow().getDecorView().setSystemUiVisibility(fullscreen ? View.SYSTEM_UI_FLAG_FULLSCREEN|View.SYSTEM_UI_FLAG_HIDE_NAVIGATION|View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY : View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR);
                }
            });
        }
    }
    @Override protected void onActivityResult(int requestCode,int resultCode,Intent data) {
        super.onActivityResult(requestCode,resultCode,data);
        if(requestCode==PICK_JSON&&fileCallback!=null){
            fileCallback.onReceiveValue(resultCode==RESULT_OK&&data!=null&&data.getData()!=null?new Uri[]{data.getData()}:null);
            fileCallback=null;
        }
        if(requestCode==SAVE_JSON){
            if(resultCode==RESULT_OK&&data!=null&&data.getData()!=null&&pendingExport!=null){
                try(OutputStream stream=getContentResolver().openOutputStream(data.getData())){
                    if(stream==null)throw new java.io.IOException("No output");
                    OutputStreamWriter writer=new OutputStreamWriter(stream,StandardCharsets.UTF_8);
                    for(int offset=0;offset<pendingExport.length();offset+=8192)writer.write(pendingExport,offset,Math.min(8192,pendingExport.length()-offset));
                    writer.flush();
                    message("檔案已儲存。");
                }catch(Exception e){message("未能儲存檔案，請再試一次。");}
            }
            pendingExport=null;
        }
    }
    @Override public void onBackPressed(){
        web.evaluateJavascript("(function(){if(window.pocketCardsBack)return window.pocketCardsBack();if(typeof syncing!=='undefined'&&syncing)return true;if(document.querySelector('dialog[open]')){document.querySelector('dialog[open]').close();return true;}if(typeof view!=='undefined'&&view!=='library'){home();return true;}return false;})()",result->{if(!"true".equals(result))finish();});
    }
    @Override protected void onPause(){super.onPause();web.onPause();}
    @Override protected void onResume(){super.onResume();if(web!=null){web.onResume();if(pageReady)web.evaluateJavascript("window.pocketCardsResume && window.pocketCardsResume();",null);}}
    @Override protected void onDestroy(){
        if(fileCallback!=null)fileCallback.onReceiveValue(null);
        if(autoConnector!=null)autoConnector.close();
        if(web!=null){web.removeJavascriptInterface("PocketCardsAndroid");web.destroy();}
        super.onDestroy();
    }
}
