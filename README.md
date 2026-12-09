# Dashboard de Ubicasure

React y Vite con mapa territorial, alertas por WebSocket, noticias guardadas y nuevas de RSS y X, y predicción de incidentes por zona. Requiere Node.js 22.12 o posterior.

## Configuración

Extrae el ZIP y entra a `Dashboard`. Copia `.env.example` como `.env`, en la misma carpeta que `package.json`, y escribe la URL del backend sin agregar rutas:

```env
VITE_API_URL=https://tu-backend.run.app
```

Para un backend local puedes usar `http://localhost:8080`.

```bash
npm ci
npm run dev
```

Abre `http://localhost:4173`. Si cambias `.env`, reinicia Vite. Para producción configura la variable antes de ejecutar `npm run build`. Las variables `VITE_` son públicas, así que no incluyas secretos. El navegador consulta solamente al backend de Ubicasure.

## Backend de esta entrega

Esta entrega del backend contiene solamente `index.js`. Reemplázalo en la raíz del repositorio, conservando todos los demás archivos actuales. Agrega CORS para `GET /news/getNews`, `GET /news/getRSSNews`, `GET /news/getXNews` y `GET /detection/predictions`, incluyendo OPTIONS.

El archivo conserva la conexión de alertas, los sockets de seguimiento de miembros y el cierre ordenado que ya estaban en `main`. Se preparó desde el commit `40454da62a05d30fca319d547ff68c0c7461c6aa` de `dani31perez/ubicasure-back`.

Con tu CI/CD, sube el cambio a la rama conectada a Cloud Run y espera a que termine la construcción y el despliegue. El Dockerfile ya instala las dependencias. No se agregan dependencias ni tablas.

Si tienes definida `DASHBOARD_ORIGINS`, agrega el origen exacto del frontend. Admite varios valores separados por comas:

```env
DASHBOARD_ORIGINS=http://localhost:4173,https://tu-dashboard.com
```

Sin la variable, los endpoints del dashboard permiten lectura desde cualquier origen. Una lista configurada limita esos orígenes. No modifica la autenticación de otras rutas.

## Noticias

Cada actualización solicita `GET /news/getNews?limite=100&horas=48`, `GET /news/getRSSNews` y `GET /news/getXNews` en paralelo. Se combinan las noticias guardadas con las nuevas de RSS y X y se eliminan duplicados por URL.

| Parámetro | Predeterminado | Rango |
| --- | --- | --- |
| `limite` | 30 | 1 a 100 |
| `horas` | 48 | 1 a 720 |

Devuelve `{ total, noticias }` desde la colección `news` de Firestore, ordenadas por `fechaIso` de la más reciente a la más antigua. Se muestran título, resumen, fuente, origen, fecha, categorías, ubicación y enlace cuando están disponibles. Los resúmenes RSS se convierten a texto y solo se habilitan enlaces HTTP o HTTPS.

El panel consulta al cargar, al cambiar el período, al actualizar manualmente y cada dos minutos mientras la pestaña está visible y no haya otra actualización en curso. Los resultados se muestran conforme llegan, sin esperar a que termine X. Las consultas de recolectores que siguen en curso se comparten al cambiar el período, para no iniciar otra ejecución simultánea de X. Ofrece ventanas de 24 horas, 48 horas, siete días y 30 días, más filtros de origen RSS o X, categoría y zona seleccionada.

El backend no acepta un filtro por territorio. El filtro de zona busca coincidencias en el texto y en `ubicacion`, entre las hasta 100 noticias combinadas que se muestran. Esta limitación se indica en el panel. Distingue zona 1 de zonas 10, 11 y 21, y excluye otros municipios identificados como Mixco o Villa Nueva. No asigna coordenadas a las noticias.

Las rutas de recolección se usan para obtener novedades. Su función es:

| Ruta | Finalidad |
| --- | --- |
| `GET /news/getRSSNews` | Recolecta RSS, compara con `newsRaw`, guarda y devuelve solo las noticias nuevas |
| `GET /news/getXNews` | Ejecuta la recolección de X mediante Apify, guarda y devuelve las nuevas en `newsRaw` |
| `POST /news` | Guarda noticias procesadas en `news`, que es la colección que lee el dashboard |

Los recolectores guardan las noticias nuevas en `newsRaw` y devuelven solamente las nuevas. El dashboard las muestra junto con `news`, sin escribirlas mediante `POST /news` ni presentarlas como procesadas. Para conservar esas novedades cuando el siguiente resultado ya no las incluya, guarda una caché local acotada a 300 noticias durante 30 días, separada por URL de backend. Si el navegador bloquea el almacenamiento local, usa memoria. El período se filtra por fecha de publicación o por la fecha de recepción cuando no hay una fecha disponible, sin inventar una fecha de publicación.

RSS tiene una espera máxima de 30 segundos y X de 145 segundos, acorde con la recolección de Apify en el backend. Si una fuente falla, se conservan los resultados de las demás y se indica cuál falló. El botón de actualización permanece deshabilitado hasta terminar la consulta en curso. La carga automática no inicia una nueva consulta mientras sigue pendiente la anterior.

Para X sigue siendo necesaria la configuración existente de `APIFY_TOKEN` en el backend. No se agrega al frontend. Las ejecuciones del recolector pueden consumir tu cuota de Apify.

## Predicción

Se utiliza `GET /detection/predictions?zona=10&fecha=2026-10-23&dias=3`.

