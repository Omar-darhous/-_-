package org.sadaqa.omard;

import android.app.*;
import android.content.*;
import android.content.pm.PackageManager;
import android.content.res.AssetFileDescriptor;
import android.net.Uri;
import android.os.*;
import android.provider.Settings;
import android.view.*;
import android.webkit.*;
import java.io.*;
import java.util.*;
import org.json.JSONObject;

public class MainActivity extends Activity {
    static final String ORIGIN="https://appassets.androidplatform.net/";
    private WebView web;
    private ValueCallback<Uri[]> picker;
    @Override protected void onActivityResult(int code,int result,Intent data) {
        super.onActivityResult(code,result,data);
        if(code==70 && picker!=null) {
            java.util.ArrayList<Uri> list=new java.util.ArrayList<>();
            if(result==RESULT_OK && data!=null){
                ClipData clip=data.getClipData();
                if(clip!=null)for(int i=0;i<clip.getItemCount();i++)list.add(clip.getItemAt(i).getUri());
                else if(data.getData()!=null)list.add(data.getData());
            }
            list.removeIf(uri->uri==null || !"content".equals(uri.getScheme()));
            picker.onReceiveValue(list.isEmpty()?null:list.toArray(new Uri[0]));
            picker=null;
        }
    }
    private GeolocationPermissions.Callback geoCallback;
    private String geoOrigin;

    static WebResourceResponse asset(Context context,WebResourceRequest req) {
        Uri u=req.getUrl();
        if(!u.toString().startsWith(ORIGIN))return null;
        String name=u.getPath().substring(1);
        if(name.isEmpty())name="index.html";
        if(name.contains("..")||name.contains("\\"))return missing();
        String ext=name.substring(name.lastIndexOf('.')+1);
        String type=MimeTypeMap.getSingleton().getMimeTypeFromExtension(ext);
        switch(ext) {
            case "js":type="text/javascript";break;
            case "css":type="text/css";break;
            case "webmanifest":case "json":type="application/json";break;
            case "woff2":type="font/woff2";break;
            case "mp3":type="audio/mpeg";break;
            case "wav":type="audio/wav";break;
            case "m4a":type="audio/mp4";break;
        }
        if(type==null) type="application/octet-stream";
        try {
            AssetFileDescriptor fd=context.getAssets().openFd(name);
            long size=fd.getLength(),start=0,end=size-1;
            String range=null;
            for(Map.Entry<String,String> h:req.getRequestHeaders().entrySet())
                if(h.getKey().equalsIgnoreCase("Range"))range=h.getValue();
            boolean partial=range!=null && range.matches("bytes=[0-9]+-[0-9]*");
            Map<String,String> headers=new HashMap<>();
            headers.put("Accept-Ranges","bytes");
            if(partial) {
                String[] pair=range.substring(6).split("-");
                start=Long.parseLong(pair[0]);
                if(pair.length>1)end=Math.min(end,Long.parseLong(pair[1]));
                if(start>end){fd.close();return missing();}
                headers.put("Content-Range","bytes "+start+"-"+end+"/"+size);
            }
            headers.put("Content-Length",String.valueOf(end-start+1));
            if(name.equals("index.html")) headers.put("Content-Security-Policy",
                "default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; connect-src 'self' https:; media-src 'self' blob: https:; img-src 'self' data: blob: https:; font-src 'self' data:; frame-src 'none'; object-src 'none'; base-uri 'none'");
            InputStream stream=fd.createInputStream();
            if(start>0 && stream.skip(start)!=start){stream.close();return missing();}
            final long length=end-start+1;
            InputStream body=new FilterInputStream(stream) {
                long left=length;
                @Override public int read(byte[] b,int off,int len)throws IOException{
                    if(left<=0)return -1;
                    int n=super.read(b,off,(int)Math.min(left,len));
                    if(n>0)left-=n;
                    return n;
                }
                @Override public int read()throws IOException{return left-->0?super.read():-1;}
            };
            return new WebResourceResponse(type,type.startsWith("text/")?"UTF-8":null,
                partial?206:200,partial?"Partial Content":"OK",headers,body);
        }catch(Exception err){return missing();}
    }
    static WebResourceResponse missing(){
        return new WebResourceResponse("text/plain","UTF-8",404,"Not Found",null,new ByteArrayInputStream(new byte[0]));
    }

