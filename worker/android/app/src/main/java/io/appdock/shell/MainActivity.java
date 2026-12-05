package io.appdock.shell;

import android.app.Activity;
import android.app.AlertDialog;
import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.content.res.ColorStateList;
import android.graphics.Bitmap;
import android.graphics.Color;
import android.net.Uri;
import android.net.http.SslError;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.view.Gravity;
import android.view.MotionEvent;
import android.view.View;
import android.view.ViewGroup;
import android.webkit.*;
import android.widget.*;
import java.io.*;
import java.nio.charset.StandardCharsets;
import org.json.JSONObject;

public final class MainActivity extends Activity {
    private WebView web;
    private Uri home;
    private JSONObject options, theme;
    private FrameLayout content;
    private LinearLayout root, splash, error;
    private ProgressBar progress;
    private String retryUrl;
    private boolean failed;
    private float touchY;
    private final Handler handler = new Handler(Looper.getMainLooper());
    private int dp(float n) { return Math.round(n * getResources().getDisplayMetrics().density); }
    private int color(String key) { return Color.parseColor(theme.optString(key)); }
    private TextView text(String value, int size) {
        TextView v = new TextView(this);
        v.setText(value); v.setTextSize(size); v.setGravity(Gravity.CENTER);
        v.setTextColor(Color.rgb(40,34,46)); return v;
    }
    @Override public void onCreate(Bundle state) {
        super.onCreate(state);
        try (BufferedReader r = new BufferedReader(new InputStreamReader(getAssets().open("app.json"), StandardCharsets.UTF_8))) {
            StringBuilder json = new StringBuilder(); String line;
            while ((line = r.readLine()) != null) json.append(line);
            JSONObject config = new JSONObject(json.toString());
            home = Uri.parse(config.getString("websiteUrl"));
            options = config.getJSONObject("webView"); theme = config.getJSONObject("theme");
            if (!approved(home)) throw new IllegalArgumentException();
            display(config);
        } catch (Exception ignored) { setContentView(text("Application configuration unavailable.", 18)); }
    }
    private void display(JSONObject config) throws Exception {
        root = new LinearLayout(this); root.setOrientation(LinearLayout.VERTICAL);
        root.setBackgroundColor(color("background")); setContentView(root);
        View top = new View(this), bottom = new View(this);
        top.setBackgroundColor(color("statusBar")); bottom.setBackgroundColor(color("navigationBar"));
        root.addView(top, -1, 0);
        boolean full = options.getBoolean("fullScreen");
        int flags = View.SYSTEM_UI_FLAG_LAYOUT_STABLE | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION;
        if (full) flags |= View.SYSTEM_UI_FLAG_FULLSCREEN | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION | View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY;
        getWindow().getDecorView().setSystemUiVisibility(flags);
        getWindow().setStatusBarColor(Color.TRANSPARENT); getWindow().setNavigationBarColor(Color.TRANSPARENT);
        if ("toolbar".equals(options.optString("navigation"))) {
            LinearLayout bar = new LinearLayout(this); bar.setGravity(Gravity.CENTER_VERTICAL);
            bar.setBackgroundColor(color("primary"));
            Button back = new Button(this); back.setText("Back"); back.setOnClickListener(v -> navigateBack());
            TextView title = text(config.getString("name"),18); title.setTextColor(Color.WHITE);
            bar.addView(back); bar.addView(title); root.addView(bar,-1,dp(52));
        }
        content = new FrameLayout(this); root.addView(content,new LinearLayout.LayoutParams(-1,0,1));
        root.addView(bottom,-1,0);
        root.setOnApplyWindowInsetsListener((v,insets) -> {
            top.getLayoutParams().height = full ? 0 : insets.getSystemWindowInsetTop();
            bottom.getLayoutParams().height = full ? 0 : insets.getSystemWindowInsetBottom();
            root.setPadding(insets.getSystemWindowInsetLeft(),0,insets.getSystemWindowInsetRight(),0);
            top.requestLayout(); bottom.requestLayout(); return insets;
        });
        web = new WebView(this); web.setBackgroundColor(color("background")); content.addView(web);
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true); s.setDomStorageEnabled(true); s.setSafeBrowsingEnabled(true);
        s.setAllowFileAccess(false); s.setAllowContentAccess(false);
        s.setAllowFileAccessFromFileURLs(false); s.setAllowUniversalAccessFromFileURLs(false);
        s.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        s.setSupportMultipleWindows(false); s.setJavaScriptCanOpenWindowsAutomatically(false);
        s.setUseWideViewPort(true); s.setLoadWithOverviewMode(true);
        CookieManager.getInstance().setAcceptThirdPartyCookies(web,false);
        progress = new ProgressBar(this,null,android.R.attr.progressBarStyleHorizontal);
        progress.setProgressTintList(ColorStateList.valueOf(color("secondary")));
        progress.setVisibility(View.GONE); content.addView(progress,-1,dp(3));
        web.setWebChromeClient(new WebChromeClient(){
            @Override public void onProgressChanged(WebView view,int n){
                progress.setProgress(n); progress.setVisibility(!failed && n<100 && options.optBoolean("loadingIndicator") ? View.VISIBLE : View.GONE);
            }
        });
        web.setWebViewClient(new WebViewClient(){
            @Override public boolean shouldOverrideUrlLoading(WebView v,WebResourceRequest req){
                if(approved(req.getUrl()))return false;
                if(req.isForMainFrame() && req.hasGesture() && "https".equalsIgnoreCase(req.getUrl().getScheme())
                    && req.getUrl().getHost()!=null && req.getUrl().getUserInfo()==null && !"block".equals(options.optString("externalLinks"))) {
                    try { startActivity(new Intent(Intent.ACTION_VIEW,req.getUrl()).addCategory(Intent.CATEGORY_BROWSABLE)); }
                    catch(ActivityNotFoundException ignored){ Toast.makeText(MainActivity.this,"No browser available.",Toast.LENGTH_SHORT).show(); }
                }
                return true;
            }
            @Override public WebResourceResponse shouldInterceptRequest(WebView v, WebResourceRequest r) {
                if(r.isForMainFrame() && !approved(r.getUrl())) return new WebResourceResponse("text/plain","utf-8",403,"Blocked",null,new ByteArrayInputStream(new byte[0]));
                return null;
            }
            @Override public void onPageStarted(WebView v,String url,Bitmap icon){
                if(!approved(Uri.parse(url))){v.stopLoading();showError();return;}
                failed=false; retryUrl=url; if(error!=null)error.setVisibility(View.GONE);
            }
            @Override public void onReceivedError(WebView v,WebResourceRequest r,WebResourceError e){if(r.isForMainFrame())showError();}
            @Override public void onReceivedHttpError(WebView v,WebResourceRequest r,WebResourceResponse e){if(r.isForMainFrame())showError();}
            @Override public void onReceivedSslError(WebView v,SslErrorHandler h,SslError e){h.cancel();showError();}
        });
        if(options.optBoolean("pullToRefresh"))web.setOnTouchListener((v,e)->{
            if(e.getActionMasked()==MotionEvent.ACTION_DOWN) touchY=web.getScrollY()==0?e.getY():Float.NaN;
            if(e.getActionMasked()==MotionEvent.ACTION_UP && web.getScrollY()==0 && e.getY()-touchY>dp(120))web.reload();
            return false;
        });
        JSONObject launch = config.getJSONObject("splash");
        splash = new LinearLayout(this); splash.setOrientation(LinearLayout.VERTICAL);
        String align=launch.getString("alignment");
        splash.setGravity(Gravity.CENTER_HORIZONTAL | ("top".equals(align)?Gravity.TOP:"bottom".equals(align)?Gravity.BOTTOM:Gravity.CENTER_VERTICAL));
        splash.setPadding(dp(20),dp(24),dp(20),dp(24)); splash.setBackgroundColor(Color.parseColor(launch.getString("background")));
        ImageView logo = new ImageView(this); logo.setImageResource(R.drawable.splash_art); logo.setScaleType(ImageView.ScaleType.FIT_CENTER);
        splash.addView(logo,dp(128),dp(128)); if(launch.getBoolean("showName"))splash.addView(text(config.getString("name"),21));
        content.addView(splash,-1,-1); handler.postDelayed(()->splash.setVisibility(View.GONE),900);
        retryUrl=home.toString(); web.loadUrl(retryUrl);
    }
    private boolean approved(Uri u) {
        return "https".equalsIgnoreCase(u.getScheme()) && u.getHost()!=null && u.getUserInfo()==null
            && u.getHost().equalsIgnoreCase(home.getHost()) && (u.getPort()==-1 || u.getPort()==443);
    }
    private void showError(){
        failed=true; progress.setVisibility(View.GONE);
        if(error==null){
            error=new LinearLayout(this); error.setOrientation(LinearLayout.VERTICAL); error.setGravity(Gravity.CENTER);
            error.setBackgroundColor(Color.WHITE); error.addView(text("Page unavailable",22)); error.addView(text("Check your connection and try again.",16));
            if("retry".equals(options.optString("errorPage"))){
                Button retry=new Button(this);retry.setText("Try again");retry.setOnClickListener(v->web.loadUrl(retryUrl));error.addView(retry);
            }
            content.addView(error,-1,-1);
        }
        error.setVisibility(View.VISIBLE);error.bringToFront();
    }
    private void navigateBack(){
        if("history".equals(options.optString("backButton")) && web.canGoBack()){web.goBack();return;}
        if("confirmExit".equals(options.optString("backButton")))new AlertDialog.Builder(this).setMessage("Close this app?").setNegativeButton("Stay",null).setPositiveButton("Close",(d,w)->finish()).show();
        else finish();
    }
    @Override public void onBackPressed(){if(web==null)super.onBackPressed();else navigateBack();}
    @Override protected void onDestroy(){handler.removeCallbacksAndMessages(null);if(web!=null){((ViewGroup)web.getParent()).removeView(web);web.destroy();}super.onDestroy();}
}
