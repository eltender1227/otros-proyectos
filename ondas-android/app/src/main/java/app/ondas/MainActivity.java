package app.ondas;

import android.Manifest;
import android.app.Activity;
import android.content.ContentUris;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.database.Cursor;
import android.net.Uri;
import android.os.Build;
import android.graphics.Color;
import android.graphics.drawable.ColorDrawable;
import android.os.Handler;
import android.os.Looper;
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup;
import android.view.inputmethod.EditorInfo;
import android.view.inputmethod.InputMethodManager;
import android.text.Editable;
import android.text.InputType;
import android.text.TextWatcher;
import android.widget.EditText;
import android.widget.BaseAdapter;
import android.widget.HorizontalScrollView;
import android.widget.Toast;
import android.os.Bundle;
import android.provider.MediaStore;
import android.widget.ListView;
import android.widget.Button;
import android.widget.ImageButton;
import android.widget.LinearLayout;
import android.widget.TextView;
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;

public class MainActivity extends Activity {
    private final List<Track> items = new ArrayList<>();
    private final Handler handler = new Handler(Looper.getMainLooper());
    private final List<Track> everything = new ArrayList<>(); // donde busca el buscador
    private boolean videos, playlist, searching;
    private EditText query;
    private ImageButton searchTab;
    private final List<Object> rows = new ArrayList<>(); // una letra, o las posiciones de una fila
    private int columns = 2;
    private String place = "";
    private ListView grid;
    private Letters letters;
    private TextView empty, nowTitle, nowArtist;
    private Button musicTab, videoTab, listTab;
    private ImageButton play;
    private LinearLayout mini;
    private Ui.Art nowArt;
    private Track shown;

    private final Runnable tick = new Runnable() {
        @Override public void run() {
            refreshMini();
            handler.postDelayed(this, 500);
        }
    };