    private boolean permitted(String p){return checkSelfPermission(p)==PackageManager.PERMISSION_GRANTED;}
    private boolean notices(){return getSystemService(NotificationManager.class).areNotificationsEnabled();}
    private void refresh(){
        if(web!=null) web.evaluateJavascript("window.dispatchEvent(new Event('native-resume'))",null);
    }
    @Override public void onCreate(Bundle saved) {
        super.onCreate(saved);
        getWindow().setStatusBarColor(0xff0b3028);
        getWindow().setNavigationBarColor(0xff0b3028);
        web=new WebView(this);
        setContentView(web);
        if(Build.VERSION.SDK_INT>=35) web.setOnApplyWindowInsetsListener((v,insets)->{
            android.graphics.Insets bars=insets.getInsets(WindowInsets.Type.systemBars()|WindowInsets.Type.displayCutout()|WindowInsets.Type.ime());
            v.setPadding(bars.left,bars.top,bars.right,bars.bottom);
            return WindowInsets.CONSUMED;
        });
        WebSettings settings=web.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setAllowFileAccess(false);
        settings.setAllowContentAccess(false);
        settings.setGeolocationEnabled(true);
        settings.setUserAgentString(settings.getUserAgentString()+" SadaqaAndroid/1");
        Context app=getApplicationContext();
        ServiceWorkerController.getInstance().setServiceWorkerClient(new ServiceWorkerClient(){
            @Override public WebResourceResponse shouldInterceptRequest(WebResourceRequest req){return asset(app,req);}
        });
        web.setWebViewClient(new WebViewClient(){
            @Override public WebResourceResponse shouldInterceptRequest(WebView view,WebResourceRequest req){return asset(app,req);}
            @Override public boolean shouldOverrideUrlLoading(WebView view,WebResourceRequest request) {
                Uri uri=request.getUrl();
                if(uri.toString().startsWith(ORIGIN))return false;
                if(request.isForMainFrame() && "https".equals(uri.getScheme())) {
                    try{startActivity(new Intent(Intent.ACTION_VIEW,uri));} catch(ActivityNotFoundException ignored){}
                }
                return true;
            }
        });
        web.setWebChromeClient(new WebChromeClient(){
            @Override public boolean onShowFileChooser(WebView view,ValueCallback<Uri[]> cb,FileChooserParams params) {
                if(picker!=null)picker.onReceiveValue(null);
                picker=cb;
                Intent select=new Intent(Intent.ACTION_OPEN_DOCUMENT).setType("audio/*")
                    .addCategory(Intent.CATEGORY_OPENABLE).putExtra(Intent.EXTRA_ALLOW_MULTIPLE,true);
                try{startActivityForResult(select,70);}catch(ActivityNotFoundException e){cb.onReceiveValue(null);picker=null;}
                return true;
            }
            @Override public void onGeolocationPermissionsShowPrompt(String origin,GeolocationPermissions.Callback cb) {
                if(!ORIGIN.equals(origin+"/")&&!ORIGIN.equals(origin)){cb.invoke(origin,false,false);return;}
                if(permitted("android.permission.ACCESS_COARSE_LOCATION")){cb.invoke(origin,true,false);return;}
                geoCallback=cb;
                geoOrigin=origin;
                requestPermissions(new String[]{"android.permission.ACCESS_COARSE_LOCATION","android.permission.ACCESS_FINE_LOCATION"},8);
            }
            @Override public boolean onJsPrompt(WebView view,String url,String message,String data,JsPromptResult result){
                if(!url.startsWith(ORIGIN)||!message.startsWith("sadaqa:"))return false;
                String response="ok";
                try {
                    switch(message) {
                        case "sadaqa:update": new Thread(()->UpdateService.check(app,true)).start();break;
                        case "sadaqa:configure": PrayerReceiver.configure(MainActivity.this,new JSONObject(data)); break;
                        case "sadaqa:exact": response=String.valueOf(PrayerReceiver.exact(MainActivity.this));break;
                        case "sadaqa:notifications": response=String.valueOf(notices());break;
                        case "sadaqa:permit":
                            if(Build.VERSION.SDK_INT>=31 && !PrayerReceiver.exact(MainActivity.this))
                                startActivity(new Intent(Settings.ACTION_REQUEST_SCHEDULE_EXACT_ALARM,Uri.parse("package:"+getPackageName())));
                            break;
                        case "sadaqa:notify":
                            if(Build.VERSION.SDK_INT>=33 && !permitted("android.permission.POST_NOTIFICATIONS") &&
                               !getPreferences(0).getBoolean("asked",false)) {
                                getPreferences(0).edit().putBoolean("asked",true).apply();
                                requestPermissions(new String[]{"android.permission.POST_NOTIFICATIONS"},7);
                            } else if(!notices()) startActivity(new Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS)
                                .putExtra(Settings.EXTRA_APP_PACKAGE,getPackageName()));
                            break;
                        case "sadaqa:test": PrayerReceiver.test(MainActivity.this,false);break;
                        case "sadaqa:stop":PrayerReceiver.test(MainActivity.this,true);stopService(new Intent(MainActivity.this,AdhanService.class));break;
                        default: response="error";
                    }
                }catch(Exception e){response="error";}
                result.confirm(response);
                return true;
            }
        });
        PrayerReceiver.channels(this);
        UpdateService.schedule(this);
        new Thread(()->UpdateService.check(app,false)).start();
        web.loadUrl(ORIGIN+"index.html?apk=2"+("prayers".equals(getIntent().getAction())?"#prayer":""));
    }
    @Override public void onRequestPermissionsResult(int code,String[] permissions,int[] grants){
        super.onRequestPermissionsResult(code,permissions,grants);
        if(code==8 && geoCallback!=null){
            geoCallback.invoke(geoOrigin,permitted("android.permission.ACCESS_COARSE_LOCATION"),false);
            geoCallback=null;
        }
        refresh();
    }
    @Override protected void onResume(){super.onResume();refresh();}
    @Override protected void onNewIntent(Intent intent){
        super.onNewIntent(intent);
        if("prayers".equals(intent.getAction()))web.evaluateJavascript("location.hash='prayer'",null);
    }
    @Override public void onBackPressed(){
        if(web.canGoBack())web.goBack();else super.onBackPressed();
    }
    @Override protected void onDestroy(){web.destroy();web=null;super.onDestroy();}
}
