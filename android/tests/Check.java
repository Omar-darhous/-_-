package org.sadaqa.omard;

import java.time.*;

class Check {
    public static void main(String[] args) {
        ZoneId cairo=ZoneId.of("Africa/Cairo");
        long ramadan=LocalDate.of(2027,2,19).atStartOfDay(cairo).toInstant().toEpochMilli();
        if(Schedule.cannon(ramadan,cairo,30.0444,31.2357).due+60000!=Schedule.next(ramadan,cairo,30.0444,31.2357,16,0).due)
            throw new AssertionError("Cannon must precede sunset");
        for (int d=0;d<365;d++) {
            LocalDate date=LocalDate.of(2027,1,1).plusDays(d);
            long start=date.atStartOfDay(cairo).toInstant().toEpochMilli();
            long now=start;
            for(int index:new int[]{0,2,3,4,5}) {
                Schedule alarm=Schedule.next(now,cairo,30.0444,31.2357,61,0);
                Schedule reminder=Schedule.next(now,cairo,30.0444,31.2357,61,10);
                if(alarm.index!=index || reminder.due!=alarm.due-600000L || alarm.due<=now)
                    throw new AssertionError(date+" "+index);
                System.out.println(alarm.due);
                now=alarm.due;
            }
            Schedule tomorrow=Schedule.next(now,cairo,30.0444,31.2357,61,0);
            if(tomorrow.index!=0 || tomorrow.due<start+18*3600000L)throw new AssertionError(date);
        }
    }
}
