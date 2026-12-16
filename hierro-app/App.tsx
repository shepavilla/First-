import { useCallback, useEffect, useRef, useState, type ComponentType, type Ref } from 'react';
import { BackHandler, Linking, Platform, StyleSheet, View, useColorScheme } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { WebView as RNWebView, type WebViewMessageEvent, type WebViewProps } from 'react-native-webview';
import type { ShouldStartLoadRequest } from 'react-native-webview/lib/WebViewTypes';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { activateKeepAwakeAsync, deactivateKeepAwake } from 'expo-keep-awake';

import { HIERRO_HTML } from './src/hierroHtml';

// Los tipos de react-native-webview aún no aceptan `ref` con los tipos de React de este SDK;
// declaramos solo los métodos que usamos.
type WebViewHandle = { injectJavaScript: (js: string) => void; reload: () => void };
const WebView = RNWebView as unknown as ComponentType<WebViewProps & { ref?: Ref<WebViewHandle> }>;

// Origen ficticio para la página: le da a localStorage un origen estable.
const BASE_URL = 'https://hierro.local/';
// Cada clave de localStorage de la página se guarda también en AsyncStorage con este prefijo.
// AsyncStorage es la copia que manda: sobrevive aunque el sistema borre los datos del WebView.
const PREFIX = 'hierro-ls:';
const DRAFT_KEY = 'hierro-draft';
const KEEP_AWAKE_TAG = 'hierro-workout';

// Colores de fondo de la página (claro / oscuro), para que no se vea un borde distinto.
const BG = { light: '#F2F3EF', dark: '#0F1315' };

type Saved = Record<string, string> | null;

async function loadSaved(): Promise<Saved> {
  try {
    const keys = (await AsyncStorage.getAllKeys()).filter((k) => k.startsWith(PREFIX));
    const pairs = await AsyncStorage.multiGet(keys);
    const out: Record<string, string> = {};
    for (const [k, v] of pairs) if (v != null) out[k.slice(PREFIX.length)] = v;
    return out;
  } catch {
    // Si no se pudo leer, no tocamos lo que tenga el WebView.
    return null;
  }
}

// Se ejecuta en la página antes que sus propios scripts:
// 1. Restaura localStorage desde la copia nativa.
// 2. Avisa a la app de cada cambio para guardarlo en AsyncStorage.
// 3. Define cómo responde la página al botón Atrás de Android.
function bootScript(saved: Saved): string {
  return `(function(){
  var saved=${JSON.stringify(saved)};
  function post(m){try{window.ReactNativeWebView.postMessage(JSON.stringify(m))}catch(e){}}
  var ls=null;
  try{ls=window.localStorage;ls.setItem("__hierro_t","1");ls.removeItem("__hierro_t")}catch(e){ls=null}
  if(ls){
    if(saved){
      try{ls.clear()}catch(e){}
      Object.keys(saved).forEach(function(k){try{ls.setItem(k,saved[k])}catch(e){}});
    }
    var P=Storage.prototype,set=P.setItem,rem=P.removeItem,clr=P.clear;
    P.setItem=function(k,v){set.call(this,k,v);if(this===ls)post({t:"set",k:String(k),v:String(v)})};
    P.removeItem=function(k){rem.call(this,k);if(this===ls)post({t:"del",k:String(k)})};
    P.clear=function(){clr.call(this);if(this===ls)post({t:"clear"})};
  }else{
    var data=Object.assign({},saved||{});
    var mem={
      getItem:function(k){k=String(k);return Object.prototype.hasOwnProperty.call(data,k)?data[k]:null},
      setItem:function(k,v){k=String(k);v=String(v);data[k]=v;post({t:"set",k:k,v:v})},
      removeItem:function(k){k=String(k);delete data[k];post({t:"del",k:k})},
      clear:function(){data={};post({t:"clear"})},
      key:function(i){return Object.keys(data)[i]||null},
      get length(){return Object.keys(data).length}
    };
    try{Object.defineProperty(window,"localStorage",{configurable:true,value:mem})}catch(e){}
  }
  window.__hierroBack=function(){
    function open(id){var e=document.getElementById(id);return e&&!e.hidden}
    function tap(sel){var b=document.querySelector(sel);if(b){b.click();return true}return false}
    if(open("chat")&&tap('#chat [data-act="chat-close"]'))return;
    if(open("sheet")&&(tap('#sheet [data-act="info-close"]')||tap('#sheet [data-act="close"]')))return;
    if(!open("wk")){var t=document.querySelector('#nav [data-t="train"]');if(t&&!t.classList.contains("on")){t.click();return}}
    post({t:"exit"});
  };
})();true;`;
}

