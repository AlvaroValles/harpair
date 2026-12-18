# Harpair en cinco minutos

Un HAR es un archivo JSON con las peticiones y respuestas que registra el navegador. Puede incluir información personal, sesiones y contenido de formularios. Harpair permite hablar de **la petición 8 de la ruta R07** sin entregar a otra persona las direcciones ni el contenido de las capturas.

## Prueba sin datos propios

Prueba [Harpair en el navegador](https://alvarovalles.github.io/harpair/) o [descarga Harpair.html](https://github.com/AlvaroValles/harpair/releases/latest/download/Harpair.html) y abre el archivo sin conexión. Consulta las [descargas y sumas de verificación](https://github.com/AlvaroValles/harpair/releases/latest). No necesitas instalar programas. El código y la demo están integrados. Harpair utiliza el idioma del navegador si es español y ofrece un selector **ES / EN**. También puedes [ver la demo grabada](../images/demo.gif).

1. Pulsa **Probar demo**. La fila A representa una compra correcta y B una incidencia simulada.
2. Busca los dos **503**. La ruta R07 respondió 200 en A y falló dos veces en B. La mediana subió de 180 a 1.200 ms. Elige la segunda respuesta 503. Aparece sin pareja. Hay dos emparejamientos posibles con la respuesta original. Una repetición podría corresponder a un reintento o a una acción distinta.
3. Elige **Consultas distintas** en el filtro de rutas. **R04** responde 200 pero tarda 440 ms más. Las barras turquesa y violeta representan las medianas de A y B. El detalle incluye la fase de espera registrada por HAR.
4. Activa **Distinguir parámetros de consulta**. Sigue seleccionada la petición que elegiste, aunque su ID puede cambiar. Se restablecen los filtros. Desactiva el ajuste para recuperar la agrupación inicial.
5. En **Exportar** revisa la vista previa. Elige Markdown para leer el informe o JSON para abrirlo después. El filtro visual no excluye rutas de la exportación.
6. Con **Abrir informe**, abre el JSON descargado. Busca `R07` en **Buscar ID**. Obtendrás las mediciones sin poder revelar la ruta original ni cambiar el criterio de agrupación.

![Comparación en español de la compra ficticia](../images/results-es.png)

## Un ejercicio que cambia el diagnóstico

Con Node.js 22 o superior, ejecuta estos comandos desde la carpeta del proyecto.

```sh
node bin/harpair.js demo --lang es
node bin/harpair.js read examples/report.json --lang es
node bin/harpair.js compare examples/baseline.har examples/incident.har --lang es --exact
```

Los dos primeros comandos muestran el mismo [informe de ejemplo](../../examples/report.es.md). En ellos se agrupan `cart?id=alpha` y `cart?id=beta`. Con `--exact` se separan. Aparecen 11 rutas en vez de 10 y desaparece la señal de lentitud de R04. Si el parámetro identifica operaciones diferentes, agruparlas puede engañar. Si solo evita la caché, separarlas puede ocultar un cambio real. Los valores de consulta no se exportan.

## Investigar un caso real

- Solo en un equipo autorizado, abre las herramientas de desarrollo del navegador, entra en **Red / Network**, limpia el registro y ejecuta la operación de referencia. Exporta el HAR a un destino privado. Repite con la operación fallida.
- Usa **Nuevo par** y elige los dos archivos. Conserva los originales en el equipo de origen. No los envíes a GitHub, a Codex ni a un chat. Cada archivo debe ser JSON UTF-8 de hasta 20 MiB y 10.000 entradas con al menos una petición HTTP(S).
- Harpair solo analiza HTTP(S). Las entradas reconocidas como WebSocket, `data:`, `blob:` y otros esquemas admitidos dejan un hueco. Así, la petición número 13 seguirá siendo la 13. Las URL desconocidas o incorrectas detienen la importación.
- Los grupos se forman por método, origen y ruta. Las repeticiones se emparejan por orden. Si las cantidades difieren, los estados ayudan a estimar la correspondencia. Cuando caben varias explicaciones, revisa los pares. Cada columna muestra una posición en el archivo. Los números de ruta solo se pueden comparar dentro de una misma agrupación.
- Un **?** indica estado desconocido. Una raya indica un dato o una señal ausente, o una entrada omitida en la secuencia. La primera alerta se refiere a un cambio de 100–399 a 400–599 en peticiones emparejadas. Puede haber otros fallos sin pareja.
- **Mostrar ruta local** revela el origen y la ruta. Pueden contener secretos. Ocúltalos antes de compartir pantalla. El JSON y el Markdown conservan patrones, recuentos, métodos, estados y tiempos. Revisa si tienes autorización para difundir incluso esos datos.
- La versión web procesa los archivos en tu navegador. El alojamiento web recibe la petición inicial y la IP. Para datos sensibles, utiliza una copia verificada y sin conexión.
- **Abrir informe** exige el JSON original. Si otra herramienta lo ha reformateado, recupera el archivo sin modificar. El formato válido no demuestra que los datos sean ciertos. Usad la misma versión para interpretar las repeticiones. La 0.1.0 solo entiende JSON v1 y comparaba siempre por posición.

[Formato y reglas](../format.md) · [Seguridad](../../SECURITY.md) · [Pruebas](../verification.md) · [Contribuir](../../CONTRIBUTING.md) · [Errores y sugerencias](https://github.com/AlvaroValles/harpair/issues/new/choose)

Para colaboraciones, propuestas comerciales y oportunidades laborales puedes escribir a [alvarovalles.dev@gmail.com](mailto:alvarovalles.dev@gmail.com). Para errores utiliza los formularios del proyecto. Comunica las vulnerabilidades por el canal privado de seguridad.
