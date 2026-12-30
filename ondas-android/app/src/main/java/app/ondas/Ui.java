package app.ondas;

import android.content.Context;
import android.graphics.Color;
import android.graphics.Typeface;
import android.graphics.drawable.Drawable;
import android.graphics.drawable.GradientDrawable;
import android.graphics.drawable.StateListDrawable;
import android.text.TextUtils;
import android.view.View;
import android.widget.Button;
import android.widget.FrameLayout;
import android.widget.ImageView;
import android.widget.LinearLayout;
import android.widget.TextView;

/** Piezas de la pantalla, con el aspecto del prototipo. */
final class Ui {
    static final int BG = Color.parseColor("#0D0F14");
    static final int PANEL = Color.parseColor("#171A22");
    static final int TEXT = Color.parseColor("#F2F1EC");
    static final int DIM = Color.parseColor("#8D93A3");
    static final int ACCENT = Color.parseColor("#FFB547");

    static int dp(Context c, int v) {
        return Math.round(v * c.getResources().getDisplayMetrics().density);
    }

    static LinearLayout column(Context c) {
        LinearLayout l = new LinearLayout(c);
        l.setOrientation(LinearLayout.VERTICAL);
        l.setBackgroundColor(BG);
        // margen para que los televisores no recorten los bordes
        int p = dp(c, 20);
        l.setPadding(p, p, p, p);
        return l;
    }

    static TextView text(Context c, int sp, int color) {
        TextView t = new TextView(c);
        t.setTextSize(sp);
        t.setTextColor(color);
        return t;
    }

    static TextView oneLine(Context c, int sp, int color) {
        TextView t = text(c, sp, color);
        t.setSingleLine();
        t.setEllipsize(TextUtils.TruncateAt.END);
        return t;
    }

    static TextView bold(TextView t) {
        t.setTypeface(Typeface.DEFAULT_BOLD);
        return t;
    }

    static GradientDrawable box(Context c, int color, int ring) {
        GradientDrawable d = new GradientDrawable();
        d.setColor(color);
        d.setCornerRadius(dp(c, 12));
        if (ring != 0) d.setStroke(dp(c, 3), ring);
        return d;
    }

    /** Fondo con borde ámbar al enfocar: así se ve dónde se está con el control del televisor. */
    static Drawable focusable(Context c, int color) {
        StateListDrawable s = new StateListDrawable();
        s.addState(new int[] {android.R.attr.state_focused}, box(c, color, ACCENT));
        s.addState(new int[] {android.R.attr.state_pressed}, box(c, color, ACCENT));
        s.addState(new int[0], box(c, color, 0));
        return s;
    }

    static Button button(Context c, String label, View.OnClickListener click) {
        Button b = new Button(c);
        b.setText(label);
        b.setAllCaps(false);
        b.setTextSize(18);
        b.setTextColor(TEXT);
        b.setBackground(focusable(c, Color.TRANSPARENT));
        b.setStateListAnimator(null);
        b.setMinWidth(dp(c, 56));
        b.setMinimumWidth(dp(c, 56));
        b.setPadding(dp(c, 14), 0, dp(c, 14), 0);
        b.setOnClickListener(click);
        return b;
    }

    /** Carátula cuadrada: color propio según el título, con la imagen encima si la canción trae una. */
    static final class Art extends FrameLayout {
        private final TextView icon;
        final ImageView image;

        Art(Context c, int iconSp) {
            super(c);
            icon = text(c, iconSp, TEXT);
            icon.setGravity(android.view.Gravity.CENTER);
            image = new ImageView(c);
            image.setScaleType(ImageView.ScaleType.CENTER_CROP);
            addView(icon, new LayoutParams(-1, -1));
            addView(image, new LayoutParams(-1, -1));
            setClipToOutline(true);
        }

        void show(Track t) {
            float hue = Math.abs(t.title.hashCode() % 360);
            GradientDrawable g = new GradientDrawable(GradientDrawable.Orientation.TL_BR, new int[] {
                    Color.HSVToColor(new float[] {hue, 0.65f, 0.80f}),
                    Color.HSVToColor(new float[] {(hue + 60) % 360, 0.60f, 0.35f})});
            g.setCornerRadius(dp(getContext(), 12));
            setBackground(g);
            icon.setText(t.video ? "▶" : "♪");
            Covers.load(t, image);
        }

        @Override protected void onMeasure(int w, int h) {
            int side = MeasureSpec.getSize(w);
            if (MeasureSpec.getMode(h) != MeasureSpec.UNSPECIFIED) side = Math.min(side, MeasureSpec.getSize(h));
            int exact = MeasureSpec.makeMeasureSpec(side, MeasureSpec.EXACTLY);
            super.onMeasure(exact, exact);
        }
    }
}
