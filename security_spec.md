# Especificación de Seguridad — BASTA LU

## 1. Invariantes de Datos (8 Pilares)
1. **Aislamiento de Cuenta y PII**: Ningún cliente, orden de trabajo, curso, inscripción, producto o venta puede ser leído o listado por un usuario distinto de `ownerId == request.auth.uid` (salvo administrador verificado).
2. **Email Verificado**: Toda operación de escritura exige `request.auth.token.email_verified == true`.
3. **Esquema Estricto (Sin Campos Sombra)**: Cada creación valida `keys().hasAll(...)` y `keys().hasOnly(...)`; cada actualización usa `isValid[Entity](incoming())` y `affectedKeys().hasOnly(...)`.
4. **Integridad Temporal**: `createdAt` se valida contra `request.time` en creación y permanece inmutable; `updatedAt` se valida contra `request.time` en creación y actualización.
5. **Integridad Referencial**: Toda `WorkOrder` referencia un `clientId` existente del mismo propietario; toda `Enrollment` referencia un `courseId` del mismo propietario; toda `Sale` referencia un `productId` del mismo propietario.
6. **Límites Volumétricos y Arreglos Acotados**: Todas las cadenas validan `.size() <= MAX`. El arreglo `WorkOrder.items` está estrictamente acotado a `<= 30` prendas/trabajos y valida su estructura si no está vacío.
7. **IDs Seguros**: Todos los path variables de operaciones individuales pasan por `isValidId(id)` (`^[a-zA-Z0-9_\-]+$`, `<= 128`).
8. **Estado Terminal Protegido**: Órdenes `Entregada` o `Anulada` bloquean cambios de montos/ítems para usuarios estándar, permitiendo únicamente corrección por administrador verificado o actualización de observaciones.

## 2. "Dirty Dozen" Payloads (Pruebas de Rechazo `PERMISSION_DENIED`)
1. **Identity Spoofing en Client**: Crear `/clients/cli_1` con `ownerId: "otro_usuario"`. -> Rechazado.
2. **Shadow Field Injection**: Crear `/clients/cli_2` incluyendo `isAdmin: true`. -> Rechazado por `hasOnly`.
3. **Email No Verificado**: Crear `/workOrders/ot_1` con `email_verified: false`. -> Rechazado.
4. **ID Poisoning**: Crear `/clients/${"a".repeat(200)}`. -> Rechazado por `isValidId`.
5. **Unbounded String (Denial of Wallet)**: Actualizar `Client.notes` con 5.000 caracteres. -> Rechazado por `.size() <= 1200`.
6. **Timestamp Spoofing**: Crear `/clients/cli_3` con `createdAt: "2020-01-01"`. -> Rechazado por `== request.time`.
7. **List Scraping**: Ejecutar `getDocs(collection(db, "clients"))` sin filtro `where("ownerId", "==", uid)`. -> Rechazado por `allow list`.
8. **Orphan WorkOrder**: Crear `/workOrders/ot_2` con `clientId: "cliente_inexistente"`. -> Rechazado por `existsAfter`.
9. **Value Poisoning en Update**: Actualizar `WorkOrder.status` a `"Hackeado"`. -> Rechazado por enum en `isValidWorkOrder`.
10. **Array Overflow**: Crear `/workOrders/ot_3` con 31 elementos en `items`. -> Rechazado por `items.size() <= 30`.
11. **Mutación de Campo Inmutable**: Actualizar `WorkOrder.createdAt` o `ownerId`. -> Rechazado por `affectedKeys().hasOnly`.
12. **PII Read Cross-User**: Leer `/clients/cli_ajeno` autenticado como otro usuario. -> Rechazado por `existing().ownerId == request.auth.uid`.

## 3. Verificación con Rules Unit Testing (Referencia)
Todos los payloads anteriores se verifican con `@firebase/rules-unit-testing` ejecutando `assertFails(...)` contra `firestore.rules`.
