# Lecciones de proyectos anteriores

## transmilenio-router (nov 2026), planificador de rutas MCP sobre `/co/transmilenio/*`

| Qué pasó | Costo | Arreglo |
|---|---|---|
| Se pedían las paradas barriendo `stops-search` por celdas geográficas | ~1.000 créditos por una página tope de 1.000 paradas | El detalle de cada ruta (`route/v1`) ya traía id, nombre y coordenadas de sus paradas. Sincronizar por rutas: ~14 páginas + ~1.045 detalles |
| `plan_route` llamaba a la API salto por salto en cada consulta | sin tope, por usuario | Snapshot local + grafo; planificar costó 0. Live solo para llegadas (TTL 60 s) y alertas (TTL 5 min) |
| La sincronización se cortaba por 402 a la mitad | progreso perdido | Presupuesto duro `--max-calls`, guardado de progreso, reanudación; caché de 7 días reaprovechada al reanudar |
| 402 se reintentaba | créditos/tiempo | 402 terminal en todo el proceso |
| El cliente buscaba el saldo en headers inventados (`x-credits-remaining`) | nunca supo el saldo | El saldo es `X-RateLimit-Remaining` (créditos del mes, no rate limit por segundo) |
| El presupuesto contaba llamadas, no créditos | subestimaba ×10 en live | Presupuesto en créditos con `costs.json` derivado del OpenAPI |
| Tests contra la API real | créditos en cada CI | Fixtures grabadas una vez; `verify --live` con ≤ 2 llamadas |

## reconstruccion-pnud (dic 2026), validar un proveedor real de un contrato SECOP

| Qué pasó | Costo | Arreglo |
|---|---|---|
| Primera búsqueda con 5 filtros (`status`, `contract_type`, texto largo…) devolvió 0 resultados | 1 crédito perdido | Empezar con texto + 1–2 filtros (`platform`, `year`, `min_value`) y acotar después; `status` se escribe como SECOP (`terminado`, `Cerrado`, `En ejecución`) y varía entre entidades |
| PEP consultado con `secop/profile → supplier.legal_rep_document`: trae el **NIT de la empresa**, no la cédula del representante | 1 crédito inútil (`found: false` falso) | El documento del rep. legal sale del **contrato** (`legal_rep_document`, tipo cédula) o de RUES `related_parties`. Verificar `legal_rep_document_type` antes de llamar |
| El saldo no era el esperado | — | `X-RateLimit-Remaining` mostró 1.500 (plan gratuito), no los 20.000 asumidos. Leer el saldo en la primera llamada y rehacer el presupuesto |

Costo real de validar un proveedor: 12 créditos (`secop/profile` 1 + RUES 10 + PEP 1), más 1 por la búsqueda del contrato.

## Patrones que quedaron

- **Snapshot + consulta local** para cualquier cosa que se consulte más de una vez por sesión.
- **Estimar antes de ingerir** (`--estimate` sin llave).
- **Ledger por llamada** con fuente (caché/red) para poder explicar el gasto.
