package app.ondas;

import android.app.Activity;
import android.content.res.ColorStateList;
import android.os.Bundle;
import android.view.Gravity;
import android.widget.Button;
import android.widget.HorizontalScrollView;
import android.widget.LinearLayout;
import android.widget.ScrollView;
import android.widget.SeekBar;
import android.widget.TextView;
import java.util.Arrays;

/** Ajustes listos y una barra por banda. Lo que se mueve se oye al momento. */
public class EqualizerActivity extends Activity {
    private final Button[] presets = new Button[Eq.PRESETS.length];
    private final SeekBar[] bars = new SeekBar[Eq.HZ.length];
    private final TextView[] values = new TextView[Eq.HZ.length];
    private Button power, wide;
    private TextView note;

    @Override protected void onCreate(Bundle state) {
        super.onCreate(state);
        LinearLayout root = Ui.column(this);
        LinearLayout top = new LinearLayout(this);
        top.setGravity(Gravity.CENTER_VERTICAL);
        TextView name = Ui.withIcon(Ui.bold(Ui.text(this, 20, Ui.ACCENT)), R.drawable.ic_eq);
        name.setText("Ecualizador");
        top.addView(name, new LinearLayout.LayoutParams(0, -2, 1));
        power = Ui.button(this, "", v -> change(!Eq.on(this), Eq.gains(this)));
        top.addView(power);
        root.addView(top);
        note = Ui.text(this, 15, Ui.DIM);
        note.setPadding(0, Ui.dp(this, 8), 0, Ui.dp(this, 12));
        root.addView(note);

        LinearLayout row = new LinearLayout(this);
        for (int i = 0; i < presets.length; i++) {
            int[] gains = Eq.VALUES[i];
            presets[i] = Ui.button(this, Eq.PRESETS[i], v -> change(true, gains));
            LinearLayout.LayoutParams p = new LinearLayout.LayoutParams(-2, -2);
            p.rightMargin = Ui.dp(this, 6);
            row.addView(presets[i], p);
        }
        HorizontalScrollView slide = new HorizontalScrollView(this);
        slide.setHorizontalScrollBarEnabled(false);
        slide.addView(row);
        root.addView(slide);

        LinearLayout box = new LinearLayout(this);
        box.setOrientation(LinearLayout.VERTICAL);
        for (int i = 0; i < bars.length; i++) {
            int band = i;
            LinearLayout line = new LinearLayout(this);
            line.setGravity(Gravity.CENTER_VERTICAL);
            line.setPadding(0, Ui.dp(this, 10), 0, Ui.dp(this, 10));
            TextView hz = Ui.text(this, 15, Ui.TEXT);
            hz.setText(Eq.NAMES[i]);
            line.addView(hz, new LinearLayout.LayoutParams(Ui.dp(this, 64), -2));
            SeekBar bar = bars[i] = new SeekBar(this);
            bar.setMax(2 * Eq.MAX);
            bar.setKeyProgressIncrement(1);
            bar.setContentDescription(Eq.NAMES[i]);
            bar.setBackground(Ui.focusable(this, 0));
            bar.setOnSeekBarChangeListener(new SeekBar.OnSeekBarChangeListener() {
                @Override public void onProgressChanged(SeekBar b, int at, boolean fromUser) {
                    if (!fromUser) return;
                    int[] gains = Eq.gains(EqualizerActivity.this);
                    gains[band] = at - Eq.MAX;
                    change(true, gains);
                }
                @Override public void onStartTrackingTouch(SeekBar b) { }
                @Override public void onStopTrackingTouch(SeekBar b) { }
            });
            line.addView(bar, new LinearLayout.LayoutParams(0, Ui.dp(this, 48), 1));
            values[i] = Ui.text(this, 15, Ui.ACCENT);
            values[i].setGravity(Gravity.END);
            line.addView(values[i], new LinearLayout.LayoutParams(Ui.dp(this, 60), -2));
            box.addView(line);
        }
        wide = Ui.button(this, "", v -> { Eq.setWide(this, !Eq.wide(this)); show(); });
        LinearLayout.LayoutParams own = new LinearLayout.LayoutParams(-2, -2);
        own.topMargin = Ui.dp(this, 8);
        box.addView(wide, own);
        ScrollView scroll = new ScrollView(this);
        scroll.addView(box);
        LinearLayout.LayoutParams rest = new LinearLayout.LayoutParams(-1, 0, 1);
        rest.topMargin = Ui.dp(this, 12);
        root.addView(scroll, rest);
        setContentView(root);
        show();
        power.requestFocus();
    }

    private void change(boolean on, int[] gains) {
        Eq.set(this, on, gains);
        show();
    }

    private void show() {
        boolean on = Eq.on(this);
        int[] gains = Eq.gains(this);
        power.setText(on ? "Apagar" : "Encender");
        power.setBackground(Ui.focusable(this, Ui.PANEL));
        wide.setText("Doblylibitini Atisimosos: " + (Eq.wide(this) ? "sí" : "no"));
        wide.setTextColor(Eq.wide(this) ? Ui.ACCENT : Ui.TEXT);
        wide.setBackground(Ui.focusable(this, Ui.PANEL));
        note.setText(Eq.wide(this) && Eq.wideFailed ? "Este equipo no permite el Doblylibitini Atisimosos."
                : on && Eq.failed ? "Este equipo no permite ecualizar el sonido." : "Vale para toda la música y los videos.");
        for (int i = 0; i < presets.length; i++) {
            boolean chosen = on && Arrays.equals(gains, Eq.VALUES[i]);
            presets[i].setTextColor(chosen ? Ui.ACCENT : Ui.TEXT);
            presets[i].setBackground(Ui.focusable(this, Ui.PANEL));
        }
        for (int i = 0; i < bars.length; i++) {
            ColorStateList color = ColorStateList.valueOf(on ? Ui.ACCENT : Ui.DIM);
            bars[i].setProgressTintList(color);
            bars[i].setThumbTintList(color);
            bars[i].setProgress(gains[i] + Eq.MAX);
            values[i].setText((gains[i] > 0 ? "+" : "") + gains[i] + " dB");
        }
    }
}
