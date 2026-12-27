package org.sadaqa.omard;

import java.time.LocalDate;
import java.time.ZoneId;

final class Schedule {
    static final String[] names={"الفجر","","الظهر","العصر","المغرب","العشاء"};
    final int index;
    final long due;

    Schedule(int i,long at){index=i;due=at;}

    static Schedule cannon(long now, ZoneId zone, double lat, double lon) {
        LocalDate date=java.time.Instant.ofEpochMilli(now).atZone(zone).toLocalDate();
        for(int d=0;d<370;d++){
            LocalDate when=date.plusDays(d);
            if(java.time.chrono.HijrahDate.from(when).get(java.time.temporal.ChronoField.MONTH_OF_YEAR)!=9)continue;
            long day=when.toEpochDay()*86400000L;
            double maghrib=Solar.times(day,lat,lon)[4];
            if(!Double.isFinite(maghrib))continue;
            long at=day+(Math.round(maghrib)-1)*60000L;
            if(at>now)return new Schedule(4,at);
        }
        return null;
    }

    static Schedule next(long now,ZoneId zone,double lat,double lon,int mask,int lead) {
        LocalDate date=java.time.Instant.ofEpochMilli(now).atZone(zone).toLocalDate();
        for(int d=0;d<370;d++) {
            long day=date.plusDays(d).toEpochDay()*86400000L;
            double[] minutes=Solar.times(day,lat,lon);
            for(int i=0;i<minutes.length;i++) {
                if(i==1 || (mask & (1<<i))==0 || !Double.isFinite(minutes[i])) continue;
                long at=day+(Math.round(minutes[i])-lead)*60000L;
                if(at>now) return new Schedule(i,at);
            }
        }
        return null;
    }
}
