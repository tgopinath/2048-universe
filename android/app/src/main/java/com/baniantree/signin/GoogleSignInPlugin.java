package com.baniantree.signin;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

/**
 * Capacitor.Plugins.BaniantreeSignIn for the web page (see GoogleSignIn):
 *   signIn({ clientId, auto?: true, returningOnly?: true }) -> { idToken: string | null }   (null: closed, or nobody to sign in)
 *   signOut()
 */
@CapacitorPlugin(name = "BaniantreeSignIn")
public class GoogleSignInPlugin extends Plugin {
    @PluginMethod
    public void signIn(PluginCall call) {
        String clientId = call.getString("clientId");
        if (clientId == null || clientId.isEmpty()) { call.reject("clientId is missing"); return; }
        GoogleSignIn.Callback cb = (token, error) -> {
            if (error != null) { call.reject(error.getMessage() == null ? "Google sign-in failed" : error.getMessage(), error); return; }
            JSObject r = new JSObject();
            r.put("idToken", token == null ? JSObject.NULL : token);
            call.resolve(r);
        };
        getActivity().runOnUiThread(() -> {
            if (Boolean.TRUE.equals(call.getBoolean("auto", false)))
                GoogleSignIn.auto(getActivity(), clientId, null, Boolean.TRUE.equals(call.getBoolean("returningOnly", false)), cb);
            else GoogleSignIn.ask(getActivity(), clientId, null, cb);
        });
    }

    @PluginMethod
    public void signOut(PluginCall call) {
        GoogleSignIn.signedOut(getContext());
        call.resolve();
    }
}
