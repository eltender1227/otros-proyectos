package app.ondas;

import android.content.Context;
import android.graphics.Canvas;
import android.graphics.Paint;
import android.os.SystemClock;
import android.view.View;

/** Barras que se mueven mientras suena. Son un adorno: no miden el audio (eso pediría permiso de micrófono). */
final class Waves extends View {
    private static final int BARS = 48;
    private final Paint paint = new Paint(Paint.ANTI_ALIAS_FLAG);
    private boolean playing;
    private float level; // 0 quietas, 1 a toda altura: sube y baja poco a poco
    private long last;

    Waves(Context c) {
        super(c);
        paint.setColor(Ui.ACCENT);
        paint.setStrokeCap(Paint.Cap.ROUND);
    }

    void setColor(int color) {
        paint.setColor(color);
        invalidate();
    }

    void setPlaying(boolean now) {
        if (now == playing) return;
        playing = now;
        last = SystemClock.uptimeMillis();
        invalidate();
    }

    @Override protected void onDraw(Canvas canvas) {
        float step = getWidth() / (float) BARS;
        float left = (getWidth() - step * BARS) / 2 + step / 2, middle = getHeight() / 2f;
        long now = SystemClock.uptimeMillis();
        float change = (now - last) / 800f;
        last = now;
        level = playing ? Math.min(1, level + change) : Math.max(0, level - change);
        float height = level * level * (3 - 2 * level);
        double t = now / 1000.0;
        paint.setStrokeWidth(step * 0.6f);
        for (int i = 0; i < BARS; i++) {
            double wave = height * Math.abs(Math.sin(t * (4 + i * 7 % 11 * 0.5) + i * 5));
            float half = (float) (0.04 + 0.04 * height + 0.92 * wave) * (middle - step);
            canvas.drawLine(left + i * step, middle - half, left + i * step, middle + half, paint);
        }
        if (playing || level > 0) postInvalidateOnAnimation();
    }
}
