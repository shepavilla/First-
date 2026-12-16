# Hierro · app para iPhone y Android (Expo)

Esta carpeta convierte el artefacto **Hierro** (registro de entrenamientos de fuerza) en una
app nativa para iOS y Android hecha con [Expo](https://expo.dev).

La app muestra la misma página del artefacto dentro de un `WebView` y le añade lo que hace falta
en un teléfono:

- **Datos guardados en el teléfono.** Plantillas, entrenos, peso y ajustes se guardan en el
  almacenamiento de la app (AsyncStorage). Funciona sin internet.
- **Pantalla encendida durante el entreno.** Mientras hay un entreno abierto, la pantalla no se apaga.
- **Botón Atrás de Android.** Cierra el coach o la hoja abierta, vuelve a Entrenar y, desde ahí, sale.
- **Videos fuera de la app.** Los enlaces de TikTok, Instagram y YouTube se abren en su app o en el navegador.
- **Modo claro y oscuro** según el teléfono, ícono propio y pantalla de inicio.

## Lo que todavía no hace

- **Coach con IA.** Dentro de Claude el coach usa tu cuenta de Claude; fuera de Claude no hay
  esa conexión, así que en la app muestra un aviso. Para activarlo haría falta un pequeño
  servidor propio con una clave de API (no se debe poner la clave dentro de la app).
- **Tus datos actuales de Claude no se copian solos.** La app empieza vacía (con las rutinas de
  postura y calistenia ya creadas).

## Probar en tu teléfono (Expo Go)

Necesitas Node.js 20 o más nuevo en tu computadora y la app **Expo Go** en el teléfono.

```bash
cd hierro-app
npm install
npm start
```

Escanea el código QR con la cámara (iPhone) o con Expo Go (Android).

## Generar las apps para las tiendas (EAS Build)

1. Crea una cuenta gratis en <https://expo.dev> e inicia sesión: `npx eas-cli@latest login`
2. Cambia el identificador `com.hierro.entrenos` en `app.json` (`ios.bundleIdentifier` y
   `android.package`) por uno tuyo y único, por ejemplo `com.tunombre.hierro`.
3. Vincula el proyecto: `npx eas-cli@latest init`
4. Compila:
   - Android para instalar directo (APK): `npx eas-cli@latest build -p android --profile preview`
   - Android para Google Play: `npx eas-cli@latest build -p android --profile production`
   - iPhone (requiere cuenta de Apple Developer, 99 USD/año): `npx eas-cli@latest build -p ios --profile production`
5. Envía a las tiendas: `npx eas-cli@latest submit -p ios` / `npx eas-cli@latest submit -p android`

No necesitas Xcode ni Android Studio: EAS compila en la nube.

## Actualizar la app cuando cambie el artefacto

1. Reemplaza `web/hierro.html` por el HTML nuevo del artefacto.
2. Ejecuta `npm run build:html` (también se ejecuta solo con `npm start`). Esto genera
   `src/hierroHtml.ts` y aplica unos ajustes de texto para el teléfono; si alguno ya no
   encaja, el script avisa.
3. Sube `version` en `app.json` y vuelve a compilar.

## Archivos

| Archivo | Qué es |
| --- | --- |
| `App.tsx` | Contenedor nativo: WebView, guardado de datos, botón Atrás, pantalla encendida, enlaces |
| `web/hierro.html` | Copia del artefacto Hierro, sin cambios |
| `scripts/build-html.js` | Convierte el HTML en `src/hierroHtml.ts` con los ajustes para el teléfono |
| `src/hierroHtml.ts` | Generado. No editar a mano |
| `app.json` | Nombre, íconos, identificadores y pantalla de inicio |
| `eas.json` | Perfiles de compilación para EAS |