    @Override protected void onCreate(Bundle state) {
        super.onCreate(state);
        LinearLayout root = Ui.column(this);

        LinearLayout header = new LinearLayout(this);
        header.setGravity(Gravity.CENTER_VERTICAL);
        TextView logo = Ui.bold(Ui.text(this, 20, Ui.ACCENT));
        logo.setText(R.string.app_name);
        Ui.withIcon(logo, R.drawable.ic_logo);
        logo.setPadding(0, 0, Ui.dp(this, 16), 0);
        musicTab = Ui.button(this, "Música", v -> { endSearch(); playlist = false; show(false); });
        videoTab = Ui.button(this, "Videos", v -> { endSearch(); playlist = false; show(true); });
        listTab = Ui.withIcon(Ui.button(this, "Playlist", v -> { endSearch(); playlist = true; show(false); }), R.drawable.ic_list);
        Ui.withIcon(musicTab, R.drawable.ic_note);
        Ui.withIcon(videoTab, R.drawable.ic_video);
        header.addView(musicTab);
        header.addView(videoTab);
        header.addView(listTab);
        // compartir hacia la tele solo tiene sentido desde el celular
        if (!Ui.tv(this)) header.addView(Ui.withIcon(Ui.button(this, "A la tele", v -> startActivity(new Intent(this, ShareActivity.class))), R.drawable.ic_phone));
        HorizontalScrollView tabs = new HorizontalScrollView(this);
        tabs.addView(header);
        LinearLayout top = new LinearLayout(this);
        top.setGravity(Gravity.CENTER_VERTICAL);
        top.addView(logo);
        // en el celular no cabe todo en una fila: las pestañas van debajo
        top.addView(Ui.tv(this) ? tabs : new View(this), new LinearLayout.LayoutParams(0, Ui.tv(this) ? -2 : 1, 1));
        // fuera de lo que se desliza, para que siempre estén a la vista
        searchTab = Ui.iconButton(this, R.drawable.ic_search, "Buscar", v -> { if (searching) stopSearch(); else startSearch(); });
        top.addView(searchTab);
        top.addView(Ui.iconButton(this, R.drawable.ic_settings, "Configuración",
                v -> startActivity(new Intent(this, SettingsActivity.class))));
        root.addView(top);
        if (!Ui.tv(this)) { tabs.setHorizontalScrollBarEnabled(false); root.addView(tabs); }

        query = new EditText(this);
        query.setHint("Canción, artista o video");
        query.setHintTextColor(Ui.DIM);
        query.setTextColor(Ui.TEXT);
        query.setTextSize(18);
        query.setSingleLine();
        query.setInputType(InputType.TYPE_CLASS_TEXT | InputType.TYPE_TEXT_FLAG_NO_SUGGESTIONS);
        query.setImeOptions(EditorInfo.IME_ACTION_SEARCH | EditorInfo.IME_FLAG_NO_EXTRACT_UI);
        query.setBackground(Ui.focusable(this, Ui.PANEL));
        query.setPadding(Ui.dp(this, 14), Ui.dp(this, 10), Ui.dp(this, 14), Ui.dp(this, 10));
        query.setVisibility(View.GONE);
        query.addTextChangedListener(new TextWatcher() {
            @Override public void beforeTextChanged(CharSequence s, int start, int count, int after) { }
            @Override public void onTextChanged(CharSequence s, int start, int before, int count) { }
            @Override public void afterTextChanged(Editable s) { if (searching) results(); }
        });
        query.setOnEditorActionListener((v, action, event) -> {
            keyboard(false);
            if (!items.isEmpty()) grid.requestFocus();
            return true;
        });
        LinearLayout.LayoutParams wide = new LinearLayout.LayoutParams(-1, -2);
        wide.topMargin = Ui.dp(this, 8);
        root.addView(query, wide);

        empty = Ui.text(this, 16, Ui.DIM);
        empty.setPadding(0, Ui.dp(this, 24), 0, 0);
        root.addView(empty);

        grid = new ListView(this);
        grid.setDivider(null);
        grid.setItemsCanFocus(true); // el foco va en cada carátula, no en la fila
        grid.setSelector(new ColorDrawable(Color.TRANSPARENT));
        grid.setPadding(0, Ui.dp(this, 12), 0, Ui.dp(this, 12));
        grid.setClipToPadding(false);
        grid.setVerticalScrollBarEnabled(false);
        LinearLayout middle = new LinearLayout(this);
        middle.addView(grid, new LinearLayout.LayoutParams(0, -1, 1));
        letters = new Letters(this, this::jump);
        LinearLayout.LayoutParams bar = new LinearLayout.LayoutParams(Ui.dp(this, 26), -1);
        bar.setMargins(Ui.dp(this, 6), Ui.dp(this, 8), 0, Ui.dp(this, 8));
        middle.addView(letters, bar);
        root.addView(middle, new LinearLayout.LayoutParams(-1, 0, 1));
        grid.addOnLayoutChangeListener((v, l, tp, r, b, ol, ot, or, ob) -> {
            int fit = Math.max(2, (r - l) / Ui.dp(this, Ui.tv(this) ? 170 : 150));
            if (r - l > 0 && fit != columns) { columns = fit; grid.post(this::arrange); }
        });

        mini = new LinearLayout(this);
        mini.setGravity(Gravity.CENTER_VERTICAL);
        mini.setBackground(Ui.box(this, Ui.PANEL, 0));
        int pad = Ui.dp(this, 8);
        mini.setPadding(pad, pad, pad, pad);
        LinearLayout song = new LinearLayout(this);
        song.setGravity(Gravity.CENTER_VERTICAL);
        song.setFocusable(true);
        song.setBackground(Ui.focusable(this, Color.TRANSPARENT));
        song.setOnClickListener(v -> startActivity(new Intent(this, NowPlayingActivity.class)));
        nowArt = new Ui.Art(this, 18);
        song.addView(nowArt, new LinearLayout.LayoutParams(Ui.dp(this, 48), Ui.dp(this, 48)));
        LinearLayout names = new LinearLayout(this);
        names.setOrientation(LinearLayout.VERTICAL);
        names.setPadding(Ui.dp(this, 10), 0, 0, 0);
        nowTitle = Ui.bold(new Ui.Sliding(this, 15, Ui.TEXT, -1));
        nowArtist = new Ui.Sliding(this, 13, Ui.DIM, -1);
        names.addView(nowTitle);
        names.addView(nowArtist);
        song.addView(names, new LinearLayout.LayoutParams(0, -2, 1));
        mini.addView(song, new LinearLayout.LayoutParams(0, -2, 1));
        mini.addView(Ui.iconButton(this, R.drawable.ic_prev, "Anterior", v -> { if (PlayerService.current != null) PlayerService.current.skip(-1); }));
        play = Ui.iconButton(this, R.drawable.ic_play, "Reproducir o pausar", v -> { if (PlayerService.current != null) PlayerService.current.toggle(); });
        mini.addView(play);
        mini.addView(Ui.iconButton(this, R.drawable.ic_next, "Siguiente", v -> { if (PlayerService.current != null) PlayerService.current.skip(1); }));
        root.addView(mini, new LinearLayout.LayoutParams(-1, -2));
        setContentView(root);

        List<String> missing = new ArrayList<>();
        if (Build.VERSION.SDK_INT >= 23) for (String p : permissions())
            if (checkSelfPermission(p) != PackageManager.PERMISSION_GRANTED) missing.add(p);
        if (!missing.isEmpty()) requestPermissions(missing.toArray(new String[0]), 1);
    }