| Parámetro | Requerido | Comportamiento |
| --- | --- | --- |
| `zona` | Sí | Número entre 1 y 25. El backend también acepta `Zona 10` o `Z10` |
| `fecha` | No | Fecha inicial `YYYY-MM-DD`. Si se omite, usa hoy en Guatemala |
| `dias` | No | Entero de 1 a 7. Predeterminado 1 |

La interfaz ofrece las 22 zonas del mapa: 1 a 19, 21, 24 y 25. No ofrece 20, 22 o 23 porque no están en la cartografía de la capital.

El backend transforma la zona 10 en `ubicacion: "1 - 101 - Z10"` y consulta el servicio configurado en `PREDICTION_SERVICE_URL`. Por cada fecha realiza internamente `POST /predict` con este cuerpo:

```json
{"ubicacion":"1 - 101 - Z10","fecha":"2026-10-23"}
```

Se conserva el código `101` que utiliza el predictor, distinto del ID cartográfico `0101`.

`PREDICTION_SERVICE_URL` va en las variables del backend en Cloud Run, con la URL base del predictor o su ruta `/predict`. No es `VITE_API_URL`. Si ya funciona, conserva su configuración. Si falta o no es válida, el backend devuelve 503.

La respuesta contiene zona, ubicación, período, resumen `conteo` y resultados en `dias`. Cada día tiene cuatro franjas de hora local de Guatemala: `00-06`, `06-12`, `12-18` y `18-24`.

| Clave | Presentación |
| --- | --- |
| `hubo_transito` | Tránsito |
| `hubo_delito` | Delitos |
| `hubo_incendio` | Incendios |

Cada tipo incluye `ocurrira`, `score` y `umbral`. La interfaz respeta `ocurrira` incluso si los valores redondeados coinciden. Los totales cuentan señales por horario, no incidentes confirmados. El score no se presenta como probabilidad calibrada.

El panel permite seleccionar zona, fecha y período. Seleccionar una zona desde el mapa de la capital también actualiza la consulta. Se resalta la zona consultada y el filtro opcional de noticias puede seguir esa selección. Los símbolos de alertas reales conservan su agrupación y ventana de detalle.

Se consulta por defecto zona 1 y el día actual de Guatemala. Cambiar la zona aplica la última fecha y período consultados. Los cambios de fecha o período se aplican al pulsar Consultar. Los resultados de otra zona no quedan visibles mientras llega la consulta y una respuesta cancelada no reemplaza la selección más reciente.

El backend hace como máximo tres llamadas al predictor a la vez, con timeout de 15 segundos cada una y caché de cinco minutos. El frontend espera hasta 55 segundos y permite reintentar. No consulta automáticamente las 22 zonas a la vez.

Se manejan respuestas 400, 422, 502, 503 y 504. Si el modelo no reconoce una zona o fecha se muestra un mensaje de disponibilidad, no un resultado de cero incidentes.

## Alertas existentes

El dashboard sigue conectado a `/alerts/stream`, conserva alertas por ID, recibe altas y eliminaciones y se reconecta cuando hace falta. Las noticias y predicciones se consultan por HTTP. La función móvil de seguimiento del backend conserva sus rutas actuales.

## Distribución de la interfaz

En pantallas de escritorio de al menos 1000 píxeles de ancho, mapa, noticias y predicciones se alinean en tres columnas dentro del alto disponible de la ventana. El mapa se ajusta al espacio restante y la lista de noticias se desplaza dentro de su panel.

El panel de predicciones muestra un solo tipo de incidente, elegido en el menú Tránsito, Delitos o Incendios. Se muestran sus cuatro franjas horarias y un contador de franjas con señal para el período completo. Cambiar el tipo o el día utiliza los datos ya recibidos y no hace otra consulta al modelo. Los siete días caben en el selector del panel.

En ventanas de menor altura se reduce el espacio entre controles. En tablets y teléfonos más estrechos se usa una distribución vertical para conservar la lectura y el acceso a los controles.

Se revisó la distribución con datos simulados en 1024 × 768, 1212 × 567, 1366 × 768, 1920 × 1080 y una vista móvil de 390 × 844. Los cambios de esta versión se limitan al frontend. Conserva tu archivo `.env` al actualizar el proyecto.

## Validación

```bash
npm test
npm run build
```

Se incluyen 32 pruebas del frontend sobre alertas, mapas, consultas, noticias, filtros de zona, fechas, períodos, decisiones del modelo, respuestas incompletas, errores y cancelación, combinación de las tres fuentes, recuperación parcial, caché y consultas simultáneas. También se verificó el contrato con el código actual del backend, simulando Firestore y el servicio del modelo, incluyendo CORS y conservación de la conexión de alertas.

La revisión visual utiliza datos de prueba. Esta entrega no se ha desplegado ni se ha consultado tu base de datos o predictor real.

Fuentes del contrato:

- https://github.com/dani31perez/ubicasure-back/blob/40454da62a05d30fca319d547ff68c0c7461c6aa/routes/news.js
- https://github.com/dani31perez/ubicasure-back/blob/40454da62a05d30fca319d547ff68c0c7461c6aa/routes/detection.js
- https://github.com/dani31perez/ubicasure-back/blob/40454da62a05d30fca319d547ff68c0c7461c6aa/utils/predictionUtils.js
- https://github.com/dani31perez/ubicasure-back/blob/40454da62a05d30fca319d547ff68c0c7461c6aa/utils/newsUtils.js

## Selección de zonas

La zona seleccionada conserva el relleno base y su contorno morado se dibuja por encima de los polígonos vecinos. El foco de teclado usa el propio contorno de la zona, sin un rectángulo negro del navegador. Los símbolos de alertas siguen estando por encima de este contorno.
