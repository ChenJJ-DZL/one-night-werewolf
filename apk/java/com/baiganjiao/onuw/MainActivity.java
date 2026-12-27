package com.baiganjiao.onuw;

import android.app.Activity;
import android.media.AudioManager;
import android.os.Build;
import android.os.Bundle;
import android.view.KeyEvent;
import android.view.ViewGroup;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;

import java.io.IOException;
import java.io.InputStream;
import java.util.HashMap;
import java.util.Map;

/**
 * 一夜狼 · 月蚀议会 —— 原生壳
 * 作者：拜甘教 · 大长老（Baigan Dazhanglao）
 *
 * 所有页面资源打包在 assets/，通过 https://app.local 这个伪域名 + 请求拦截提供，
 * 好处是 WebView 认为自己是安全上下文（AudioContext / 音频 / 本地存储都正常），
 * 同时全程不出网、不加载任何远程代码。
 */
public class MainActivity extends Activity {

    private static final String HOST = "app.local";
    private static final int BG = 0xFF08050E;

    private WebView web;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);

        setVolumeControlStream(AudioManager.STREAM_MUSIC);
        if (Build.VERSION.SDK_INT >= 21) {
            getWindow().setStatusBarColor(BG);
            getWindow().setNavigationBarColor(BG);
        }

        web = new WebView(this);
        web.setBackgroundColor(BG);

        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setAllowFileAccess(false);
        s.setAllowContentAccess(false);
        s.setMediaPlaybackRequiresUserGesture(false);
        s.setSupportZoom(false);
        s.setBuiltInZoomControls(false);
        s.setDisplayZoomControls(false);
        s.setUseWideViewPort(false);
        s.setLoadWithOverviewMode(false);
        s.setCacheMode(WebSettings.LOAD_NO_CACHE);
        s.setTextZoom(100);

        web.setWebViewClient(new WebViewClient() {
            @Override
            public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest req) {
                return serve(req.getUrl().getPath());
            }

            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest req) {
                // 只允许内部伪域名，外部链接一律不跳（应用内没有外链）
                return !HOST.equals(req.getUrl().getHost());
            }
        });

        setContentView(web, new ViewGroup.LayoutParams(-1, -1));
        web.loadUrl("https://" + HOST + "/index.html");
    }

    /** 把 https://app.local/xxx 映射到 assets/xxx */
    private WebResourceResponse serve(String path) {
        String rel = (path == null || "/".equals(path)) ? "index.html" : path;
        if (rel.startsWith("/")) rel = rel.substring(1);
        int q = rel.indexOf('?');
        if (q >= 0) rel = rel.substring(0, q);
        try {
            InputStream is = getAssets().open(rel);
            Map<String, String> h = new HashMap<String, String>();
            h.put("Cache-Control", "no-store");
            return new WebResourceResponse(mime(rel), "utf-8", 200, "OK", h, is);
        } catch (IOException e) {
            return new WebResourceResponse("text/plain", "utf-8", 404, "Not Found", null, null);
        }
    }

    private static String mime(String p) {
        String s = p.toLowerCase();
        if (s.endsWith(".html") || s.endsWith(".htm")) return "text/html";
        if (s.endsWith(".css")) return "text/css";
        if (s.endsWith(".js")) return "application/javascript";
        if (s.endsWith(".json") || s.endsWith(".webmanifest")) return "application/json";
        if (s.endsWith(".mp3")) return "audio/mpeg";
        if (s.endsWith(".png")) return "image/png";
        if (s.endsWith(".jpg") || s.endsWith(".jpeg")) return "image/jpeg";
        if (s.endsWith(".svg")) return "image/svg+xml";
        if (s.endsWith(".woff")) return "font/woff";
        if (s.endsWith(".woff2")) return "font/woff2";
        return "application/octet-stream";
    }

    @Override
    public boolean onKeyDown(int code, KeyEvent e) {
        if (code == KeyEvent.KEYCODE_BACK) {
            finish();          // 单页应用，直接把应用退回桌面
            return true;
        }
        return super.onKeyDown(code, e);
    }

    /* 省电：退到后台/锁屏时暂停 WebView 渲染与全部 JS 定时器 */
    @Override
    protected void onStop() {
        super.onStop();
        if (web != null) {
            web.onPause();
            web.pauseTimers();
        }
    }

    @Override
    protected void onStart() {
        super.onStart();
        if (web != null) {
            web.resumeTimers();
            web.onResume();
        }
    }

    @Override
    protected void onPause() {
        super.onPause();
        if (web != null) web.onPause();
    }

    @Override
    protected void onResume() {
        super.onResume();
        if (web != null) web.onResume();
    }

    @Override
    protected void onDestroy() {
        if (web != null) {
            web.loadUrl("about:blank");
            web.destroy();
            web = null;
        }
        super.onDestroy();
    }
}
