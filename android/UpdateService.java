package org.sadaqa.omard;

import android.app.*;
import android.app.job.*;
import android.content.*;
import android.net.Uri;
import java.io.*;
import java.net.*;
import org.json.*;

public class UpdateService extends JobService {
    static final String REPO="Omar-darhous/-_-";
    static final String DOWNLOAD="https://github.com/"+REPO+"/releases/latest/download/Sadaqa.apk";
    static final String CHANNEL="app-updates";
    private volatile Thread worker;

    static void schedule(Context c) {
        JobScheduler jobs=c.getSystemService(JobScheduler.class);
        if(jobs.getPendingJob(90)==null) {
            jobs.schedule(new JobInfo.Builder(90,new ComponentName(c,UpdateService.class))
                .setRequiredNetworkType(JobInfo.NETWORK_TYPE_ANY)
                .setPeriodic(12*60*60*1000L).setPersisted(true).build());
        }
    }

    static void check(Context c, boolean manual) {
        SharedPreferences prefs=c.getSharedPreferences("versions",0);
        long now=System.currentTimeMillis();
        if(!manual && Math.abs(now-prefs.getLong("last",0))<3600000)return;
        HttpURLConnection conn=null;
        try {
            conn=(HttpURLConnection)new URL("https://api.github.com/repos/"+REPO+"/releases/latest").openConnection();
            conn.setConnectTimeout(10000);
            conn.setReadTimeout(12000);
            conn.setRequestProperty("User-Agent","Sadaqa-Android");
            StringBuilder body=new StringBuilder();
            try(BufferedReader br=new BufferedReader(new InputStreamReader(conn.getInputStream(),"UTF-8"))) {
                String line;
                while((line=br.readLine())!=null && body.length()<262144)body.append(line);
            }
            JSONObject data=new JSONObject(body.toString());
            String tag=data.getString("tag_name");
            if(!tag.matches("android-v[0-9]+"))return;
            int code=Integer.parseInt(tag.substring(9));
            JSONArray files=data.getJSONArray("assets");
            boolean found=false;
            for(int i=0;i<files.length();i++)if(files.getJSONObject(i).getString("name").equals("Sadaqa.apk"))found=true;
            if(!found)return;
            int current=c.getPackageManager().getPackageInfo(c.getPackageName(),0).versionCode;
            NotificationManager manager=c.getSystemService(NotificationManager.class);
            if(code>current && manager.areNotificationsEnabled() && prefs.getInt("notified",0)<code) {
                manager.createNotificationChannel(new NotificationChannel(CHANNEL,"تحديثات التطبيق",NotificationManager.IMPORTANCE_DEFAULT));
                PendingIntent link=PendingIntent.getActivity(c,91,new Intent(Intent.ACTION_VIEW,Uri.parse(DOWNLOAD)),PrayerReceiver.FLAGS);
                manager.notify(91,new Notification.Builder(c,CHANNEL).setSmallIcon(android.R.drawable.stat_sys_download_done)
                    .setContentTitle("تحديث جديد لتطبيق صدقة جارية")
                    .setContentText("اضغط لتنزيل الإصدار الجديد وتثبيته.").setContentIntent(link).setAutoCancel(true).build());
                prefs.edit().putInt("notified",code).apply();
            }
            prefs.edit().putLong("last",now).apply();
            if(manual) {
                if(code>current)c.startActivity(new Intent(Intent.ACTION_VIEW,Uri.parse(DOWNLOAD)).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK));
                else message(c,"أنت تستخدم أحدث إصدار.");
            }
        } catch(Exception e) {
            if(manual)message(c,"تعذّر فحص التحديثات. تأكد من اتصال الإنترنت.");
        } finally {if(conn!=null)conn.disconnect();}
    }
    static void message(Context c,String text){
        new android.os.Handler(c.getMainLooper()).post(()->android.widget.Toast.makeText(c,text,android.widget.Toast.LENGTH_LONG).show());
    }
    @Override public boolean onStartJob(JobParameters params) {
        worker=new Thread(()->{
            check(getApplicationContext(),false);
            if(worker==Thread.currentThread())jobFinished(params,false);
        });
        worker.start();
        return true;
    }
    @Override public boolean onStopJob(JobParameters params){worker=null;return true;}
}
