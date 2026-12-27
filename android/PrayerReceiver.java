package org.sadaqa.omard;

import android.app.*;
import android.content.*;
import android.os.Build;
import java.time.ZoneId;
import org.json.*;

public class PrayerReceiver extends BroadcastReceiver {
    static final String FIRE="org.sadaqa.omard.PRAYER", AUDIO="adhan", NOTICE="prayer-reminders";
    static final int FLAGS=PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE;

    static SharedPreferences prefs(Context c) {
        return c.createDeviceProtectedStorageContext().getSharedPreferences("prayers",0);
    }
    static boolean exact(Context c) {
        return Build.VERSION.SDK_INT<31 || c.getSystemService(AlarmManager.class).canScheduleExactAlarms();
    }
    static PendingIntent open(Context c) {
        return PendingIntent.getActivity(c,20,new Intent(c,MainActivity.class).setAction("prayers")
            .addFlags(Intent.FLAG_ACTIVITY_CLEAR_TOP|Intent.FLAG_ACTIVITY_SINGLE_TOP),FLAGS);
    }
    static Intent fire(Context c) {
        return new Intent(c,PrayerReceiver.class).setAction(FIRE);
    }
    static void test(Context c,boolean cancel) {
        AlarmManager am=c.getSystemService(AlarmManager.class);
        PendingIntent pending=PendingIntent.getBroadcast(c,3,new Intent(c,PrayerReceiver.class).setAction("test"),FLAGS);
        am.cancel(pending);
        if(!cancel) am.setAlarmClock(new AlarmManager.AlarmClockInfo(System.currentTimeMillis()+60000,open(c)),pending);
    }
    static void channels(Context c) {
        NotificationManager nm=c.getSystemService(NotificationManager.class);
        NotificationChannel sound=new NotificationChannel(AUDIO,"الأذان",NotificationManager.IMPORTANCE_LOW);
        sound.setSound(null,null);
        nm.createNotificationChannel(sound);
        nm.createNotificationChannel(new NotificationChannel(NOTICE,"تذكير الصلاة",NotificationManager.IMPORTANCE_HIGH));
    }
    static void schedule(Context c) {
        SharedPreferences p=prefs(c);
        AlarmManager am=c.getSystemService(AlarmManager.class);
        for(int k=0;k<3;k++) {
            PendingIntent old=PendingIntent.getBroadcast(c,k,fire(c),PendingIntent.FLAG_NO_CREATE|PendingIntent.FLAG_IMMUTABLE);
            if(old!=null) am.cancel(old);
        }
        if(!p.getBoolean("enabled",false) || (!p.getBoolean("sound",false) && !p.getBoolean("cannon",false)))
            c.stopService(new Intent(c,AdhanService.class));
        if(!p.getBoolean("enabled",false) || !exact(c)) return;
        long now=System.currentTimeMillis();
        ZoneId zone=p.getBoolean("device",false)?ZoneId.systemDefault():ZoneId.of("Africa/Cairo");
        for(int k=0;k<3;k++) {
            boolean cannon=k==2;
            if(cannon && !p.getBoolean("cannon",false))continue;
            if(k==0 && !p.getBoolean("notify",false) && !p.getBoolean("sound",false))continue;
            int lead=cannon?1:k==0?0:p.getInt("lead",0);
            if(k==1 && (lead==0 || !p.getBoolean("notify",false))) continue;
            double lat=Double.parseDouble(p.getString("lat","30.0444"));
            double lon=Double.parseDouble(p.getString("lon","31.2357"));
            Schedule s=cannon?Schedule.cannon(now,zone,lat,lon):Schedule.next(now,zone,lat,lon,p.getInt("mask",61),lead);
            if(s==null) continue;
            Intent intent=fire(c).putExtra("index",s.index).putExtra("at",s.due).putExtra("lead",lead);
            PendingIntent pi=PendingIntent.getBroadcast(c,k,intent,FLAGS);
            try {
                if(cannon || (k==0 && p.getBoolean("sound",false)))
                    am.setAlarmClock(new AlarmManager.AlarmClockInfo(s.due,open(c)),pi);
                else am.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP,s.due,pi);
            } catch(SecurityException revoked) { return; }
        }
    }
    static void configure(Context c,JSONObject data) throws JSONException {
        JSONArray prayers=data.getJSONArray("prayers");
        int mask=0;
        for(int i=0;i<prayers.length();i++) mask|=1<<prayers.getInt(i);
        JSONObject location=data.getJSONObject("location");
        boolean enabled=data.getBoolean("enabled");
        prefs(c).edit().putBoolean("enabled",enabled).putBoolean("sound",data.getBoolean("sound"))
            .putBoolean("cannon",data.optBoolean("cannon")).putBoolean("notify",data.getBoolean("notify")).putInt("mask",mask & 61)
            .putInt("lead",data.getInt("lead")).putInt("volume",data.getInt("volume"))
            .putString("lat",location.getString("lat")).putString("lon",location.getString("lon"))
            .putBoolean("device",location.optBoolean("device"))
            .putString("city",location.getString("name")).apply();
        schedule(c);
    }
    static void notice(Context c,String title,String detail,int id) {
        Notification notification=new Notification.Builder(c,NOTICE)
            .setSmallIcon(android.R.drawable.ic_lock_idle_alarm).setContentTitle(title)
            .setContentText(detail).setContentIntent(open(c)).setAutoCancel(true).build();
        try {c.getSystemService(NotificationManager.class).notify(id,notification);} catch(SecurityException ignored){}
    }
    @Override public void onReceive(Context c,Intent intent) {
        if("test".equals(intent.getAction())) {
            c.startForegroundService(new Intent(c,AdhanService.class).putExtra("index",2).putExtra("test",true));
            return;
        }
        if(FIRE.equals(intent.getAction())) {
            SharedPreferences p=prefs(c);
            long at=intent.getLongExtra("at",0);
            long late=System.currentTimeMillis()-at;
            int i=intent.getIntExtra("index",-1),lead=intent.getIntExtra("lead",0);
            if(p.getBoolean("enabled",false) && late>=0 && late<(lead==1?60000:120000) && i>=0 && i<6 &&
                (lead==1?p.getBoolean("cannon",false):(p.getInt("mask",0)&(1<<i))!=0) && p.getLong("last"+lead,0)!=at) {
                p.edit().putLong("last"+lead,at).apply();
                channels(c);
                String name=Schedule.names[i],city=p.getString("city","");
                if(lead==1 || (lead==0 && p.getBoolean("sound",false))) {
                    try { c.startForegroundService(new Intent(c,AdhanService.class).putExtra("index",i).putExtra("cannon",lead==1)); }
                    catch(RuntimeException e){ if(lead!=1)notice(c,"حان موعد صلاة "+name,city,12); }
                } else if(p.getBoolean("notify",false)) {
                    notice(c,lead>0?"باقي "+lead+" دقيقة على صلاة "+name:"حان موعد صلاة "+name,city,lead>0?11:12);
                }
            }
        }
        schedule(c);
    }
}
