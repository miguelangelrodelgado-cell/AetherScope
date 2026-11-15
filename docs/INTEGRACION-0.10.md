# Fase 1: auditoría de integración (0.9.0-rc.1 → 0.10.0-rc.1)

## Punto de partida
0.9.0-rc.1: un globo dentro del explorador de la pantalla principal, panel lateral, módulos de análisis en pestañas (historial diario, NASA POWER, proyecciones NEX de un punto, fuentes) y servicios separados por fuente.

## Decisiones
1. **Un solo globo persistente.** El globo pasó a una capa fija que comparten todas las secciones. La pantalla de inicio, Predicciones y Simulación dibujan sobre ese mismo globo mediante capas (puntos, anillos, polígonos, marcadores HTML). Así la animación de entrada mueve el planeta real del borde al centro, sin cambiar de lienzo, y no hay varios contextos WebGL.
2. **Cuatro secciones:** Globo (antes «pantalla principal»), Predicciones NASA, Simulación y Agricultura. La cartografía MapLibre sigue solo en Globo.
3. **El módulo de proyecciones de un punto (NEX, NCSS) se trasladó a Predicciones NASA**, debajo de la vista global, sin cambios funcionales. Globo conserva el historial diario, NASA POWER y Fuentes.
4. **Ubicación compartida:** el punto elegido en cualquier sección se usa en todas (tiempo actual, serie NEX, región de la simulación).
5. **Reutilización de servicios:** la vista global importa de `nexGddp.js` la resolución de catálogo, la regla historical/SSP, la conversión K→°C y el filtro de días válidos. Para ello esas funciones pasaron a exportarse; su lógica no cambió y las 26 pruebas anteriores siguen pasando.
6. **Endpoints nuevos y su justificación:** OPeNDAP (`/thredds/dodsC/`) para leer el campo global de un año en una sola solicitud, y NCSS en modo rejilla como alternativa, sobre los mismos archivos de NASA. Nominatim (OpenStreetMap) para nombrar la región de un aviso, bajo demanda. Los endpoints existentes no cambiaron.

## Riesgos identificados
- La descarga anual es grande (≈ 0,8 MB por año a 10°, ≈ 3 MB a 5°) y THREDDS debe leer los 365 días del archivo: puede tardar.
- THREDDS limitó o cortó las conexiones después de muchas consultas seguidas en las pruebas de 0.9.0-rc.1. En esta sesión el servidor no respondió desde la red del usuario (véase PRUEBAS.md).
- CORS de OPeNDAP sin confirmar; por eso existe la alternativa NCSS, cuyo CORS sí se confirmó con datos reales.
