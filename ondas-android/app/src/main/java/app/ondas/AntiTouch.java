package app.ondas;

import android.app.Activity;
import android.content.Context;
import android.content.pm.ActivityInfo;
import android.graphics.Canvas;
import android.graphics.Color;
import android.graphics.Paint;
import android.graphics.drawable.Drawable;
import android.os.PowerManager;
import android.view.Gravity;
import android.view.HapticFeedbackConstants;
import android.view.MotionEvent;
import android.view.View;
import android.view.ViewGroup;
import android.widget.FrameLayout;
import android.widget.LinearLayout;
import android.widget.TextClock;
import android.widget.TextView;

/**
 * ANTI-TOUCH: para caminar con el celular en la bolsa. Una capa negra se queda con todos los toques y, si el celular
 * tiene sensor de proximidad, la pantalla se apaga al guardarlo. Se quita deslizando el candado hasta el final.
 */
final class AntiTouch extends FrameLayout {
    private final Activity activity;
    private final TextView title, artist;
    private final Slider slider;
    private final PowerManager.WakeLock pocket; // null si no hay sensor
    private int systemUi;

    AntiTouch(Activity a) {
        super(a);
        activity = a;
        setBackgroundColor(Color.BLACK);
        setClickable(true); // ningún toque pasa a lo de atrás
        setVisibility(GONE);

        LinearLayout box = new LinearLayout(a);
        box.setOrientation(LinearLayout.VERTICAL);
        box.setGravity(Gravity.CENTER_HORIZONTAL);
        TextClock clock = new TextClock(a);
        clock.setFormat12Hour("h:mm");
        clock.setTextSize(64);
        clock.setTextColor(Ui.TEXT);
        box.addView(clock, new LinearLayout.LayoutParams(-2, -2));
        title = Ui.bold(new Ui.Sliding(a, 20, Ui.TEXT, 3));
        title.setPadding(0, Ui.dp(a, 12), 0, 0);
        box.addView(title, new LinearLayout.LayoutParams(-2, -2));
        artist = new Ui.Sliding(a, 15, Ui.DIM, 3);
        box.addView(artist, new LinearLayout.LayoutParams(-2, -2));
        TextView name = Ui.bold(Ui.text(a, 15, Ui.ACCENT));
        name.setText("ANTI-TOUCH activado");
        name.setPadding(0, Ui.dp(a, 28), 0, Ui.dp(a, 12));
        box.addView(name, new LinearLayout.LayoutParams(-2, -2));
        slider = new Slider(a);
        box.addView(slider, new LinearLayout.LayoutParams(Ui.dp(a, 280), Ui.dp(a, 64)));
        addView(box, new LayoutParams(-1, -2, Gravity.CENTER));
        int side = Ui.dp(a, 24);
        setPadding(side, 0, side, 0);

        PowerManager power = (PowerManager) a.getSystemService(Context.POWER_SERVICE);
        pocket = power.isWakeLockLevelSupported(PowerManager.PROXIMITY_SCREEN_OFF_WAKE_LOCK)
                ? power.newWakeLock(PowerManager.PROXIMITY_SCREEN_OFF_WAKE_LOCK, "Sonara:antitouch") : null;
        if (pocket != null) pocket.setReferenceCounted(false);
    }

    boolean on() { return getVisibility() == VISIBLE; }

    void show(Track t) {
        if (t == null || t.title.contentEquals(title.getText()) && String.valueOf(t.artist).contentEquals(artist.getText())) return;
        title.setText(t.title);
        artist.setText(t.artist);
    }

    void lock() {
        if (on()) return;
        View decor = activity.getWindow().getDecorView();
        systemUi = decor.getSystemUiVisibility();
        decor.setSystemUiVisibility(systemUi | SYSTEM_UI_FLAG_FULLSCREEN | SYSTEM_UI_FLAG_HIDE_NAVIGATION | SYSTEM_UI_FLAG_IMMERSIVE_STICKY);
        // si girara, la pantalla se crearía de nuevo y se perdería el bloqueo
        activity.setRequestedOrientation(ActivityInfo.SCREEN_ORIENTATION_LOCKED);
        slider.reset();
        setVisibility(VISIBLE);
        behind(IMPORTANT_FOR_ACCESSIBILITY_NO_HIDE_DESCENDANTS);
        sensor(true);
    }

