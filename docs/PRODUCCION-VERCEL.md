# Preparación para producción en Vercel (AETHERSCOPE, desde 0.19.0-rc.1)

## Qué se revisó y en qué estado está

| Punto | Estado | Detalle |
|---|---|---|
| `npm run build` | **No ejecutado en el entorno de desarrollo de esta entrega** | Ese entorno no tiene `node_modules` ni acceso a npm. El código se compiló entero con esbuild (JSX, CSS e importaciones, modo producción), sin errores. Hay que ejecutar `npm run build` en tu equipo antes de publicar (pasos más abajo). |
| Rutas | Correcto | La aplicación es una sola página sin rutas del lado del cliente (las secciones son estado de React), así que no hace falta ninguna reescritura (`rewrites`). Rutas servidas: `/`, `/assets/*` (Vite), `/favicon.svg`, `/data/nex/v1/*` (datos precalculados, con cabeceras de caché en `vercel.json`) y `/api/news`. |
| Variables de entorno | Ninguna necesaria | El único uso es `import.meta.env.BASE_URL` (lo define Vite). No hay `.env` en el proyecto. |
| Claves privadas | No hay ninguna | Revisión del código de `src`, `api` y `vite.config.js`: ninguna clave, token ni contraseña. Todos los servicios son públicos y sin clave: NASA THREDDS (NEX-GDDP-CMIP6), NASA POWER, Open-Meteo, Nominatim, teselas OSM y feeds RSS. |
| Funciones serverless | Compatibles | `api/news.js`: `export default async function handler(req, res)` con la API de Node (`statusCode`, `setHeader`, `end`), ESM (`"type": "module"`), `fetch` y `AbortController` nativos (Node 18 o superior). Importa `../src/news/*.js`, que Vercel incluye automáticamente al empaquetar. `maxDuration: 15` en `vercel.json`. Prueba local sin red: responde con 502, `no-store` y el estado de cada fuente, como está previsto cuando ninguna fuente responde. |
| Recursos estáticos | Correcto | `public/favicon.svg` y `public/data/nex/v1/manifest.json`. Recursos externos en tiempo de ejecución: fuente Archivo (Google Fonts) y texturas del globo (unpkg, `three-globe@2.45.6`). |
| Consola | Sin errores en las pruebas | Las 8 pruebas de navegador de esta entrega terminan sin errores de consola (vista previa con sustitutos de react-globe.gl y MapLibre). La versión 0.18 se comprobó en tu `localhost:5173` con las bibliotecas reales, sin errores. |
| `vercel.json` | Se conserva tal cual | No se eliminó ni se cambió ninguna configuración. |

## Publicar en Vercel, paso a paso

### 1. Comprobar en tu equipo

En la carpeta del proyecto (la que contiene `package.json`):

```bash
npm install
npm test           # deben pasar las 124 pruebas
npm run build      # genera dist/
npm run preview    # abre http://localhost:4173 y revisa las 6 secciones
```

Durante `npm run preview`, `/api/news` no existe, porque `vite preview` no ejecuta funciones. Por eso Noticias mostrará su estado de error. Es normal: en `npm run dev` y en Vercel sí funciona. Si `npm run build` muestra un error, copia el mensaje completo para corregirlo.

Vite puede avisar de que un fragmento supera 500 kB (por three.js y MapLibre). Es un aviso, no un error, y no impide publicar.

### 2. Subir el código a un repositorio (recomendado)

```bash
git init                       # si aún no es un repositorio
git add .
git commit -m "AETHERSCOPE 0.20.0-rc.1"
git branch -M main
git remote add origin https://github.com/<tu-usuario>/aetherscope.git
git push -u origin main
```

`node_modules/` y `dist/` no deben subirse; comprueba que estén en `.gitignore`.

### 3. Crear el proyecto en Vercel

1. En vercel.com, elige **Add New… → Project** e importa el repositorio.
2. Configuración. Vercel la detecta sola; compruébala:
   - Framework Preset: **Vite**
   - Root Directory: la carpeta que contiene `package.json`; si el repositorio es solo este proyecto, deja `./`.
   - Build Command: `npm run build`
   - Output Directory: `dist`
   - Install Command: `npm install`
   - Node.js Version (en Settings → General): 20.x o superior.
3. Environment Variables: **ninguna**.
4. Nombre del proyecto en Vercel: por ejemplo `aetherscope` (da la URL `aetherscope.vercel.app` si está libre). Si ya tienes un proyecto creado con el nombre anterior, puedes renombrarlo en Settings → General → Project Name o añadir un dominio propio; no cambia nada del funcionamiento.
5. Pulsa **Deploy**.

La carpeta `api/` se convierte sola en la función `/api/news`; no hay que configurar nada más.

**Alternativa sin repositorio:** `npm i -g vercel`, luego `vercel` (crea una vista previa) y `vercel --prod` (publica). Ejecútalo desde la carpeta del proyecto.

### 4. Comprobar la publicación

En la URL de vista previa que da Vercel:

- **Intro:** pulsa COMENZAR; el globo se desplaza al centro y aparece la navegación.
- **Globo terrestre:** busca una ciudad; los datos de NASA POWER y Open-Meteo cargan.
- **Predicciones NASA:** cambia el escenario y el año, activa la capa térmica (Encendida y Ambas) y pasa a Mapa 2D.
- **Simulación:** mueve la temperatura global; aparece la insignia ámbar «Simulación hipotética».
- **Agricultura:** carga con la ubicación elegida.
- **Noticias:** abre `https://<tu-proyecto>.vercel.app/api/news`; debe devolver JSON con `sources` y `items`. Luego abre la sección Noticias.
- **Consola del navegador (F12):** sin errores en rojo.

## Problemas pendientes conocidos (no bloquean la publicación)

- **Teselas de OpenStreetMap (`tile.openstreetmap.org`).** Su política de uso no admite tráfico elevado de aplicaciones. Para un público amplio conviene un proveedor de teselas con clave de dominio (MapTiler, Stadia u otro); habría que añadirlo como variable de entorno pública restringida por dominio.
- **Nominatim** (geocodificación inversa). Limita a una petición por segundo y pide identificar la aplicación. El uso actual (una petición por acción del usuario) cumple, pero con mucho tráfico necesitaría un servicio propio o de pago.
- **Texturas del globo desde unpkg.** Si unpkg falla, el globo se queda sin textura. Copiarlas a `public/` eliminaría esa dependencia externa. No se hizo en esta fase para no cambiar recursos.
- **Feeds de noticias.** Dependen de terceros. Si un feed cambia de dirección, la sección lo indica (por ejemplo, «6 de 7 fuentes respondieron») sin inventar contenido.
