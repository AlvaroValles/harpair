# Harpair · comparación de red

> Revisa el informe antes de compartirlo. Los patrones, estados y tiempos pueden identificar un servicio.

Peticiones HTTP(S) · A (referencia) 9 · B (incidencia) 10 · 10 rutas

`Posible error nuevo: R07 POST · A #7 (200) → B #7 (503).`

| Ruta | Origen | Método | A · # estado | B · # estado | Mediana A | Mediana B | Δ | Señales |
|---|---|---|---|---|---:|---:|---:|---|
| R07 | H03 | POST | `#7 200` | `#7 503, #8 503` | 180 ms | 1200 ms | +1020 ms | Error nuevo, Cantidad, Más lenta, Pares estimados, Emparejamiento ambiguo, Errores de B sin pareja · 1 (primero `#8 503`) |
| R04 | H03 | GET | `#4 200` | `#4 200` | 210 ms | 650 ms | +440 ms | Más lenta |
| R08 | H03 | GET | `#8 200` | — | 287 ms | — | — | Ausente |
| R10 | H03 | GET | — | `#9 200` | — | 240 ms | — | Añadida |
| R05 | H03 | POST | `#5 200` | `#5 200` | 310 ms | 332 ms | +22 ms | — |
| R01 | H01 | GET | `#1 200` | `#1 200` | 146 ms | 161 ms | +15 ms | — |
| R02 | H02 | GET | `#2 200` | `#2 200` | 58 ms | 58 ms | 0 ms | — |
| R06 | H03 | GET | `#6 200` | `#6 200` | 92 ms | 92 ms | 0 ms | — |
| R09 | H01 | POST | `#9 204` | `#10 204` | 76 ms | 76 ms | 0 ms | — |
| R03 | H02 | GET | `#3 200` | `#3 200` | 127 ms | 104 ms | -23 ms | — |

Agrupación por método, origen y ruta, sin tener en cuenta la consulta. # indica la posición original en el HAR y ? un estado desconocido. Cada celda muestra hasta seis entradas. Las medianas usan todas las duraciones conocidas. Una ruta más lenta tarda al menos 200 ms más y al menos 1,5 veces lo que tardaba en A.

Las peticiones se emparejan por orden. Si las cantidades difieren, se estima la correspondencia usando los estados. La comparación no demuestra la causa ni confirma que una repetición sea un reintento.