    void unlock() {
        if (!on()) return;
        sensor(false);
        setVisibility(GONE);
        behind(IMPORTANT_FOR_ACCESSIBILITY_AUTO);
        activity.getWindow().getDecorView().setSystemUiVisibility(systemUi);
        activity.setRequestedOrientation(ActivityInfo.SCREEN_ORIENTATION_UNSPECIFIED);
    }

    /** Solo mientras se ve la pantalla de Sonara: fuera de ella no debe apagar nada. */
    void sensor(boolean yes) {
        if (pocket == null) return;
        if (yes && on()) pocket.acquire();
        else if (pocket.isHeld()) pocket.release();
    }

    private void behind(int mode) {
        ViewGroup all = (ViewGroup) getParent();
        for (int i = 0; i < all.getChildCount(); i++) if (all.getChildAt(i) != this) all.getChildAt(i).setImportantForAccessibility(mode);
    }

    /** Hay que agarrar el candado y llevarlo hasta la derecha con un solo dedo; si se suelta antes, vuelve. */
    private final class Slider extends View {
        private final Paint paint = new Paint(Paint.ANTI_ALIAS_FLAG);
        private final Drawable icon = getContext().getDrawable(R.drawable.ic_lock).mutate();
        private float at, grabbed = -1; // recorrido del candado y dónde lo tomó el dedo

        Slider(Context c) {
            super(c);
            setContentDescription("Quitar ANTI-TOUCH");
            setClickable(true);
            paint.setTextSize(Ui.dp(c, 15));
            paint.setTextAlign(Paint.Align.CENTER);
        }

        void reset() { at = 0; grabbed = -1; invalidate(); }

        private float end() { return getWidth() - getHeight(); }

        @Override protected void onDraw(Canvas c) {
            float h = getHeight(), r = h / 2;
            paint.setColor(Ui.PANEL);
            c.drawRoundRect(0, 0, getWidth(), h, r, r, paint);
            paint.setColor(Ui.DIM);
            paint.setAlpha(Math.round(255 * (1 - Math.min(1, at / Math.max(1, end())))));
            c.drawText("Desliza para quitarlo", (getWidth() + h) / 2, r - (paint.ascent() + paint.descent()) / 2, paint);
            paint.setColor(Ui.ACCENT);
            c.drawCircle(at + r, r, r - Ui.dp(getContext(), 5), paint);
            int half = Ui.dp(getContext(), 13);
            icon.setTint(Ui.BG);
            icon.setBounds((int) (at + r) - half, (int) r - half, (int) (at + r) + half, (int) r + half);
            icon.draw(c);
        }

        @Override public boolean onTouchEvent(MotionEvent e) {
            switch (e.getActionMasked()) {
                case MotionEvent.ACTION_DOWN:
                    if (e.getX() <= getHeight()) grabbed = e.getX();
                    break;
                case MotionEvent.ACTION_MOVE:
                    if (grabbed < 0) break;
                    at = Math.max(0, Math.min(end(), e.getX() - grabbed));
                    invalidate();
                    break;
                case MotionEvent.ACTION_UP:
                    boolean done = grabbed >= 0 && at >= end() * 0.95f;
                    reset();
                    if (done) {
                        performHapticFeedback(HapticFeedbackConstants.LONG_PRESS);
                        unlock();
                    }
                    break;
                default: // otro dedo o gesto cancelado: es la bolsa, no la mano
                    reset();
            }
            return true;
        }

        /** Solo llega de los lectores de pantalla, que no pueden deslizar. */
        @Override public boolean performClick() {
            super.performClick();
            unlock();
            return true;
        }
    }
}
