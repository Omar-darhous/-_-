package org.sadaqa.omard;

import android.app.*;
import android.content.*;
import android.content.res.AssetFileDescriptor;
import android.media.*;
import android.os.*;

public class AdhanService extends Service {
    private MediaPlayer player;
    private AudioFocusRequest focus;
    private final Handler timer=new Handler(Looper.getMainLooper());
    @Override public IBinder onBind(Intent intent){return null;}
    @Override public int onStartCommand(Intent intent,int flags,int id) {
        if(intent==null || "stop".equals(intent.getAction())) {
            stopSelf();
            return START_NOT_STICKY;
        }
        int index=intent.getIntExtra("index",0);
        boolean cannon=intent.getBooleanExtra("cannon",false);
        String title=cannon?"مدفع رمضان · باقي دقيقة على المغرب":intent.getBooleanExtra("test",false)?"اختبار الأذان":"أذان "+Schedule.names[index];
        PrayerReceiver.channels(this);
        PendingIntent stop=PendingIntent.getService(this,30,new Intent(this,AdhanService.class)
            .setAction("stop"),PrayerReceiver.FLAGS);
        Notification n=new Notification.Builder(this,PrayerReceiver.AUDIO)
            .setSmallIcon(android.R.drawable.ic_lock_idle_alarm).setContentTitle(title)
            .setContentText(PrayerReceiver.prefs(this).getString("city",""))
            .setContentIntent(PrayerReceiver.open(this)).setOngoing(true)
            .setCategory(Notification.CATEGORY_ALARM)
            .addAction(new Notification.Action.Builder(android.R.drawable.ic_media_pause,"إيقاف الصوت",stop).build()).build();
        startForeground(42,n);
        release();
        try(AssetFileDescriptor afd=getAssets().openFd(cannon?"iftar.wav":index==0?"adhan-fajr.mp3":"adhan-regular.mp3")) {
            AudioAttributes attrs=new AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_ALARM)
                .setContentType(AudioAttributes.CONTENT_TYPE_SPEECH).build();
            focus=new AudioFocusRequest.Builder(AudioManager.AUDIOFOCUS_GAIN_TRANSIENT)
                .setAudioAttributes(attrs).setOnAudioFocusChangeListener(change->{if(change<0)stopSelf();}).build();
            if(getSystemService(AudioManager.class).requestAudioFocus(focus)!=AudioManager.AUDIOFOCUS_REQUEST_GRANTED)
                throw new IllegalStateException("Audio focus unavailable");
            player=new MediaPlayer();
            player.setWakeMode(this,PowerManager.PARTIAL_WAKE_LOCK);
            player.setAudioAttributes(attrs);
            player.setDataSource(afd.getFileDescriptor(),afd.getStartOffset(),afd.getLength());
            float volume=PrayerReceiver.prefs(this).getInt("volume",75)/100f;
            player.setVolume(volume,volume);
            player.setOnCompletionListener(mp->stopSelf());
            player.setOnErrorListener((mp,what,extra)->{stopSelf();return true;});
            player.setOnPreparedListener(MediaPlayer::start);
            player.prepareAsync();
            timer.postDelayed(()->stopSelf(),300000);
        } catch(Exception e) {
            PrayerReceiver.notice(this,title,"تعذّر تشغيل الصوت. راجع مستوى صوت المنبّه.",12);
            stopSelf();
        }
        return START_NOT_STICKY;
    }
    private void release() {
        timer.removeCallbacksAndMessages(null);
        if(player!=null){player.release();player=null;}
        if(focus!=null){getSystemService(AudioManager.class).abandonAudioFocusRequest(focus);focus=null;}
    }
    @Override public void onDestroy(){release();stopForeground(STOP_FOREGROUND_REMOVE);super.onDestroy();}
}
