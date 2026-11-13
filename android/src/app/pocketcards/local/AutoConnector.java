package app.pocketcards.local;

import android.content.Context;
import android.net.nsd.NsdManager;
import android.net.nsd.NsdServiceInfo;
import android.os.Handler;
import android.os.Looper;
import java.net.HttpURLConnection;
import java.net.URL;
import java.io.InputStream;
import java.io.ByteArrayOutputStream;
import java.nio.charset.StandardCharsets;
import java.util.ArrayDeque;
import java.util.HashSet;
import org.json.JSONObject;

/** Finds the personal computer through DNS-SD; no typed address or pairing code. */
final class AutoConnector {
    interface Callback { void finished(JSONObject result); }
    private final NsdManager nsd;
    private final Handler main=new Handler(Looper.getMainLooper());
    private final Callback callback;
    private final String rememberedId;
    private final ArrayDeque<NsdServiceInfo> queue=new ArrayDeque<>();
    private final HashSet<String> seen=new HashSet<>();
    private NsdManager.DiscoveryListener listener;
    private boolean done,resolving,started;
    private final Runnable timeout=()->fail("暫時找不到電腦。請打開電腦的口袋字卡，並連接同一 Wi-Fi。原有字卡仍可離線學習。");

    AutoConnector(Context context,String rememberedId,Callback callback){
        this.nsd=(NsdManager)context.getSystemService(Context.NSD_SERVICE);
        this.rememberedId=rememberedId==null?"":rememberedId;
        this.callback=callback;
    }
    void start(){
        listener=new NsdManager.DiscoveryListener(){
            public void onDiscoveryStarted(String type){main.post(()->{started=true;if(done)stopDiscovery();});}
            public void onStartDiscoveryFailed(String type,int error){main.post(()->fail("未能搜尋電腦，請確認手機已連接 Wi-Fi，再點「立即同步」。"));}
            public void onDiscoveryStopped(String type){}
            public void onStopDiscoveryFailed(String type,int error){}
            public void onServiceLost(NsdServiceInfo service){}
            public void onServiceFound(NsdServiceInfo service){main.post(()->{
                if(done||!service.getServiceType().contains("_pocketcards._tcp")||seen.size()>=32)return;
                if(seen.add(service.getServiceName())){queue.add(service);next();}
            });}
        };
        main.postDelayed(timeout,12000);
        try{nsd.discoverServices("_pocketcards._tcp.",NsdManager.PROTOCOL_DNS_SD,listener);}
        catch(Exception e){fail("未能搜尋電腦，請確認手機已連接 Wi-Fi。");}
    }
    @SuppressWarnings("deprecation") private void next(){
        if(done||resolving||queue.isEmpty())return;
        resolving=true;
        NsdServiceInfo service=queue.remove();
        try{nsd.resolveService(service,new NsdManager.ResolveListener(){
            public void onResolveFailed(NsdServiceInfo s,int error){main.post(()->{resolving=false;next();});}
            public void onServiceResolved(NsdServiceInfo s){main.post(()->{
                if(done)return;
                String host=s.getHost()==null?"":s.getHost().getHostAddress();
                byte[] ipv4=s.getAttributes().get("ipv4");
                if(ipv4!=null)host=new String(ipv4,StandardCharsets.UTF_8);
                if(!MainActivity.privateHost(host)||s.getPort()<1||s.getPort()>65535){resolving=false;next();return;}
                final String base="http://"+host+":"+s.getPort();
                new Thread(()->{
                    JSONObject result=null;
                    try{result=connect(base);}
                    catch(Exception ignored){}
                    final JSONObject found=result;
                    main.post(()->{resolving=false;if(done)return;if(found!=null)finish(found);else next();});
                },"pocket-cards-connect").start();
            });}
        });}catch(Exception e){resolving=false;next();}
    }
    static JSONObject connect(String base) throws Exception {
        URL url=new URL(base);
        if(!"http".equals(url.getProtocol())||!MainActivity.privateHost(url.getHost())||url.getUserInfo()!=null||url.getQuery()!=null||url.getRef()!=null||!url.getPath().isEmpty())throw new Exception("Invalid computer address");
        HttpURLConnection connection=(HttpURLConnection)new URL(base+"/api/connect").openConnection();
        try{
            connection.setInstanceFollowRedirects(false);connection.setConnectTimeout(2500);connection.setReadTimeout(2500);connection.setUseCaches(false);
            if(connection.getResponseCode()!=200)throw new Exception("Computer not ready");
            try(InputStream input=connection.getInputStream();ByteArrayOutputStream output=new ByteArrayOutputStream()){
                byte[] buffer=new byte[2048];int count;
                while((count=input.read(buffer))!=-1){if(output.size()+count>8192)throw new Exception("Invalid connection response");output.write(buffer,0,count);}
                JSONObject result=new JSONObject(new String(output.toByteArray(),StandardCharsets.UTF_8));
                String[] parts=result.optString("connectionCode").split("\\|",-1);
                if(!"pocket-cards".equals(result.optString("app"))||parts.length!=3||!"PC1".equals(parts[0])||!base.equals(parts[1])||!parts[2].matches("[A-Za-z0-9_-]{20,100}")||!result.optString("serverId").matches("[a-f0-9]{20}"))throw new Exception("Invalid connection response");
                result.put("ok",true);return result;
            }
        }finally{connection.disconnect();}
    }
    private void fail(String message){JSONObject result=new JSONObject();try{result.put("ok",false);result.put("error",message);}catch(Exception ignored){}finish(result);}
    private void finish(JSONObject result){if(done)return;done=true;main.removeCallbacks(timeout);stopDiscovery();callback.finished(result);}
    private void stopDiscovery(){if(listener!=null&&started){try{nsd.stopServiceDiscovery(listener);}catch(Exception ignored){}started=false;}}
    void close(){done=true;main.removeCallbacks(timeout);stopDiscovery();}
}
