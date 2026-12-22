package app.vercel.orbitagrifo.mobile;

// Each mono PCM block contains about 43 ms at 48 kHz.
final class VoiceActivity {
  private double floor = 0.003, smooth;
  private int consecutive;
  volatile long until;

  boolean sample(byte[] pcm, long now) {
    double sum = 0;
    for (int i = 0; i + 1 < pcm.length; i += 2) {
      double s = (short)((pcm[i] & 255) | (pcm[i+1] << 8)) / 32768.0;
      sum += s * s;
    }
    double rms = Math.sqrt(sum / (pcm.length / 2));
    smooth = smooth * 0.55 + rms * 0.45;
    double gate = Math.max(0.012, floor * 2.8);
    if (smooth < gate) floor += 0.04 * (Math.min(rms, 0.025) - floor);
    consecutive = rms > gate && smooth > gate ? consecutive + 1 : 0;
    if (consecutive < 2) return false;
    boolean start = now >= until;
    until = now + 310;
    return start;
  }
}
