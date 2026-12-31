package app.ondas;

import android.app.Activity;
import android.content.Context;
import android.graphics.Color;
import android.graphics.Typeface;
import android.graphics.drawable.Drawable;
import android.graphics.drawable.GradientDrawable;
import android.graphics.drawable.StateListDrawable;
import android.os.Build;
import android.text.TextUtils;
import android.view.View;
import android.view.Window;
import android.view.WindowManager;
import android.widget.Button;
import android.widget.FrameLayout;
import android.widget.ImageButton;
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

    /** ¿Es Sonara TV? */
    static boolean tv(Context c) { return c.getResources().getBoolean(R.bool.tv); }

    static int dp(Context c, int v) {
        return Math.round(v * c.getResources().getDisplayMetrics().density);
    }

    /** El fondo llega hasta los bordes (también tras la cámara) y el contenido respeta barras y recortes. */
    static void edgeToEdge(Activity a, View content) {
        Window w = a.getWindow();
        w.addFlags(WindowManager.LayoutParams.FLAG_DRAWS_SYSTEM_BAR_BACKGROUNDS);
        w.setStatusBarColor(Color.TRANSPARENT);
        w.setNavigationBarColor(Color.TRANSPARENT);
        if (Build.VERSION.SDK_INT >= 29) w.setNavigationBarContrastEnforced(false);
        if (Build.VERSION.SDK_INT >= 28) {
            WindowManager.LayoutParams p = w.getAttributes();
            p.layoutInDisplayCutoutMode = WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_SHORT_EDGES;
            w.setAttributes(p);
        }
        w.getDecorView().setSystemUiVisibility(View.SYSTEM_UI_FLAG_LAYOUT_STABLE
                | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION);
        int l = content.getPaddingLeft(), t = content.getPaddingTop(), r = content.getPaddingRight(), b = content.getPaddingBottom();
        content.setOnApplyWindowInsetsListener((v, in) -> {
            int left = in.getSystemWindowInsetLeft(), top = in.getSystemWindowInsetTop();
            int right = in.getSystemWindowInsetRight(), bottom = in.getSystemWindowInsetBottom();
            if (Build.VERSION.SDK_INT >= 28 && in.getDisplayCutout() != null) {
                left = Math.max(left, in.getDisplayCutout().getSafeInsetLeft());
                top = Math.max(top, in.getDisplayCutout().getSafeInsetTop());
                right = Math.max(right, in.getDisplayCutout().getSafeInsetRight());
                bottom = Math.max(bottom, in.getDisplayCutout().getSafeInsetBottom());
            }
            v.setPadding(l + left, t + top, r + right, b + bottom);
            return in;
        });
    }

    static LinearLayout column(Context c) {
        LinearLayout l = new LinearLayout(c);
        l.setOrientation(LinearLayout.VERTICAL);
        l.setBackgroundColor(BG);
        // en los televisores, más margen: algunos recortan los bordes
        int side = dp(c, tv(c) ? 48 : 20), top = dp(c, tv(c) ? 27 : 20);
        l.setPadding(side, top, side, top);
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

    /** Una línea que, si no cabe, se desliza para poder leerla entera. */
    static final class Sliding extends TextView {
        Sliding(Context c, int sp, int color, int times) {
            super(c);
            setTextSize(sp);
            setTextColor(color);
            setSingleLine();
            setEllipsize(TextUtils.TruncateAt.MARQUEE);
            setMarqueeRepeatLimit(times);
            slide(true);
        }
        void slide(boolean yes) { super.setSelected(yes); }
        /** Las listas marcan filas enteras: aquí solo decide slide(). */
        @Override public void setSelected(boolean yes) { }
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

    /** Botón solo con icono; la descripción la leen los lectores de pantalla. */
    static ImageButton iconButton(Context c, int res, String description, View.OnClickListener click) {
        ImageButton b = new ImageButton(c);
        b.setImageResource(res);
        b.setContentDescription(description);
        b.setBackground(focusable(c, Color.TRANSPARENT));
        b.setScaleType(ImageView.ScaleType.CENTER_INSIDE);
        b.setMinimumWidth(dp(c, 48));
        b.setMinimumHeight(dp(c, 48));
        b.setPadding(dp(c, 12), dp(c, 8), dp(c, 12), dp(c, 8));
        b.setOnClickListener(click);
        return b;
    }

    /** Icono a la izquierda del texto. */
    static <T extends TextView> T withIcon(T v, int res) {
        v.setCompoundDrawablesRelativeWithIntrinsicBounds(res, 0, 0, 0);
        v.setCompoundDrawablePadding(dp(v.getContext(), 6));
        return v;
    }

    /** Carátula cuadrada: color propio según el título, con la imagen encima si la canción trae una. */
    static final class Art extends FrameLayout {
        private final ImageView icon;
        final ImageView image;

        Art(Context c, int iconSp) {
            super(c);
            icon = new ImageView(c);
            icon.setScaleType(ImageView.ScaleType.FIT_CENTER);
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
            icon.setImageResource(t.video ? R.drawable.ic_play : R.drawable.ic_note);
            Covers.load(t, image);
        }

        @Override protected void onMeasure(int w, int h) {
            int side = MeasureSpec.getSize(w);
            if (MeasureSpec.getMode(h) != MeasureSpec.UNSPECIFIED) side = Math.min(side, MeasureSpec.getSize(h));
            int exact = MeasureSpec.makeMeasureSpec(side, MeasureSpec.EXACTLY);
            int margin = side * 3 / 10;
            icon.setPadding(margin, margin, margin, margin);
            super.onMeasure(exact, exact);
        }
    }
}
