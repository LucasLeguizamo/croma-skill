# Receta: validar proveedores y facturas en contratación pública (Colombia)

Costos verificados con `scripts/croma-cost.py` contra el OpenAPI (dic 2026). Re-verificar antes de una ingesta grande.

## Endpoints

| Necesidad | Endpoint | Cr. | Parámetros clave |
|---|---|---|---|
| Todo lo de un NIT en SECOP: nº y valor de contratos, mayores contratos, **sanciones**, cuenta de proveedor con dirección, teléfono, email y **rep. legal** | `/co/secop/profile/v1` | 1 | `document`, `per_section` (los conteos son exactos; las listas, los más grandes) |
| Contratos por proveedor / rep. legal / objeto | `/co/secop/contracts-search/v1` | 1 | `provider_document`, `legal_rep_document`, `query`, `unspsc_code`, `year`, `department`, `min_value`, `max_value`, `per_page` |
| Procesos (qué se está comprando) | `/co/secop/processes-search/v1` | 1 | `query`, `unspsc_code`, `department`, `modality`, `year` |
| Sanciones (búsqueda amplia, p. ej. por entidad) | `/co/secop/sanctions-search/v1` | 1 | `provider_document`, `entity_nit` — para un NIT ya vienen en `profile` |
| Adiciones y prórrogas | `/co/secop/modifications-search/v1` | 1 | `contract_id`, `min_value` |
| Detalle de contrato / proceso | `/co/secop/contract-record/v1`, `/co/secop/process-record/v1` | 1 | `record_id` (el `id` con prefijo que devuelve la búsqueda) |
| ~~Detalle live~~ | `/co/secop/contract/v1`, `/co/secop/process/v1` | 10 | solo si hace falta garantías/historial que el record no trae |
| Registro mercantil (`registration_date`, `ciiu_*`, `registration_status`, `last_renewed_year`, `related_parties` = rep. legales) | `/co/rues/entity-by-nit/v1` | 10 | `document_number` |
| Factura electrónica por CUFE | `/co/dian/electronic-document/v1` | 10 | `cufe`, `document_number` (NIT emisor o receptor) |
| Persona expuesta políticamente | `/co/funcion-publica-pep/person/v1` | 1 | `document_number` |
| Responsable fiscal | `/co/contraloria/fiscal-records/v1` | 10 | `document_number`, `document_type` |
| Antecedentes disciplinarios | `/co/procuraduria/disciplinary-records/v1` | 10 | `document_number`, `document_type` |
| Plan anual de adquisiciones | `/co/secop/plans-search/v1` | 1 | `query`, `department`, `year` |

## Embudo de validación de un proveedor (barato → caro)

Cortar en cuanto haya un rechazo definitivo; no pagar lo caro si lo barato ya decidió.

1. `secop/profile` (1) → contratos, mayor contrato, **sanciones**, rep. legal, dirección/teléfono/email (para detectar vínculos compartidos). Sanción grave → **parar**.
2. `funcion-publica-pep/person` (1) sobre el rep. legal. **Ojo:** en `secop/profile`, `supplier.legal_rep_document` trae el NIT de la empresa; usar el `legal_rep_document` del contrato (tipo cédula) o RUES `related_parties`.
3. `rues/entity-by-nit` (10) → fecha de matrícula, CIIU, estado y renovación, rep. legales.
4. Solo si 1–3 no rechazaron y el monto lo justifica: `contraloria/fiscal-records` (10) y `procuraduria/disciplinary-records` (10) sobre el rep. legal.

**Costo por proveedor:** 12 créditos el camino normal; 32 con controles completos; 1 si se corta en el primer paso. 50 proveedores ≈ 600–1.600 créditos.

## Factura

`dian/electronic-document` (10) **una vez por CUFE**: la clave de caché es el CUFE, así que recargar la misma factura (o detectar la duplicada) cuesta 0. Validar CUFE localmente (largo y formato) antes de llamar: un CUFE mal formado da 400 y no cobra, pero gasta latencia.

## Precios de referencia (sobreprecio)

`secop/contracts-search` con `unspsc_code` + `year` + `department`, `per_page: 100`, ordenado. Una página por (ítem × región) suele bastar para una mediana: 20 ítems × 6 regiones = 120 créditos. Guardar en la base y no volver a pedir durante el evento.
