package app.ondas;

import android.app.Activity;
import android.os.Bundle;
import android.view.Gravity;
import android.view.WindowManager;
import android.widget.Button;
import android.widget.FrameLayout;
import android.widget.LinearLayout;
import android.widget.MediaController;
import android.widget.VideoView;

public class VideoActivity extends Activity {
    private VideoView video;
    private int position;
    private boolean repeat;

    @Override protected void onCreate(Bundle state) {
        super.onCreate(state);
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON
                | WindowManager.LayoutParams.FLAG_FULLSCREEN);
        FrameLayout root = new FrameLayout(this);
        video = new VideoView(this);
        root.addView(video, new FrameLayout.LayoutParams(-1, -1, Gravity.CENTER));
        setContentView(root);
        MediaController controller = new MediaController(this);
        controller.setAnchorView(video);
        video.setMediaController(controller);
        LinearLayout extra = new LinearLayout(this);
        extra.addView(Ui.button(this, "−15", v -> video.seekTo(Math.max(0, video.getCurrentPosition() - 15000))));
        extra.addView(Ui.button(this, "+15", v -> video.seekTo(video.getCurrentPosition() + 15000)));
        Button again = Ui.button(this, "Repetir", null);
        again.setOnClickListener(v -> {
            repeat = !repeat;
            again.setText(repeat ? "Repetir ✓" : "Repetir");
        });
        extra.addView(again);
        root.addView(extra, new FrameLayout.LayoutParams(-2, -2, Gravity.TOP | Gravity.CENTER_HORIZONTAL));
        video.setOnCompletionListener(p -> { if (repeat) video.start(); });
        video.setVideoURI(getIntent().getData());
        video.requestFocus();
        video.start();
    }

    @Override protected void onPause() {
        super.onPause();
        position = video.getCurrentPosition();
        video.pause();
    }

    @Override protected void onResume() {
        super.onResume();
        if (position > 0) { video.seekTo(position); video.start(); }
    }
}