function setKeepAwake(on: boolean) {
  if (on) activateKeepAwakeAsync(KEEP_AWAKE_TAG).catch(() => {});
  else deactivateKeepAwake(KEEP_AWAKE_TAG).catch(() => {});
}

function openExternal(url: string) {
  Linking.openURL(url).catch(() => {});
}

function Hierro() {
  const scheme = useColorScheme();
  const bg = scheme === 'dark' ? BG.dark : BG.light;
  const webRef = useRef<WebViewHandle>(null);
  const [saved, setSaved] = useState<Saved | undefined>(undefined);

  useEffect(() => {
    loadSaved().then((s) => {
      setSaved(s);
      // Si quedó un entreno a medias, la pantalla no se apaga mientras sigue abierto.
      if (s && s[DRAFT_KEY]) setKeepAwake(true);
    });
  }, []);

  // Botón Atrás de Android: cierra hojas y chats antes de salir de la app.
  useEffect(() => {
    if (Platform.OS !== 'android') return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      webRef.current?.injectJavaScript('window.__hierroBack&&window.__hierroBack();true;');
      return true;
    });
    return () => sub.remove();
  }, []);

  const onMessage = useCallback((e: WebViewMessageEvent) => {
    let m: { t: string; k?: string; v?: string };
    try {
      m = JSON.parse(e.nativeEvent.data);
    } catch {
      return;
    }
    if (m.t === 'set' && m.k != null && m.v != null) {
      AsyncStorage.setItem(PREFIX + m.k, m.v).catch(() => {});
      if (m.k === DRAFT_KEY) setKeepAwake(true);
    } else if (m.t === 'del' && m.k != null) {
      AsyncStorage.removeItem(PREFIX + m.k).catch(() => {});
      if (m.k === DRAFT_KEY) setKeepAwake(false);
    } else if (m.t === 'clear') {
      AsyncStorage.getAllKeys()
        .then((keys) => AsyncStorage.multiRemove(keys.filter((k) => k.startsWith(PREFIX))))
        .catch(() => {});
      setKeepAwake(false);
    } else if (m.t === 'exit') {
      BackHandler.exitApp();
    }
  }, []);

  // Los enlaces a videos (TikTok, Instagram, YouTube) se abren fuera de la app.
  const onShouldStart = useCallback((req: ShouldStartLoadRequest) => {
    const { url } = req;
    if (url.startsWith(BASE_URL) || url.startsWith('about:') || url.startsWith('data:') || url.startsWith('blob:')) {
      return true;
    }
    if (req.isTopFrame === false) return true;
    openExternal(url);
    return false;
  }, []);

  return (
    <SafeAreaView style={[styles.fill, { backgroundColor: bg }]} edges={['top', 'bottom', 'left', 'right']}>
      <StatusBar style={scheme === 'dark' ? 'light' : 'dark'} />
      {saved !== undefined && (
        <WebView
          ref={webRef}
          style={[styles.fill, { backgroundColor: bg }]}
          source={{ html: HIERRO_HTML, baseUrl: BASE_URL }}
          originWhitelist={['*']}
          injectedJavaScriptBeforeContentLoaded={bootScript(saved)}
          onMessage={onMessage}
          onShouldStartLoadWithRequest={onShouldStart}
          onOpenWindow={(e) => openExternal(e.nativeEvent.targetUrl)}
          setSupportMultipleWindows
          domStorageEnabled
          javaScriptEnabled
          contentInsetAdjustmentBehavior="never"
          automaticallyAdjustContentInsets={false}
          allowsBackForwardNavigationGestures={false}
          bounces={false}
          overScrollMode="never"
          keyboardDisplayRequiresUserAction={false}
          webviewDebuggingEnabled={__DEV__}
          onContentProcessDidTerminate={() => webRef.current?.reload()}
          onRenderProcessGone={() => webRef.current?.reload()}
        />
      )}
      {saved === undefined && <View style={styles.fill} />}
    </SafeAreaView>
  );
}

export default function App() {
  return (
    <SafeAreaProvider>
      <Hierro />
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
});
