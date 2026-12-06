# Contrato de datos para sensores (IoT) — preparado, no conectado (0.22)

AetherScope **no recibe datos de sensores en esta fase**. Solo se define y valida el formato JSON que podría enviar un nodo físico en el futuro, para que la integración posterior no obligue a cambiar los módulos científicos. Archivo: `src/iot/sensorContract.js`. Pruebas: `tests/biodiversity.test.js`.

## Principios

- **Magnitudes y unidades fijas**, independientes del modelo de sensor. El modelo es un dato más de cada medición; no hay código específico de un fabricante.
- **Medido frente a modelado.** Toda lectura lleva `provenance.kind = "measured"`. Así nunca se confunde con estimaciones, reanálisis ni proyecciones. Una lectura sin esa marca se rechaza.
- **Registro de sensores ampliable.** Añadir un modelo es añadir una entrada con sus rangos de operación.
- Nada se rellena ni se corrige: una lectura no válida se rechaza entera, con la lista de errores.

## Formato (`aetherscope.sensor-reading/1`)

```json
{
  "schema": "aetherscope.sensor-reading/1",
  "node": { "id": "nodo-ejemplo-01", "location": { "lat": 9.62, "lon": -73.60, "elevationM": 60 } },
  "timestamp": "2026-11-25T14:00:00Z",
  "provenance": { "kind": "measured" },
  "measurements": [
    { "quantity": "pm2_5", "value": 12.4, "unit": "µg/m³", "sensor": "PMS5003" },
    { "quantity": "air_temperature", "value": 31.2, "unit": "°C", "sensor": "BME280" }
  ]
}
```

Los valores del ejemplo son ilustrativos: no son mediciones.

## Magnitudes admitidas

| `quantity` | Unidad | Rango físico admitido |
|---|---|---|
| `pm2_5` | µg/m³ | 0–1000 |
| `pm10` | µg/m³ | 0–1000 |
| `air_temperature` | °C | −60–70 |
| `relative_humidity` | % | 0–100 |
| `air_pressure` | hPa | 300–1100 |

## Sensores registrados

| Modelo | Fabricante | Magnitudes y rango de operación (hoja de datos) |
|---|---|---|
| PMS5003 | Plantower | PM2.5 y PM10, 0–1000 µg/m³ |
| BME280 | Bosch Sensortec | Temperatura −40–85 °C, humedad 0–100 %, presión 300–1100 hPa |

Un modelo no registrado se acepta con un aviso si la magnitud y la unidad son válidas. Un valor fuera del rango de operación del sensor genera un aviso; fuera del rango físico, un error.

## Validación

`validateSensorReading(lectura)` devuelve `{ valid, errors, warnings, reading }`. Comprueba el esquema, el identificador del nodo, las coordenadas, la fecha ISO 8601 (no más de 5 minutos en el futuro), la procedencia medida, y cada medición (magnitud, unidad, valor numérico y rangos).

## Pendiente para una integración real

- Un punto de entrada en el servidor con autenticación por nodo (las claves nunca en el navegador).
- Almacenamiento con retención definida y calibración por nodo.
- Mostrar las lecturas siempre separadas de los datos de modelo, con su etiqueta «medido».