    private String[] permissions() {
        return Build.VERSION.SDK_INT >= 33
                ? new String[] {Manifest.permission.READ_MEDIA_AUDIO, Manifest.permission.READ_MEDIA_VIDEO,
                        Manifest.permission.POST_NOTIFICATIONS}
                : new String[] {Manifest.permission.READ_EXTERNAL_STORAGE};
    }

    @Override public void onRequestPermissionsResult(int code, String[] p, int[] results) { show(videos); }

    @Override protected void onResume() {
        super.onResume();
        show(videos);
        tick.run();
    }

    @Override protected void onPause() {
        super.onPause();
        handler.removeCallbacks(tick);
    }

    private void refreshMini() {
        Track t = PlayerService.track();
        PlayerService s = PlayerService.current;
        mini.setVisibility(s == null || t == null ? View.GONE : View.VISIBLE);
        if (s == null || t == null) return;
        play.setImageResource(s.isPlaying() ? R.drawable.ic_pause : R.drawable.ic_play);
        if (t == shown) return;
        shown = t;
        nowArt.show(t);
        nowTitle.setText(t.title);
        nowArtist.setText(t.artist);
        nowArtist.setVisibility(t.artist.isEmpty() ? View.GONE : View.VISIBLE);
    }

    private void show(boolean wantVideos) {
        videos = wantVideos;
        if (searching) {
            everything.clear();
            everything.addAll(load(false));
            everything.addAll(load(true));
            results();
            return;
        }
        List<Track> found = load(videos);
        if (playlist) {
            List<Track> mine = new ArrayList<>();
            for (String uri : Playlist.songs(this))
                for (Track t : found) if (t.uri.toString().equals(uri)) mine.add(t);
            found = mine;
        }
        display(found);
    }

    private void results() { display(Search.find(everything, query.getText().toString())); }

    private void startSearch() {
        searching = true;
        query.setVisibility(View.VISIBLE);
        show(videos);
        query.requestFocus();
        query.selectAll();
        keyboard(true);
    }

    private void endSearch() {
        searching = false;
        query.setVisibility(View.GONE);
        keyboard(false);
    }

    private void stopSearch() {
        endSearch();
        show(videos);
        searchTab.requestFocus();
    }

    private void keyboard(boolean yes) {
        InputMethodManager m = (InputMethodManager) getSystemService(INPUT_METHOD_SERVICE);
        if (yes) query.post(() -> m.showSoftInput(query, 0)); else m.hideSoftInputFromWindow(query.getWindowToken(), 0);
    }

