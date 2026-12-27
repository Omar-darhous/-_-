package org.sadaqa.omard;

final class Solar {
  static final double radians=Math.PI/180, degrees=1/radians;
  // Same UTC minute calculation as prayer.js, including the Egyptian twilight angles.
  static double[] times(long date,double lat,double lon) {
  // Solar declination and equation of time at local mean noon (NOAA).
  double century = (date / 86400000.0 + 2440587.5 + 0.5 - lon / 360 - 2451545) / 36525;
  double mean = (280.46646 + century * (36000.76983 + 0.0003032 * century)) % 360 * radians;
  double anomaly = (357.52911 + century * (35999.05029 - 0.0001537 * century)) * radians;
  double eccentricity = 0.016708634 - century * (0.000042037 + 0.0000001267 * century);
  double center = Math.sin(anomaly) * (1.914602 - century * 0.004817)
    + Math.sin(2 * anomaly) * (0.019993 - century * 0.000101) + 0.000289 * Math.sin(3 * anomaly);
  double omega = (125.04 - 1934.136 * century) * radians;
  double longitude = mean + (center - 0.00569 - 0.00478 * Math.sin(omega)) * radians;
  double tilt = (23.439291 - 0.0130042 * century + 0.00256 * Math.cos(omega)) * radians;
  double declination = Math.asin(Math.sin(tilt) * Math.sin(longitude));
  double y = Math.pow(Math.tan(tilt / 2),2);
  double equation = 4 * degrees * (y * Math.sin(2 * mean) - 2 * eccentricity * Math.sin(anomaly)
    + 4 * eccentricity * y * Math.sin(anomaly) * Math.cos(2 * mean) - y*y/2 * Math.sin(4*mean)
    - 1.25 * eccentricity*eccentricity * Math.sin(2*anomaly));
  double noon = 720 - 4 * lon - equation;
  double phi = lat * radians;
  java.util.function.DoubleUnaryOperator arc = altitude -> 4 * degrees * Math.acos((Math.sin(altitude * radians)
    - Math.sin(phi) * Math.sin(declination)) / (Math.cos(phi) * Math.cos(declination)));
  double asrAltitude = Math.atan(1 / (1 + Math.tan(Math.abs(phi - declination)))) * degrees;
  return new double[]{noon - arc.applyAsDouble(-19.5), noon - arc.applyAsDouble(-0.833), noon, noon + arc.applyAsDouble(asrAltitude), noon + arc.applyAsDouble(-0.833), noon + arc.applyAsDouble(-17.5)};
  }
}
