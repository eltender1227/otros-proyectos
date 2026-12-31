package app.ondas;

import android.content.Context;
import android.graphics.Canvas;
import android.graphics.Paint;
import android.graphics.Rect;
import android.view.KeyEvent;
import android.view.MotionEvent;
import android.view.View;
import java.text.Collator;
import java.text.Normalizer;
import java.util.Comparator;
import java.util.List;
import java.util.Locale;

/** Barra A-Z: se toca o se arrastra el dedo; con el control remoto, arriba y abajo cambian de letra. */
final class Letters extends View {
    static final String ABC = "#ABCDEFGHIJKLMNÑOPQRSTUVWXYZ";

    interface Jump { void to(char letter); }

    /** «¿Quién?» va en la Q, «Él» en la E y lo que no empieza por letra en #. */
    static char of(String title) {
        String s = Normalizer.normalize(title, Normalizer.Form.NFC).replaceFirst("^[\\s¿¡\"'«“‘(\\[.\\-_]+", "");
        if (s.isEmpty()) return '#';
        if (s.charAt(0) == 'ñ' || s.charAt(0) == 'Ñ') return 'Ñ';
        String c = Search.plain(s.substring(0, 1)).toUpperCase(Locale.ROOT);
        return !c.isEmpty() && ABC.indexOf(c.charAt(0)) >= 0 ? c.charAt(0) : '#';
    }

    static Comparator<Track> order() {
        Collator spanish = Collator.getInstance(new Locale("es"));
        return (a, b) -> {
            int by = ABC.indexOf(a.letter) - ABC.indexOf(b.letter);
            return by != 0 ? by : spanish.compare(a.title, b.title);
        };
    }

    private final Paint paint = new Paint(Paint.ANTI_ALIAS_FLAG);
    private final Jump jump;
    private String present = "";
    private int at = -1;

    Letters(Context c, Jump jump) {
        super(c);
        this.jump = jump;
        setFocusable(true);
        setContentDescription("Ir a una letra");
        setBackground(Ui.focusable(c, Ui.PANEL));
        paint.setTextAlign(Paint.Align.CENTER);
    }

    void show(List<Track> tracks) {
        StringBuilder s = new StringBuilder();
        for (Track t : tracks) if (s.indexOf(String.valueOf(t.letter)) < 0) s.append(t.letter);
        present = s.toString();
        at = -1;
        invalidate();
    }

    @Override protected void onDraw(Canvas canvas) {
        float pad = Ui.dp(getContext(), 6), row = (getHeight() - 2 * pad) / ABC.length();
        paint.setTextSize(Math.min(row * .85f, Ui.dp(getContext(), 14)));
        for (int i = 0; i < ABC.length(); i++) {
            boolean has = present.indexOf(ABC.charAt(i)) >= 0;
            paint.setColor(i == at ? Ui.ACCENT : has ? Ui.TEXT : 0xFF4A5060);
            canvas.drawText(ABC, i, i + 1, getWidth() / 2f, pad + row * (i + .5f) - (paint.ascent() + paint.descent()) / 2, paint);
        }
    }

    private void go(int i) {
        if (i == at) return;
        at = i;
        invalidate();
        jump.to(ABC.charAt(i));
    }

    @Override public boolean onTouchEvent(MotionEvent e) {
        int what = e.getActionMasked();
        if (what != MotionEvent.ACTION_DOWN && what != MotionEvent.ACTION_MOVE) return true;
        getParent().requestDisallowInterceptTouchEvent(true);
        int pad = Ui.dp(getContext(), 6);
        int i = (int) ((e.getY() - pad) * ABC.length() / Math.max(1, getHeight() - 2 * pad));
        i = Math.max(0, Math.min(ABC.length() - 1, i));
        // sobre una letra sin nada, vale la más cercana que sí tenga
        for (int d = 0; d < ABC.length(); d++) {
            if (i - d >= 0 && present.indexOf(ABC.charAt(i - d)) >= 0) { go(i - d); break; }
            if (i + d < ABC.length() && present.indexOf(ABC.charAt(i + d)) >= 0) { go(i + d); break; }
        }
        return true;
    }

    @Override public boolean onKeyDown(int code, KeyEvent e) {
        int step = code == KeyEvent.KEYCODE_DPAD_DOWN ? 1 : code == KeyEvent.KEYCODE_DPAD_UP ? -1 : 0;
        if (step == 0) return super.onKeyDown(code, e);
        for (int i = at + step; i >= 0 && i < ABC.length(); i += step)
            if (present.indexOf(ABC.charAt(i)) >= 0) { go(i); return true; }
        return super.onKeyDown(code, e); // en los extremos, se sale de la barra
    }

    @Override protected void onFocusChanged(boolean yes, int direction, Rect from) {
        super.onFocusChanged(yes, direction, from);
        if (!yes) { at = -1; invalidate(); }
    }
}