    @Override public void onBackPressed() {
        if (searching) stopSearch(); else super.onBackPressed();
    }

    private List<Track> load(boolean videos) {
        List<Track> found = new ArrayList<>();
        Uri base = videos ? MediaStore.Video.Media.EXTERNAL_CONTENT_URI : MediaStore.Audio.Media.EXTERNAL_CONTENT_URI;
        String[] cols = videos ? new String[] {"_id", "title", "_data"} : new String[] {"_id", "title", "_data", "artist"};
        try (Cursor c = getContentResolver().query(base, cols, videos ? null : "is_music != 0", null,
                "title COLLATE NOCASE")) {
            while (c != null && c.moveToNext())
                found.add(new Track(ContentUris.withAppendedId(base, c.getLong(0)), c.getString(1) == null ? "" : c.getString(1),
                        videos ? null : c.getString(3), c.getString(2), videos));
        } catch (SecurityException e) {
            found.clear();
        }
        Collections.sort(found, Letters.order());
        return found;
    }

    void display(List<Track> found) {
        items.clear();
        items.addAll(found);
        musicTab.setBackground(Ui.focusable(this, searching || videos || playlist ? Color.TRANSPARENT : Ui.PANEL));
        videoTab.setBackground(Ui.focusable(this, videos && !searching ? Ui.PANEL : Color.TRANSPARENT));
        listTab.setBackground(Ui.focusable(this, playlist && !searching ? Ui.PANEL : Color.TRANSPARENT));
        searchTab.setBackground(Ui.focusable(this, searching ? Ui.PANEL : Color.TRANSPARENT));
        String typed = query.getText().toString().trim();
        empty.setText(!items.isEmpty() ? "" : searching
                ? typed.isEmpty() ? "Escribe para buscar en tu música y tus videos." : "No encontré «" + typed + "»."
                : playlist
                ? "Tu playlist está vacía. Mantén presionada una canción para añadirla."
                : "No hay " + (videos ? "videos" : "música") + " o falta el permiso para leer archivos.");
        empty.setVisibility(items.isEmpty() ? View.VISIBLE : View.GONE);
        arrange();
    }

    /** Reparte las canciones en filas; en Música y Videos, cada letra empieza con su título. */
    private void arrange() {
        boolean grouped = !searching && !playlist;
        letters.setVisibility(grouped && !items.isEmpty() ? View.VISIBLE : View.GONE);
        letters.show(items);
        rows.clear();
        char last = 0;
        List<Integer> row = null;
        for (int i = 0; i < items.size(); i++) {
            char c = grouped ? items.get(i).letter : 0;
            if (grouped && c != last) { rows.add(c); row = null; last = c; }
            if (row == null || row.size() == columns) rows.add(row = new ArrayList<>());
            row.add(i);
        }
        // al volver de una canción, la lista sigue donde estaba
        String where = searching ? "buscar " + query.getText() : videos + " " + playlist;
        int at = where.equals(place) ? grid.getFirstVisiblePosition() : 0;
        int top = where.equals(place) && grid.getChildCount() > 0 ? grid.getChildAt(0).getTop() - grid.getPaddingTop() : 0;
        place = where;
        grid.setAdapter(new Rows());
        scrollTo(at, top);
    }

    private void jump(char letter) {
        int at = rows.indexOf(letter);
        if (at >= 0) scrollTo(at, 0);
    }

    /** Una lista solo coloca filas elegibles: para dejar arriba una letra, coloca la fila siguiente más abajo. */
    private void scrollTo(int at, int top) {
        if (at < rows.size() && rows.get(at) instanceof Character) {
            View title = grid.getAdapter().getView(at, null, grid);
            title.measure(0, 0);
            top += title.getMeasuredHeight();
            at++;
        }
        grid.setSelectionFromTop(at, top);
    }

