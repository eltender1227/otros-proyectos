package app.ondas;

import android.content.Context;
import android.graphics.Color;
import android.view.View;
import android.widget.Button;
import android.widget.LinearLayout;
import android.widget.TextView;

/** Piezas de la pantalla, con los colores del prototipo. */
final class Ui {
    static final int BG = Color.parseColor("#0D0F14");
    static final int TEXT = Color.parseColor("#F2F1EC");
    static final int DIM = Color.parseColor("#8D93A3");
    static final int ACCENT = Color.parseColor("#FFB547");

    static LinearLayout column(Context c) {
        LinearLayout l = new LinearLayout(c);
        l.setOrientation(LinearLayout.VERTICAL);
        l.setBackgroundColor(BG);
        // margen amplio para que los televisores no recorten los bordes
        int p = (int) (24 * c.getResources().getDisplayMetrics().density);
        l.setPadding(p, p, p, p);
        return l;
    }

    static TextView text(Context c, int sp, int color) {
        TextView t = new TextView(c);
        t.setTextSize(sp);
        t.setTextColor(color);
        return t;
    }

    static Button button(Context c, String label, View.OnClickListener click) {
        Button b = new Button(c);
        b.setText(label);
        b.setAllCaps(false);
        b.setOnClickListener(click);
        return b;
    }
}
