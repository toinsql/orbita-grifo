package app.vercel.orbitagrifo.mobile;

import android.app.Activity;
import android.graphics.*;
import android.hardware.camera2.*;
import android.media.*;
import android.os.*;
import android.util.Size;
import java.io.*;
import java.nio.ByteBuffer;
import java.util.*;
import java.util.function.Consumer;

final class Lens {
  private final Activity owner;
  private CameraDevice device;
  private ImageReader reader;
  private final HandlerThread work = new HandlerThread("OrbitaCamera");
  private Handler handler;
  private volatile boolean closed;
  private long last;

  Lens(Activity owner) {
    this.owner = owner;
  }

  void start(boolean selfie, RoomLink link, Consumer<Bitmap> preview, Runnable error) {
    work.start();
    handler = new Handler(work.getLooper());
    handler.post(
        () -> {
          try {
            CameraManager cams = owner.getSystemService(CameraManager.class);
            String found = null;
            for (String id : cams.getCameraIdList()) {
              CameraCharacteristics info = cams.getCameraCharacteristics(id);
              if (found == null) found = id;
              if (info.get(CameraCharacteristics.LENS_FACING)
                  == (selfie
                      ? CameraCharacteristics.LENS_FACING_FRONT
                      : CameraCharacteristics.LENS_FACING_BACK)) {
                found = id;
                break;
              }
            }
            CameraCharacteristics info = cams.getCameraCharacteristics(found);
            final boolean front =
                info.get(CameraCharacteristics.LENS_FACING)
                    == CameraCharacteristics.LENS_FACING_FRONT;
            final int angle = info.get(CameraCharacteristics.SENSOR_ORIENTATION);
            Size[] sizes =
                info.get(CameraCharacteristics.SCALER_STREAM_CONFIGURATION_MAP)
                    .getOutputSizes(ImageFormat.YUV_420_888);
            Size best = sizes[0];
            for (Size s : sizes)
              if (Math.abs(s.getWidth() - 320) < Math.abs(best.getWidth() - 320)) best = s;
            if (closed) return;
            reader =
                ImageReader.newInstance(
                    best.getWidth(), best.getHeight(), ImageFormat.YUV_420_888, 3);
            reader.setOnImageAvailableListener(
                r -> {
                  try (Image frame = r.acquireLatestImage()) {
                    long now = SystemClock.elapsedRealtime();
                    if (closed || frame == null || now - last < 110) return;
                    last = now;
                    int w = frame.getWidth(), h = frame.getHeight();
                    byte[] raw = new byte[w * h * 3 / 2];
                    Image.Plane[] planes = frame.getPlanes();
                    for (int i = 0; i < 3; i++) {
                      Image.Plane plane = planes[i];
                      ByteBuffer b = plane.getBuffer();
                      int stride = plane.getRowStride(),
                          step = plane.getPixelStride(),
                          k = i == 0 ? 0 : w * h + (i == 1 ? 1 : 0);
                      for (int y = 0; y < (i == 0 ? h : h / 2); y++)
                        for (int x = 0; x < (i == 0 ? w : w / 2); x++) {
                          raw[k] = b.get(y * stride + x * step);
                          k += i == 0 ? 1 : 2;
                        }
                    }
                    ByteArrayOutputStream bytes = new ByteArrayOutputStream();
                    new YuvImage(raw, ImageFormat.NV21, w, h, null)
                        .compressToJpeg(new Rect(0, 0, w, h), 80, bytes);
                    byte[] jpeg = bytes.toByteArray();
                    Bitmap b = BitmapFactory.decodeByteArray(jpeg, 0, jpeg.length);
                    Matrix rotate = new Matrix();
                    int display = owner.getWindowManager().getDefaultDisplay().getRotation() * 90;
                    rotate.postRotate((angle + (front ? display : -display) + 360) % 360);
                    float scale = Math.min(1f, 400f / Math.max(w, h));
                    rotate.postScale(scale, scale);
                    Bitmap img = Bitmap.createBitmap(b, 0, 0, w, h, rotate, true);
                    bytes.reset();
                    img.compress(Bitmap.CompressFormat.JPEG, 68, bytes);
                    if (!closed) {
                      link.sendMedia(1, bytes.toByteArray());
                      preview.accept(img);
                    }
                  } catch (RuntimeException e) {
                    if (!closed) error.run();
                  }
                },
                handler);
            cams.openCamera(
                found,
                new CameraDevice.StateCallback() {
                  public void onOpened(CameraDevice cam) {
                    if (closed) {
                      cam.close();
                      return;
                    }
                    device = cam;
                    try {
                      CaptureRequest.Builder req =
                          cam.createCaptureRequest(CameraDevice.TEMPLATE_PREVIEW);
                      req.addTarget(reader.getSurface());
                      cam.createCaptureSession(
                          Collections.singletonList(reader.getSurface()),
                          new CameraCaptureSession.StateCallback() {
                            public void onConfigured(CameraCaptureSession s) {
                              if (closed) {
                                s.close();
                                return;
                              }
                              try {
                                s.setRepeatingRequest(req.build(), null, handler);
                              } catch (Exception e) {
                                error.run();
                              }
                            }

                            public void onConfigureFailed(CameraCaptureSession s) {
                              error.run();
                            }
                          },
                          handler);
                    } catch (Exception e) {
                      error.run();
                    }
                  }

                  public void onError(CameraDevice cam, int reason) {
                    cam.close();
                    error.run();
                  }

                  public void onDisconnected(CameraDevice cam) {
                    cam.close();
                    error.run();
                  }
                },
                handler);
          } catch (Exception e) {
            error.run();
          }
        });
  }

  void close() {
    closed = true;
    handler.post(
        () -> {
          if (device != null) device.close();
          if (reader != null) reader.close();
          work.quitSafely();
        });
  }
}