    private final class Rows extends BaseAdapter {
        @Override public int getCount() { return rows.size(); }
        @Override public Object getItem(int i) { return rows.get(i); }
        @Override public long getItemId(int i) { return i; }
        @Override public int getViewTypeCount() { return 2; }
        @Override public int getItemViewType(int i) { return rows.get(i) instanceof Character ? 0 : 1; }
        @Override public boolean areAllItemsEnabled() { return false; }
        @Override public boolean isEnabled(int i) { return getItemViewType(i) == 1; }

        @Override public View getView(int at, View old, ViewGroup parent) {
            MainActivity a = MainActivity.this;
            if (getItemViewType(at) == 0) {
                TextView title = old != null ? (TextView) old : Ui.bold(Ui.text(a, 20, Ui.ACCENT));
                title.setPadding(Ui.dp(a, 8), Ui.dp(a, 8), 0, Ui.dp(a, 2));
                title.setText(String.valueOf(rows.get(at)));
                return title;
            }
            LinearLayout line = (LinearLayout) old;
            if (line == null) line = new LinearLayout(a);
            while (line.getChildCount() < columns) line.addView(card(), new LinearLayout.LayoutParams(0, -2, 1));
            List<?> row = (List<?>) rows.get(at);
            for (int i = 0; i < columns; i++) {
                LinearLayout card = (LinearLayout) line.getChildAt(i);
                card.setVisibility(i < row.size() ? View.VISIBLE : View.INVISIBLE);
                if (i >= row.size()) continue;
                int position = (Integer) row.get(i);
                Track t = items.get(position);
                ((Ui.Art) card.getChildAt(0)).show(t);
                ((TextView) card.getChildAt(1)).setText(t.title);
                ((TextView) card.getChildAt(2)).setText(t.video ? "Video" : t.artist.isEmpty() ? "Artista desconocido" : t.artist);
                card.setOnClickListener(v -> open(position));
                card.setOnLongClickListener(v -> favorite(t));
            }
            return line;
        }

        private LinearLayout card() {
            MainActivity a = MainActivity.this;
            LinearLayout card = new LinearLayout(a);
            card.setOrientation(LinearLayout.VERTICAL);
            int p = Ui.dp(a, 8);
            card.setPadding(p, p, p, p);
            card.setFocusable(true);
            card.setBackground(Ui.focusable(a, Color.TRANSPARENT));
            card.addView(new Ui.Art(a, 40), new LinearLayout.LayoutParams(-1, -2));
            // en la tele se desliza solo la elegida; en el celular, donde no hay elegida, unas pocas vueltas
            Ui.Sliding title = new Ui.Sliding(a, 15, Ui.TEXT, Ui.tv(a) ? -1 : 3), artist = new Ui.Sliding(a, 13, Ui.DIM, Ui.tv(a) ? -1 : 3);
            card.addView(Ui.bold(title));
            card.addView(artist);
            if (Ui.tv(a)) {
                title.slide(false);
                artist.slide(false);
                card.setOnFocusChangeListener((v, yes) -> { title.slide(yes); artist.slide(yes); });
            }
            return card;
        }
    }

    private boolean favorite(Track t) {
        if (t.video) return false;
        boolean added = Playlist.toggle(this, t);
        Toast.makeText(this, added ? "Añadida a la playlist" : "Quitada de la playlist", Toast.LENGTH_SHORT).show();
        if (playlist && !searching) show(false);
        return true;
    }

    private void open(int position) {
        Track chosen = items.get(position);
        keyboard(false);
        if (chosen.video) {
            if (PlayerService.current != null) PlayerService.current.pause();
            startActivity(new Intent(this, VideoActivity.class).setData(chosen.uri));
            return;
        }
        // la búsqueda mezcla canciones y videos: a la cola solo van las canciones
        List<Track> songs = new ArrayList<>();
        for (Track t : items) if (!t.video) songs.add(t);
        PlayerService.queue = songs;
        PlayerService.index = songs.indexOf(chosen);
        Intent service = new Intent(this, PlayerService.class);
        if (Build.VERSION.SDK_INT >= 26) startForegroundService(service); else startService(service);
        startActivity(new Intent(this, NowPlayingActivity.class));
    }
}
